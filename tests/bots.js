// Simulated players. They use only the commands a person has, and see only what a person sees: the field and the next attack.
import { Sim } from '../src/sim/sim.js';
import { MISSIONS, unlocked } from '../src/sim/missions.js';
import { UNITS, UPGRADES, UPGRADE_COST, GENERALS, BEATS, beatenBy, typeOf } from '../src/sim/data.js';

const rng = (s) => () => { let t = (s += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
/* idle    adds one squad so the clock starts, then watches.
   random  adds anything, whatever is coming.
   only:x  adds nothing but x.
   wrong   reads the next attack and picks something it beats.
   smart   reads the next attack and picks what beats it. sharp: the same, faster and without slips. */
const EVERY = { idle: 1, random: 1.5, wrong: 1.5, smart: 1.5, sharp: .5 };

/** What is coming and what it is worth, by type: on the field now, and in the next attack. */
function threat(sim) {
  const n = {}, add = (k, c) => { const t = typeOf(k); n[t] = (n[t] || 0) + UNITS[t].cost * c; };
  for (const e of sim.ents) if (e.side === 1) add(e.kind, e.hp / e.max);
  for (const [k, c] of sim.coming()) add(k, c);
  return n;
}

/** A player for any running battle: call the result once after every step. */
export function brain(sim, index, skill, seed = 1) {
  if (!(skill in EVERY) && !UNITS[skill.replace('only:', '')]) throw new Error(`no such player: ${skill}`);
  const kinds = unlocked(index).kinds, rnd = rng(seed * 7919 + index), log = {}, only = skill.startsWith('only:') && skill.slice(5); let next = .5, want = null;
  const buy = (k) => { const r = sim.cmd({ t: 'train', kind: k }); if (r.ok) { log[k] = (log[k] || 0) + 1; want = null; } return r.ok; }, any = () => kinds[(rnd() * kinds.length) | 0];
  const choose = () => {
    if (only) return only; if (skill === 'random') return want ||= any(); const T = threat(sim), mine = {}; for (const e of sim.ents) if (e.side === 0 && !e.still) mine[e.kind] = (mine[e.kind] || 0) + e.def.cost * e.hp / e.max; for (const q of sim.queue) mine[q.kind] = (mine[q.kind] || 0) + UNITS[q.kind].cost;
    if (skill === 'wrong') { const top = Object.entries(T).sort((a, b) => b[1] - a[1])[0]?.[0], bad = top && BEATS[top].filter((k) => kinds.includes(k)); return bad?.length ? bad[(rnd() * bad.length) | 0] : 'rifle'; }
    let worst = null, wn = -1e9; for (const t in T) { let have = 0; for (const k in mine) have += mine[k] * (BEATS[k].includes(t) ? 1 : k === t ? .6 : BEATS[t].includes(k) ? .1 : .35); const left = T[t] - have; if (left > wn) { wn = left; worst = t; } }
    if (!worst || (wn < -150 && sim.money < 600)) return null; if (skill === 'smart' && rnd() < .12) return any();
    const good = beatenBy(worst).filter((k) => kinds.includes(k)); if (!good.length) return kinds.includes(worst) ? worst : 'rifle';
    const score = (k) => { let s = 0; for (const t in T) s += T[t] * (BEATS[k].includes(t) ? 1 : BEATS[t].includes(k) ? -1 : 0); return s - UNITS[k].cost * .2 + rnd() * 40; }; return good.map((k) => [score(k), k]).sort((a, b) => b[0] - a[0])[0][1];
  };
  const act = () => {
    if (skill === 'idle') { if (!sim.begun) buy('rifle'); return; } const foes = sim.ents.filter((e) => e.side === 1);
    if (skill === 'smart' || skill === 'sharp') for (const p of sim.powers) if (sim.t >= p.at && foes.length > 2) {
      if (p.key === 'repair') { const h = sim.ents.filter((e) => e.side === 0 && !e.still && e.hp < e.max * .55); if (h.length > 1) sim.cmd({ t: 'power', key: p.key, x: h[0].x, z: h[0].z }); }
      else if (p.key === 'reserve') sim.cmd({ t: 'power', key: p.key, x: sim.hq.x + 26, z: sim.hq.z }); else { const f = foes.find((e) => !e.def.fly && e.x < 75); if (f) sim.cmd({ t: 'power', key: p.key, x: f.x, z: f.z }); }
    }
    const k = choose(); if (k) buy(k);
  };
  const tick = () => { if (sim.t >= next || !sim.begun) { next = sim.t + (EVERY[skill] || 1.5); act(); } };
  tick.log = log; return tick;
}

export function play(index, skill, o = {}) {
  const U = unlocked(index), general = o.general || 'ortega', seed = o.seed ?? 1;
  const m = MISSIONS[index], k = o.purse || 1, sim = new Sim(k === 1 ? m : { ...m, pay: k }, { ...o, general, kinds: U.kinds, powers: U.powers ? [GENERALS[general].power] : [], seed: seed * 31 + index }), tick = brain(sim, index, skill, seed);
  while (!sim.over && sim.t < 900) { sim.step(); tick(); sim.events.length = 0; }
  return { ...(sim.over || { win: false, stars: 0, hq: 0, lost: sim.lost, stuck: true, time: sim.t, wave: sim.wave }), log: tick.log, sim };
}

/** Upgrades a sensible person would have bought with this many stars. */
export function shop(stars) {
  const order = ['supply', 'charges', 'rounds', 'walls', 'supply', 'charges', 'drill', 'optics', 'chest', 'rounds', 'drill', 'crews', 'charges', 'optics', 'supply'], up = {};
  for (const k of order) { const c = UPGRADE_COST[up[k] || 0]; if (UPGRADES[k] && c <= stars) { stars -= c; up[k] = (up[k] || 0) + 1; } } return up;
}
