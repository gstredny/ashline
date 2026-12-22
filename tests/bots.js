// Simulated players. They use only the commands a person has, and see only what a person sees.
import { Sim } from '../src/sim/sim.js';
import { MISSIONS, unlocked, W } from '../src/sim/missions.js';
import { UNITS, VS, TPS, UPGRADES, UPGRADE_COST, GENERALS } from '../src/sim/data.js';

const rng = (s) => () => { let t = (s += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const SKILL = {
  idle: null,
  careless: { every: 4, think: false },
  good: { every: 1.6, think: true, powers: true, tech: true, repair: true, ahead: 2, error: .3 },
  expert: { every: .6, think: true, powers: true, tech: true, repair: true, ahead: 3, error: .08, early: false },
};

const cover = new Map();
function lanePoints(m) {
  return m.lanes.map((l) => {
    const pts = [];
    for (let i = 1; i < l.length; i++) { const [ax, az] = l[i - 1], [bx, bz] = l[i], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 4); for (let k = 0; k < n; k++) pts.push([ax + (bx - ax) * k / n, az + (bz - az) * k / n]); }
    const e = l[l.length - 1]; for (let k = 0; k < 6; k++) pts.push([e[0] + (m.hq[0] + 8 - e[0]) * k / 5, e[1] + (m.hq[1] - e[1]) * k / 5]);
    return pts;
  });
}

/** A player for any running battle: call the result once after every step. */
export function brain(sim, index, skillName, seed = 1) {
  const m = MISSIONS[index], skill = SKILL[skillName], U = unlocked(index), rnd = rng(seed * 7919 + index);
  const lanes = lanePoints(m); let next = 1; const log = {};
  const buy = (c) => { const r = sim.cmd(c); if (r.ok) log[c.kind] = (log[c.kind] || 0) + 1; return r.ok; };

  const threat = () => { // health coming by armor type and lane, soonest first
    const by = {}, lane = lanes.map(() => .01);
    const add = (kind, n, l, k) => { const d = UNITS[kind]; by[d.armor] = (by[d.armor] || 0) + d.hp * n * k; lane[l] += d.hp * n * k; };
    for (const e of sim.ents) if (e.side === 1) add(e.kind, e.hp / e.def.hp, e.lane, 1);
    for (let i = 0; i < skill.ahead; i++) for (const [k, n, l] of m.waves[sim.wave + i] || []) add(k, n, l, 1 / (1 + i * .6));
    return { by, lane };
  };
  const power = (kind, armor) => { const d = UNITS[kind]; let s = 0; for (const w of d.weapons) { if (armor === 'air' || armor === 'drone' ? !w.air : false) continue; s += w.dmg * w.burst / w.reload * VS[w.type][armor] * (w.splash ? 1.8 : 1) * Math.min(1.5, w.range / 22) * w.acc; } return s; };
  const spot = (kind, laneW) => {
    const w = UNITS[kind].weapons[0]; let best = null, bs = -1e9;
    for (let t = 0; t < 46; t++) {
      const L = lanes[(() => { let r = rnd() * laneW.reduce((a, b) => a + b, 0); for (let i = 0; i < laneW.length; i++) { r -= laneW[i]; if (r <= 0) return i; } return 0; })()];
      const p = L[(rnd() * L.length) | 0], x = p[0] + (rnd() - .5) * 18, z = p[1] + (rnd() - .5) * 18;
      if (x < 22 || !sim.check(kind, x, z).ok) continue;
      const key = [index, kind, Math.round(x / 2), Math.round(z / 2)].join(); let cov = cover.get(key);
      if (!cov) cover.set(key, cov = lanes.map((q) => { let n = 0; for (const [a, b] of q) { const d = Math.hypot(a - x, b - z); if (a < m.front + 14 && d < w.range && d > w.min && (w.proj === 'arc' || sim.terrain.clear(x, z, a, b))) n++; } return n; }));
      const tot = laneW.reduce((c, d) => c + d, 0); let s = 0; cov.forEach((n, i) => { s += n * laneW[i] / tot; });
      const ideal = kind === 'howitzer' ? 30 : kind === 'sam' ? 40 : 52; s -= Math.abs(x - ideal) * .22;
      for (const e of sim.ents) if (e.side === 0 && e.wp.length && e !== sim.hq) { const d = Math.hypot(e.x - x, e.z - z); if (d < 16) s += .5; if (e.kind === kind && d < 12) s -= .9; }
      s += (rnd() - .5) * 8 * skill.error;
      if (s > bs) { bs = s; best = [x, z]; }
    }
    return best;
  };

  const act = () => {
    if (!skill.think) { // careless: spends on whatever, near home, no plan
      const pool = U.kinds.filter((k) => ['mgnest', 'rifle', 'atgun', 'warden', 'lynx', 'sam'].includes(k));
      const k = rnd() < .5 ? ['mgnest', 'rifle'][(rnd() * 2) | 0] : pool[(rnd() * pool.length) | 0];
      if (sim.money < sim.cost(k) + 60) return;
      if (UNITS[k].build === 'def') { for (let i = 0; i < 8; i++) if (buy({ t: 'build', kind: k, x: 26 + rnd() * 28, z: 12 + rnd() * 56 })) break; } else buy({ t: 'train', kind: k, x: 28 + rnd() * 18, z: 24 + rnd() * 32 });
      return;
    }
    const { by, lane } = threat(), foes = sim.ents.filter((e) => e.side === 1);
    if (skill.powers) for (const p of sim.powers) if (sim.t >= p.at) {
      if (p.key === 'repair') { const h = sim.ents.filter((e) => e.side === 0 && e !== sim.hq && e.kind !== 'mine' && e.hp < e.max * .55); if (h.length > 1) sim.cmd({ t: 'power', key: p.key, x: h[0].x, z: h[0].z }); continue; }
      if (p.key === 'reserve') { if (foes.length > 3) sim.cmd({ t: 'power', key: p.key, x: 46, z: m.hq[1] }); continue; }
      let b = null, bs = 0; for (const f of foes) if (!f.def.fly && f.x < m.front + 30) { let s = 0; for (const g of foes) if (!g.def.fly && Math.hypot(g.x - f.x, g.z - f.z) < 8) s += g.def.bounty * g.hp / g.max; if (s > bs) { bs = s; b = f; } }
      if (b && bs > 55) { const k = b.v * 2.2; sim.cmd({ t: 'power', key: p.key, x: b.x + Math.cos(b.a) * k, z: b.z + Math.sin(b.a) * k }); }
    }
    if (skill.repair) for (const e of sim.ents) if (e.side === 0 && e.still && e.kind !== 'mine' && e.ready && !(e.fix > 0) && e.hp < e.max * .5 && sim.money > 60) { sim.cmd({ t: 'repair', id: e.id }); break; }
    const depots = sim.nodes.filter((n) => n.by).length, guns = sim.ents.filter((e) => e.side === 0 && e.wp.length && e !== sim.hq).length;
    if (U.kinds.includes('depot') && depots < 3 && guns >= depots * 2) { const n = sim.nodes.filter((q) => !q.by && q.x < 60 && sim.t - (q.lost ?? -99) > 25).sort((a, b) => a.x - b.x)[0]; if (n) { if (sim.money >= sim.cost('depot')) buy({ t: 'build', kind: 'depot', x: n.x, z: n.z }); return; } }
    // spend where we are weakest against what is coming
    let worst = null, wn = 0;
    for (const a in by) { let have = 40; for (const e of sim.ents) if (e.side === 0 && e.wp.length) have += power(e.kind, a) * (e.level ? 1 + .32 * (e.level - 1) : 1) * (e.hp / e.max); const need = by[a] / have * (a === 'drone' ? 2 : 1); if (need > wn) { wn = need; worst = a; } }
    if (!worst) return;
    const cap = sim.capMax - sim.capUsed;
    const opts = U.kinds.filter((k) => UNITS[k].weapons.length && (UNITS[k].build === 'def' || UNITS[k].cap <= cap)).map((k) => [k, power(k, worst) * (UNITS[k].hp + 300) ** .35 / sim.cost(k) * (UNITS[k].build === 'def' ? 1.1 : 1) * (1 - skill.error * rnd())]).filter((q) => q[1] > .001).sort((a, b) => b[1] - a[1]);
    if (!opts.length) return;
    const kind = opts[0][0], same = sim.ents.filter((e) => e.kind === kind && e.level < 3 && e.ready && e.def.build === 'def' && e.x > 20);
    if (skill.tech && same.length >= 3 && sim.money > sim.upgradeCost(same[0])) { same.sort((a, b) => b.xp - a.xp); if (sim.cmd({ t: 'upgrade', id: same[0].id }).ok) return; }
    if (sim.money < sim.cost(kind)) return;
    if (UNITS[kind].build === 'def') { const p = spot(kind, lane); if (p) buy({ t: 'build', kind, x: p[0], z: p[1] }); } else {
      const li = lane.indexOf(Math.max(...lane)), L = lanes[li].filter((p) => p[0] < 58 && p[0] > 36), p = L[(rnd() * L.length) | 0] || [46, 40]; buy({ t: 'train', kind, x: p[0] + (rnd() - .5) * 8, z: p[1] + (rnd() - .5) * 8 });
    }
  };
  const tick = (events) => {
    for (const e of events) if (e.type === 'lost' && e.kind === 'depot') for (const n of sim.nodes) if (Math.hypot(n.x - e.x, n.z - e.z) < 1) n.lost = sim.t;
    if (skill && sim.t >= next) { next = sim.t + skill.every; act(); }
  };
  tick.log = log; return tick;
}

export function play(index, skillName, o = {}) {
  const U = unlocked(index), general = o.general || 'ortega', seed = o.seed ?? 1;
  const sim = new Sim(MISSIONS[index], { ...o, general, kinds: U.kinds, powers: [...U.powers, GENERALS[general].power], seed: seed * 31 + index }), tick = brain(sim, index, skillName, seed);
  while (!sim.over && sim.t < 1500) { sim.step(); tick(sim.events); sim.events.length = 0; }
  return { ...(sim.over || { win: false, stars: 0, hq: 0, stuck: true, time: sim.t, wave: sim.wave }), log: tick.log, sim };
}

/** Plays the whole campaign in order, spending medals the way a sensible person would. */
export function campaign(skill, difficulty, seed = 1, retries = 1) {
  const order = ['supply', 'charges', 'rounds', 'walls', 'supply', 'charges', 'optics', 'crews', 'chest', 'rounds', 'walls', 'drill', 'charges', 'optics', 'supply'];
  const out = []; let medals = 0;
  for (let i = 0; i < MISSIONS.length; i++) {
    const up = {}; let left = medals;
    for (const k of order) { const c = UPGRADE_COST[up[k] || 0]; if (c <= left) { left -= c; up[k] = (up[k] || 0) + 1; } }
    let r; for (let t = 0; t < retries; t++) { r = play(i, skill, { difficulty, seed: seed * 13 + t * 101, upgrades: up }); if (r.win) break; }
    out.push(r); medals += r.win ? r.stars : 0;
  }
  return out;
}
