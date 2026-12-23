// The battle. Fixed time step, seeded randomness, no graphics: the same input always gives the same result.
// Two bases. Both sides earn money and buy from the same list. Whatever is bought goes for the enemy by itself. The side whose base falls loses.
import { UNITS, VS, TPS, RANKS, POWERS, DIFFICULTY, TWIN, CAP, FAST, OVERTIME } from './data.js';
import { Terrain, findPath } from './terrain.js';
import { W, H } from './missions.js';

const DT = 1 / TPS, RANK_HP = 1.15;
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const turn = (a, b, m) => { const d = wrap(b - a); return a + Math.max(-m, Math.min(m, d)); };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export const manOffset = (i, n, r = 1.8) => {
  const a = i * 2.4 + .6, d = i === 0 ? .2 : r * Math.sqrt(i / Math.max(4, n));
  return [Math.cos(a) * d, Math.sin(a) * d];
};

export class Sim {
  constructor(mission, { difficulty = 'normal', upgrades = {}, general = 'ortega', powers = [], kinds = null, seed = 7 } = {}) {
    const D = this.diff = DIFFICULTY[difficulty], lv = (k) => upgrades[k] || 0;
    this.m = mission; this.kinds = kinds; this.s = seed >>> 0; this.terrain = new Terrain(mission);
    this.t = 0; this.tick = 0; this.id = 1; this.ents = []; this.map = new Map(); this.shots = []; this.fires = []; this.events = [];
    this.strikes = []; this.over = null; this.kills = 0; this.lost = 0;
    this.mod = {
      hit: 1 + .07 * lv('hit'), troop: 1 + .08 * lv('troop'), base: 1 + .15 * lv('base'),
      quick: general === 'ortega' ? .5 : 1, how: general === 'kane' ? 1.25 : 1, cool: general === 'kane' ? .8 : 1,
      vehCost: general === 'voss' ? .88 : 1, vehHp: general === 'voss' ? 1.2 : 1,
    };
    this.money = Math.round(mission.start * D.start) + 25 * lv('money'); this.income = mission.income * D.income * (1 + .05 * lv('money')); this.queue = [];
    const rich = D.foe * (mission.foe[difficulty] || 1); this.foe = { money: mission.foe.start * rich, income: mission.foe.income * rich, queue: [], n: 0 };
    this.begun = false; this.clock = 0;                                       // seconds since your first order: until then nothing happens
    this.powers = powers.map((k) => ({ key: k, at: POWERS[k].first * this.mod.cool, cool: POWERS[k].cool * this.mod.cool }));
    this.hq = this.spawn('command', 0, ...mission.hq); this.den = this.spawn('den', 1, ...mission.den);
    this.grid = Uint8Array.from(this.terrain.block); for (const b of [this.hq, this.den]) this.stamp(b);
  }

  rnd() { let t = (this.s += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  ev(type, o = {}) { this.events.push({ type, ...o }); }
  get(id) { const e = this.map.get(id); return e && e.hp > 0 ? e : null; }
  /** How much of the army limit a side has used, counting what is still being made. */
  used(side) { let c = 0; for (const e of this.ents) if (e.side === side && !e.free) c += e.def.cap || 0; for (const q of side ? this.foe.queue : this.queue) c += UNITS[q.kind].cap; return c; }
  cost(kind) { const d = UNITS[kind]; return Math.round(d.cost * (d.veh ? this.mod.vehCost : 1)); }
  /** What the enemy is saving up for: one of the same things you can have. */
  get next() { const p = this.m.plan; return p[this.foe.n % p.length]; }

  spawn(kind, side, x, z, o = {}) {
    const def = UNITS[kind]; let hp = def.hp;
    if (def.base) hp *= side ? this.m.foe.base * this.diff.hp : this.mod.base; else hp *= side ? this.diff.hp : this.mod.troop * (def.veh ? this.mod.vehHp : 1);
    const a = side ? Math.PI : 0;
    const e = {
      id: this.id++, kind, def, side, x, z, px: x, pz: z, a, pa: a, ta: a, pta: a, hp, max: hp, still: !def.speed, v: 0, supp: 0, idle: 0,
      rank: 0, xp: 0, fix: 0, wp: def.weapons.map((w) => ({ w, cd: this.rnd() * .6, left: 0, gap: 0, target: 0 })), target: 0, path: null, hurt: -99, ...o,
    };
    this.ents.push(e); this.map.set(e.id, e); return e;
  }
  /** Marks the ground under a base, so paths go round it. */
  stamp(b) { const r = b.def.r + .9; for (let j = 0; j < H / 2; j++) for (let i = 0; i < W / 2; i++) if (Math.hypot(i * 2 + 1 - b.x, j * 2 + 1 - b.z) < r) this.grid[j * (W / 2) + i] = 1; }

  // ------------------------------------------------------------ what the player can do
  cmd(c) {
    const no = (why) => ({ ok: false, why }); if (this.over) return no('');
    if (c.t === 'train') {
      const d = UNITS[c.kind], cost = this.cost(c.kind);
      if (this.kinds && !this.kinds.includes(c.kind)) return no('kind'); if (this.money < cost) return no('money'); if (this.used(0) + d.cap > CAP) return no('full');
      this.money -= cost; if (!this.begun) { this.begun = true; for (const p of this.powers) p.at += this.t; }
      const time = d.time * this.mod.quick; this.queue.push({ kind: c.kind, left: time, time }); return { ok: true };
    }
    if (c.t === 'power') {
      const p = this.powers.find((q) => q.key === c.key); if (!p) return no('kind'); if (this.wait(p) > 0) return no('wait');
      const at = this.best(c.key); if (!at) return no('nothing'); p.at = this.t + p.cool; this.use(c.key, ...at); return { ok: true, x: at[0], z: at[1] };
    }
    return no('');
  }
  /** Seconds until a power is ready. Like everything else, its clock starts with your first order. */
  wait(p) { return p.at - (this.begun ? this.t : 0); }
  /** Where a power does the most good right now: the thickest crowd it can hurt, or the most hurt of yours. With nobody on the field, their base. Null if there is nothing to mend. */
  best(key) {
    const P = POWERS[key], lead = P.lands || 0, mend = key === 'repair', L = []; if (key === 'reserve') return [this.hq.x, this.hq.z];
    for (const e of this.ents) if (mend ? e.side === 0 && e.hp < e.max * .9 && !(e.fix > 0) : e.side === 1 && !e.def.fly) L.push([e.x + Math.cos(e.a) * e.v * lead, e.z + Math.sin(e.a) * e.v * lead, mend ? (1 - e.hp / e.max) * (e.def.cost || 400) : (e.def.worth || 10) * e.hp / e.max]);
    let b = null, bs = 0; for (const [x, z] of L) { let s = 0; for (const [a, c, v] of L) if (Math.hypot(a - x, c - z) < P.r) s += v; if (s > bs) { bs = s; b = [x, z]; } } return b;
  }
  use(key, x, z) {
    const S = (d, o) => this.strikes.push({ at: this.t + d, ...o }); this.ev('power', { key, x, z });
    if (key === 'barrage') for (let i = 0; i < 10; i++) { const a = this.rnd() * 6.28, r = Math.sqrt(this.rnd()) * 8; S(2 + i * .28, { kind: 'shell', x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, dmg: 165, splash: 5.2 }); }
    if (key === 'airstrike') { const a = Math.atan2(z - this.hq.z, x - this.hq.x); this.ev('jet', { x, z, a, at: this.t + 2.6 }); for (let i = 0; i < 9; i++) { const d = (i - 4) * 4.6; S(2.6 + i * .09, { kind: 'bomb', x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, dmg: 340, splash: 6.5 }); } }
    if (key === 'fire') S(1.6, { kind: 'fire', x, z });
    if (key === 'repair') for (const e of this.ents) if (e.side === 0 && dist(e, { x, z }) < POWERS.repair.r + (e.def.base ? 6 : 0)) { e.fix = Math.max(e.fix, Math.min(e.max - e.hp, e.max * (e.def.base ? .2 : .5))); this.ev('mend', { id: e.id, x: e.x, z: e.z }); }
    if (key === 'reserve') for (const s of [-1, 1]) this.leave('warden', 0, { free: true, dz: s * 4 });
  }

  // ------------------------------------------------------------ time
  step() {
    if (this.over) return;
    this.tick++; this.t = this.tick * DT;
    for (const e of this.ents) { e.px = e.x; e.pz = e.z; e.pa = e.a; e.pta = e.ta; }
    if (this.begun) { this.clock += DT; this.money += this.income * DT; this.foeBuys(); this.overtime(); }
    this.make(this.queue, 0); this.make(this.foe.queue, 1); this.runStrikes();
    for (const e of [...this.ents]) if (e.hp > 0) this.think(e);
    this.runShots(); this.separate();
    for (const e of this.ents) if (e.hp <= 0) this.map.delete(e.id); this.ents = this.ents.filter((e) => e.hp > 0);
    if (this.hq.hp <= 0) this.finish(false); else if (this.den.hp <= 0) this.finish(true);
  }
  /** One star for winning, one if your base is still in good shape, one for being quick. */
  finish(win) { const f = Math.max(0, this.hq.hp / this.hq.max); this.over = { win, hq: f, stars: win ? 1 + (f >= .75) + (this.clock <= FAST) : 0, kills: this.kills, lost: this.lost, time: this.clock }; this.ev('over', this.over); }
  /** No battle drags on: after a while both bases burn at the same rate, so the one that is worse off falls first. If they are level, yours does. */
  overtime() { if (this.clock < OVERTIME) return; if (!this.late) { this.late = true; this.ev('overtime'); } for (const b of [this.hq, this.den]) { const n = b.max * .015 * DT; b.hp -= n; b.burnt = (b.burnt || 0) + n; } }
  /** The enemy works down its list, one thing after the other, as fast as its money comes in. */
  foeBuys() {
    const F = this.foe, d = UNITS[this.next]; F.money += F.income * DT; if (F.money < d.cost || this.used(1) + d.cap > CAP) return;
    F.money -= d.cost; F.queue.push({ kind: TWIN[this.next], left: d.time, time: d.time }); F.n++;
  }
  make(queue, side) { const q = queue[0]; if (!q) return; q.left -= DT; if (q.left <= 0) { queue.shift(); this.leave(q.kind, side); } }
  /** Something new rolls out of its base, on the side that faces the enemy. */
  leave(kind, side, { dz = (this.rnd() - .5) * 8, ...o } = {}) { const b = side ? this.den : this.hq, e = this.spawn(kind, side, b.x + (side ? -9 : 9), b.z + dz, o); this.ev('arrive', { id: e.id, kind, side }); return e; }
  runStrikes() {
    for (const s of this.strikes) if (!s.done && this.t >= s.at) {
      s.done = true;
      if (s.kind === 'fire') { this.fires.push({ x: s.x, z: s.z, r: POWERS.fire.r, until: this.t + 9 }); this.ev('boom', { x: s.x, z: s.z, size: 3, fire: true }); this.splash(0, s.x, s.z, 90, 7, 'fire'); } else {
        this.ev('boom', { x: s.x, z: s.z, size: s.kind === 'bomb' ? 2.6 : 1.9, dirt: true }); this.splash(0, s.x, s.z, s.dmg, s.splash, 'he');
      }
    }
    this.strikes = this.strikes.filter((s) => !s.done);
    if (this.fires.length && this.tick % 5 === 0) {
      for (const f of this.fires) for (const e of this.ents) if (e.side === 1 && !e.def.fly && dist(e, f) < f.r + e.def.r * .5) { this.hit(e, 60 * VS.fire[e.def.armor] * .25, null); e.supp = Math.max(e.supp, .3); }
      this.fires = this.fires.filter((f) => f.until > this.t);
    }
  }

  // ------------------------------------------------------------ one unit, one tick
  think(e) {
    if (e.fix > 0) { const n = Math.min(e.fix, e.max * .12 * DT + 20 * DT); e.fix -= n; e.hp = Math.min(e.max, e.hp + n); if (e.fix <= .5) e.fix = 0; }
    if (e.rank >= 2 && this.t - e.hurt > 3) e.hp = Math.min(e.max, e.hp + e.max * .012 * DT);
    if (e.supp > 0) e.supp -= DT;
    this.aim(e); if (!e.still) { this.hunt(e); if (e.def.fly) this.fly(e); else this.walk(e); } this.shoot(e);
  }
  /** Nobody has to tell troops where to go. They head for the enemy, stop where they can hit him, and go on when he is gone. */
  hunt(e) {
    const w = e.def.weapons[0], at = this.get(e.target); if (at && !(at.def.base && w.proj !== 'arc' && dist(e, at) - at.def.r > w.range * .5)) { e.path = null; return; }   // shooting at the base they keep closing in, so those behind get a turn
    if (e.path && (this.tick + e.id) % 10) return; const home = e.side ? this.den : this.hq; let foe = null, bs = 1e9;
    for (const t of this.ents) {
      if (t.side === e.side || !(t.def.fly ? w.air : w.ground) || dist(e, t) < w.min + 2) continue; const k = VS[w.type][t.def.armor]; if (!k) continue;   // too close to hit: go for the next one
      const s = dist(e, t) - Math.min(k, 1.3) * 25 - (dist(t, home) < 34 ? 30 : 0); if (s < bs) { bs = s; foe = t; }   // the nearest, but rather one it is good against, and first of all one at its own base
    }
    if (!foe) { e.path = null; return; }
    e.path = e.def.fly ? [[foe.x, foe.z]] : findPath(this.grid, e.x, e.z, foe.x, foe.z) || [[foe.x, foe.z]];
  }
  walk(e) {
    const d = e.def, p = e.path?.[0]; if (!p) { e.idle += DT; this.drive(e, d.veh ? e.a : e.target ? e.ta : e.a, 0); return; }
    e.idle = 0; if (Math.hypot(p[0] - e.x, p[1] - e.z) < 1.6 && e.path.length > 1) e.path.shift();
    this.drive(e, Math.atan2(e.path[0][1] - e.z, e.path[0][0] - e.x), d.speed * (e.supp > 0 && d.men ? .7 : 1));
  }
  drive(e, want, sp) {
    const d = e.def, off = Math.abs(wrap(want - e.a)); if (sp > 0 || d.men) e.a = turn(e.a, want, d.turn * DT);
    const goal = sp * (d.veh ? Math.max(0, Math.cos(Math.min(1.57, off))) : 1);
    e.v += Math.max(-d.speed * 3 * DT, Math.min(d.speed * (d.veh ? .9 : 4) * DT, goal - e.v)); if (e.v < .01) { e.v = 0; return; }
    const T = this.terrain, x = e.x + Math.cos(e.a) * e.v * DT, z = e.z + Math.sin(e.a) * e.v * DT;
    if (!T.blocked(x, z) || T.blocked(e.x, e.z)) { e.x = x; e.z = z; } else if (!T.blocked(x, e.z)) e.x = x; else if (!T.blocked(e.x, z)) e.z = z;
    e.x = Math.max(1, Math.min(W - 1, e.x)); e.z = Math.max(1, Math.min(H - 1, e.z));
  }
  /** A helicopter goes straight there, hangs in the air and turns to face what it can hit. */
  fly(e) {
    const d = e.def, t = this.get(e.target), g = e.path?.[0], sp = g ? d.speed : 0; if (g) { e.to = Math.atan2(g[1] - e.z, g[0] - e.x); e.idle = 0; } else e.idle += DT;
    e.v += (sp - e.v) * DT * 3; if (e.v < .02) e.v = 0; const to = e.to ?? e.a; e.a = turn(e.a, t ? Math.atan2(t.z - e.z, t.x - e.x) : to, d.turn * DT);
    e.x = Math.max(1, Math.min(W - 1, e.x + Math.cos(to) * e.v * DT)); e.z = Math.max(1, Math.min(H - 1, e.z + Math.sin(to) * e.v * DT));
  }

  // ------------------------------------------------------------ guns
  scale(e, w) { return e.side ? this.diff.dmg : this.mod.hit * (e.kind === 'truck' ? this.mod.how : 1) * (1 + .18 * e.rank); }
  canHit(e, w, t) {
    if (t.hp <= 0 || t.side === e.side || !(t.def.fly ? w.air : w.ground)) return false;
    const r = Math.max(0, dist(e, t) - t.def.r * .6); if (r > w.range || r < w.min) return false;
    return !!(e.def.fly || t.def.fly || t.def.base || w.proj === 'arc') || this.terrain.clear(e.x, e.z, t.x, t.z);
  }
  pick(e, w) {
    let best = null, bs = 1e9;
    for (const t of this.ents) {
      if (t.side === e.side || Math.abs(t.x - e.x) > w.range + 8 || Math.abs(t.z - e.z) > w.range + 8) continue; const k = VS[w.type][t.def.armor]; if (!k) continue;
      let s = dist(e, t) / w.range - Math.min(k, 1.3) * .8 + t.hp / t.max * .2; if (w.first === 'air' && t.def.fly) s -= 2; if (w.type === 'ap' && t.def.armor === 'inf') s += .5; if (t.def.base) s += .6;
      if (s < bs && this.canHit(e, w, t)) { bs = s; best = t; }
    }
    return best;
  }
  aim(e) {
    let main = null;
    e.wp.forEach((p, i) => {
      let t = this.get(p.target); if (!t || (this.tick + e.id) % 8 === 0 || !this.canHit(e, p.w, t)) { t = p.left > 0 && t ? t : this.pick(e, p.w); p.target = t ? t.id : 0; }
      if (i === 0) main = t;
    });
    e.target = main ? main.id : 0; const rate = (e.def.fly ? 4 : e.still ? 3 : e.def.veh ? 2.2 : e.def.turn) * DT;
    e.ta = main ? turn(e.ta, Math.atan2(main.z - e.z, main.x - e.x), rate) : turn(e.ta, e.a, rate * .6);
  }
  shoot(e) {
    for (let i = 0; i < e.wp.length; i++) {
      const p = e.wp[i], w = p.w; p.cd -= DT; const t = this.get(p.target); if (!t) { p.left = 0; continue; }
      if (p.left > 0) { p.gap -= DT; if (p.gap <= 0) { p.left--; p.gap = w.gap; this.fire(e, w, i, t, w.burst - p.left - 1); } continue; }
      if (p.cd > 0) continue; const to = Math.atan2(t.z - e.z, t.x - e.x);
      if (!w.aux && Math.abs(wrap(to - e.ta)) > (e.def.fly ? .5 : .12)) continue; if (!this.canHit(e, w, t)) { p.target = 0; continue; }
      p.cd = w.reload * (1 + (this.rnd() - .5) * .12) * (e.supp > 0 && e.def.men ? 1.35 : 1); p.left = w.burst - 1; p.gap = w.gap; this.fire(e, w, i, t, 0);
    }
  }
  fire(e, w, wi, t, n) {
    const men = e.def.men ? Math.max(1, Math.ceil(e.hp / e.max * e.def.men)) : 0; let dmg = w.dmg * this.scale(e, w);
    if (men) dmg *= w.proj === 'rocket' ? 1 : men / e.def.men; if (men && w.proj === 'rocket' && n >= men) return;
    const acc = w.acc * (e.v > 1 && !e.def.fly ? .75 : 1), hit = this.rnd() < acc, r = dist(e, t), s = { side: e.side, by: e.id, type: w.type, dmg, splash: w.splash, x0: e.x, z0: e.z, t0: this.t, target: t.id, hit };
    if (w.proj === 'bullet') {
      this.ev('fire', { id: e.id, wi, proj: 'bullet', heavy: w.heavy, men, man: men ? (this.rnd() * men) | 0 : 0, target: t.id, hit });
      if (hit) { this.damage(t, dmg, w.type, e, e.x, e.z); if (t.def.men) t.supp = Math.max(t.supp, .7); } return;
    }
    let x = t.x, z = t.z; const dur = Math.max(.05, r / w.speed);
    if (w.proj === 'arc') { x += Math.cos(t.a) * t.v * dur * .85; z += Math.sin(t.a) * t.v * dur * .85; }
    if (!hit) { const a = this.rnd() * 6.28, m = w.proj === 'arc' ? 2 + this.rnd() * 3.2 : t.def.r + 1 + this.rnd() * 2.4; x += Math.cos(a) * m; z += Math.sin(a) * m; }
    Object.assign(s, { x, z, dur, proj: w.proj, id: this.id++ }); this.shots.push(s);
    this.ev('fire', { id: e.id, wi, proj: w.proj, n, target: t.id, man: men ? n % men : 0, men, shot: s, salvo: w.rocketArt });
  }
  runShots() {
    const keep = [];
    for (const s of this.shots) {
      const t = this.map.get(s.target); if (s.hit && t && s.proj !== 'arc') { s.x = t.x; s.z = t.z; }
      if (this.t - s.t0 < s.dur) { keep.push(s); continue; }
      this.ev('land', { shot: s, x: s.x, z: s.z, hit: s.hit && !!t, armor: t && s.hit ? t.def.armor : null, size: s.splash ? (s.dmg > 100 ? 1.7 : 1) : .7, air: t && t.def.fly && s.hit });
      const by = this.map.get(s.by); if (s.splash) this.splash(s.side, s.x, s.z, s.dmg, s.splash, s.type, false, by); else if (s.hit && t && t.hp > 0) this.damage(t, s.dmg, s.type, by, s.x0, s.z0);
    }
    this.shots = keep;
  }
  splash(side, x, z, dmg, r, type, flat, by) {
    for (const e of [...this.ents]) {
      if (e.side === side || e.def.fly || e.hp <= 0) continue; const d = Math.max(0, Math.hypot(e.x - x, e.z - z) - e.def.r * .7);
      if (d < r) { this.damage(e, dmg * (flat ? 1 : 1 - .65 * d / r), type, by, null, null); if (e.def.men) e.supp = Math.max(e.supp, 1.1); }
    }
  }
  damage(t, dmg, type, by, fx, fz) {
    let k = VS[type][t.def.armor] ?? 1; if (t.def.men && t.idle > 2.5) k *= .62;      // dug in
    if (t.def.face && fx !== null) { const off = Math.abs(wrap(Math.atan2(fz - t.z, fx - t.x) - t.a)); if (off < .9) k *= t.def.face; else if (off > 2.2) k *= 1.6; }   // thick front, thin back
    this.hit(t, dmg * k, by);
  }
  hit(t, dmg, by) {
    if (t.hp <= 0 || dmg <= 0) return; const left = () => Math.ceil(Math.max(0, t.hp) / t.max * t.def.men), men = t.def.men && left(); t.hp -= dmg; t.hurt = this.t;
    if (t === this.hq && this.t - (this.warned ?? -99) > 12) { this.warned = this.t; this.ev('hqhit'); }
    if (men) for (let i = left(); i < men; i++) this.ev('mandown', { id: t.id, man: i, side: t.side, kind: t.kind, x: t.x, z: t.z });
    if (t.hp > 0) return; t.hp = 0; this.ev('death', { id: t.id, kind: t.kind, side: t.side, x: t.x, z: t.z, a: t.a, ta: t.ta }); if (t.def.base) return;
    if (t.side === 0) { this.lost++; return; }
    this.kills++; this.money += t.def.bounty;
    if (by && by.hp > 0 && by.def.cost) { by.xp += t.def.worth * .4; while (by.rank < 2 && by.xp > by.def.cost * RANKS[by.rank]) { by.rank++; const f = by.hp / by.max; by.max *= RANK_HP; by.hp = by.max * Math.min(1, f + .25); this.ev('rank', { id: by.id, rank: by.rank, x: by.x, z: by.z }); } }
  }
  /** Keeps troops from standing inside each other. */
  separate() {
    const E = this.ents, T = this.terrain;
    for (let i = 0; i < E.length; i++) {
      const a = E[i]; if (a.still || a.hp <= 0) continue;
      for (let j = 0; j < E.length; j++) {
        const b = E[j]; if (a === b || b.hp <= 0 || !!a.def.fly !== !!b.def.fly || (!b.still && j < i)) continue;
        if (a.side === b.side && !b.still && !a.path !== !b.path) continue;   // one has stopped to shoot: a friend on the move slips past
        const need = (a.def.r + b.def.r) * (b.still ? .92 : 1.15), dx = a.x - b.x, dz = a.z - b.z; if (Math.abs(dx) > need || Math.abs(dz) > need) continue;
        const r = Math.hypot(dx, dz) || .01; if (r >= need) continue;
        const push = (need - r) * .35, nx = dx / r || (a.id % 2 ? 1 : -1), nz = dz / r, wa = b.still ? 1 : b.def.r / (a.def.r + b.def.r);
        const move = (e, k) => { const x = e.x + nx * push * k, z = e.z + nz * push * k; if (e.def.fly || !T.blocked(x, z)) { e.x = Math.max(.5, Math.min(W - .5, x)); e.z = Math.max(.5, Math.min(H - .5, z)); } };
        move(a, wa); if (!b.still) move(b, -(1 - wa));
      }
    }
  }
}
