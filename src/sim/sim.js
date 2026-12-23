// The battle. Fixed time step, seeded randomness, no graphics: the same input always gives the same result.
import { UNITS, VS, TPS, LEVEL, RANKS, POWERS, DIFFICULTY } from './data.js';
import { Terrain, flowField, findPath, lineDist, CELL, GW, GH } from './terrain.js';
import { W, H } from './missions.js';

const DT = 1 / TPS, RANK_HP = 1.15;
const AHEAD = 34, CHASE = 122;   // your troops wait this far in front of their places at the base, and do not chase anyone past here
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const turn = (a, b, m) => { const d = wrap(b - a); return a + Math.max(-m, Math.min(m, d)); };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export const manOffset = (i, n, r = 1.8) => {
  const a = i * 2.4 + .6, d = i === 0 ? .2 : r * Math.sqrt(i / Math.max(4, n));
  return [Math.cos(a) * d, Math.sin(a) * d];
};

export class Sim {
  constructor(mission, { difficulty = 'normal', upgrades = {}, general = 'ortega', powers = [], kinds = null, seed = 7, scale = 1 } = {}) {
    this.m = mission; this.diff = { ...DIFFICULTY[difficulty] }; this.diff.count *= scale; this.bossHp = Math.sqrt(scale); this.up = upgrades; this.general = general;
    this.kinds = kinds; this.s = seed >>> 0;
    this.terrain = new Terrain(mission);
    this.t = 0; this.tick = 0; this.id = 1; this.ents = []; this.map = new Map(); this.shots = []; this.fires = []; this.events = [];
    this.queue = []; this.strikes = []; this.over = null; this.kills = 0; this.lost = 0; this.spent = 0;
    const lv = (k) => upgrades[k] || 0;
    this.mod = {
      hit: 1 + .07 * lv('hit'), troop: 1 + .08 * lv('troop'), base: 1 + .15 * lv('base'),
      income: (1 + .05 * lv('money')) * this.diff.income,
      quick: general === 'ortega' ? .5 : 1,
      vehCost: general === 'voss' ? .88 : 1, vehHp: general === 'voss' ? 1.2 : 1,
      how: general === 'kane' ? 1.25 : 1, cool: general === 'kane' ? .8 : 1,
    };
    this.paid = 0; this.money = Math.round(mission.start * this.diff.start) + 25 * lv('money');
    this.capMax = 16;
    this.wave = 0; this.waveAt = mission.lead; this.spawns = [];
    this.begun = false; this.calm = true;                                   // the clock starts with your first order
    this.nodes = (mission.nodes || []).map(([x, z, rate], i) => ({ i, x, z, rate, by: 0 }));
    this.powers = powers.map((k) => ({ key: k, at: POWERS[k].first * this.mod.cool, cool: POWERS[k].cool * this.mod.cool }));
    this.dyn = new Uint8Array(GW * GH);
    this.hq = this.spawn('command', 0, mission.hq[0], mission.hq[1]);
    this.fields = mission.lanes.map(() => null); this.dirty = mission.lanes.map(() => true);
    this.refreshGrid();
    this.fields = mission.lanes.map((_, i) => this.makeField(i));
    this.dirty.fill(false);
    for (const k of mission.with || []) { const [x, z] = this.post(k); this.spawn(k, 0, x, z, { paid: 0, idle: 9, post: [x, z] }); }
  }

  rnd() { let t = (this.s += 0x6d2b79f5); t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
  ev(type, o = {}) { this.events.push({ type, ...o }); }
  get(id) { const e = this.map.get(id); return e && e.hp > 0 ? e : null; }
  get capUsed() { let c = 0; for (const e of this.ents) if (e.side === 0 && e.def.cap && !e.free) c += e.def.cap; for (const q of this.queue) c += UNITS[q.kind].cap; return c; }
  get income() { let r = this.m.income; for (const n of this.nodes) if (n.by && this.get(n.by)?.ready) r += n.rate; return r * this.mod.income; }
  cost(kind) { const d = UNITS[kind]; return Math.round(d.cost * (d.veh ? this.mod.vehCost : 1)); }

  spawn(kind, side, x, z, o = {}) {
    const def = UNITS[kind];
    let hp = def.hp;
    if (side === 1) hp *= this.diff.hp * (def.boss ? this.bossHp : 1);
    else if (def.build !== 'troop') hp *= this.mod.base;
    else hp *= this.mod.troop * (def.veh ? this.mod.vehHp : 1);
    const a = side === 1 ? Math.PI : 0;
    const e = {
      id: this.id++, kind, def, side, x, z, px: x, pz: z, a, pa: a, ta: a, pta: a, hp, max: hp, still: !def.speed, ready: true, v: 0, supp: 0, idle: 0,
      level: 1, rank: 0, xp: 0, fix: 0, wp: def.weapons.map((w) => ({ w, cd: this.rnd() * .6, left: 0, gap: 0, target: 0 })), target: 0, path: null, order: null, lane: 0, hurt: -99, ...o,
    };
    this.ents.push(e); this.map.set(e.id, e);
    return e;
  }

  // ------------------------------------------------------------ grid and enemy routes
  refreshGrid() {
    this.dyn.set(this.terrain.block);
    this.struct = new Uint16Array(GW * GH);
    for (const e of this.ents) if (e.still && e.kind !== 'mine') {
      const r = e.def.r + .4;
      for (let j = Math.floor((e.z - r) / CELL); j <= (e.z + r) / CELL; j++) for (let i = Math.floor((e.x - r) / CELL); i <= (e.x + r) / CELL; i++) {
        if (i < 0 || j < 0 || i >= GW || j >= GH) continue;
        if (Math.hypot((i + .5) * CELL - e.x, (j + .5) * CELL - e.z) < r + .5) { const k = j * GW + i; this.struct[k] = e.id; if (e.side === 0) this.dyn[k] = 1; }
      }
    }
    this.dirty.fill(true);
  }
  makeField(l) {
    const lane = this.m.lanes[l], extra = new Float32Array(GW * GH), B = this.terrain.block;
    for (let j = 0; j < GH; j++) for (let i = 0; i < GW; i++) {
      const k = j * GW + i;
      if (B[k]) continue;
      let c = Math.min(3, Math.max(0, lineDist(lane, (i + .5) * CELL, (j + .5) * CELL) - 5) * .22);
      if (this.struct[k] && this.struct[k] !== this.hq.id) c += 9;
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = i + di, b = j + dj; if (a < 0 || b < 0 || a >= GW || b >= GH || B[b * GW + a]) { c += 1.5; break; } }
      extra[k] = c;
    }
    return flowField(B, this.hq.x, this.hq.z, extra);
  }
  steer(l, x, z) {
    const f = this.fields[l], i = Math.max(0, Math.min(GW - 1, Math.floor(x / CELL))), j = Math.max(0, Math.min(GH - 1, Math.floor(z / CELL)));
    let bx = 0, bz = 0, here = f[j * GW + i];
    if (here > 1e8) { // pushed onto blocked ground: head for the nearest open cell
      let bd = 1e9;
      for (let b = j - 3; b <= j + 3; b++) for (let a = i - 3; a <= i + 3; a++) if (a >= 0 && b >= 0 && a < GW && b < GH && f[b * GW + a] < 1e8) { const d = Math.hypot(a - i, b - j); if (d < bd) { bd = d; bx = a - i; bz = b - j; } }
    } else for (let b = -2; b <= 2; b++) for (let a = -2; a <= 2; a++) {
      const ni = i + a, nj = j + b;
      if ((!a && !b) || ni < 0 || nj < 0 || ni >= GW || nj >= GH) continue;
      const c = f[nj * GW + ni]; if (c > 1e8) continue;
      const g = (here - c) / Math.hypot(a, b);
      if (g > 0) { bx += a * g * g; bz += b * g * g; }
    }
    return Math.atan2(bz, bx);
  }

  // ------------------------------------------------------------ what the player can do
  check(kind, x, z) {
    const d = UNITS[kind];
    if (kind === 'depot') {
      const n = this.nodeAt(x, z);
      if (!n) return { ok: false, why: 'Needs a marked supply point' };
      if (n.by) return { ok: false, why: 'Already taken' };
      return { ok: true, x: n.x, z: n.z, node: n };
    }
    const r = d.r;
    if (x < r || z < r || z > H - r || x > this.m.front) return { ok: false, why: x > this.m.front ? 'Too far forward' : 'Out of bounds' };
    for (let a = 0; a < 8; a++) if (this.terrain.blocked(x + Math.cos(a * .785) * r * .8, z + Math.sin(a * .785) * r * .8)) return { ok: false, why: 'Ground is blocked' };
    if (this.terrain.water(x, z) > .3) return { ok: false, why: 'Ground is blocked' };
    for (const e of this.ents) if (e.still && dist(e, { x, z }) < e.def.r + r - .3) return { ok: false, why: 'Too close to another structure' };
    for (const n of this.nodes) if (Math.hypot(n.x - x, n.z - z) < 3.6 + r) return { ok: false, why: 'Keep supply points clear' };
    return { ok: true, x, z };
  }
  nodeAt(x, z) { let b = null, bd = 9; for (const n of this.nodes) { const d = Math.hypot(n.x - x, n.z - z); if (d < bd) { bd = d; b = n; } } return b; }

  cmd(c) {
    if (this.over) return { ok: false };
    const no = (why) => ({ ok: false, why });
    if (c.t === 'build') {
      const d = UNITS[c.kind], cost = this.cost(c.kind);
      if (this.kinds && !this.kinds.includes(c.kind)) return no('Not available yet');
      if (this.money < cost) return no('Not enough money');
      const k = this.check(c.kind, c.x, c.z);
      if (!k.ok) return k;
      this.money -= cost; this.spent += cost;
      if (c.kind === 'mine') {
        for (let i = 0; i < 6; i++) this.spawn('mine', 0, k.x + ((i % 3) - 1) * 2.6 + (this.rnd() - .5), k.z + ((i / 3 | 0) - .5) * 3 + (this.rnd() - .5), { still: true, paid: cost / 6, born: this.t });
        this.ev('built', { kind: 'mine', x: k.x, z: k.z });
        return { ok: true };
      }
      const e = this.spawn(c.kind, 0, k.x, k.z, { ready: false, prog: 0, paid: cost, born: this.t });
      e.hp = e.max * .25;
      if (k.node) k.node.by = e.id;
      this.refreshGrid(); this.ev('place', { id: e.id, kind: c.kind, x: k.x, z: k.z });
      return { ok: true, id: e.id };
    }
    if (c.t === 'train') {
      const d = UNITS[c.kind], cost = this.cost(c.kind);
      if (this.kinds && !this.kinds.includes(c.kind)) return no('Not available yet');
      if (this.money < cost) return no('Not enough money');
      if (this.capUsed + d.cap > this.capMax) return no('Your army is full');
      this.money -= cost; this.spent += cost;
      if (!this.begun) { this.begun = true; this.waveAt = this.t + this.m.lead; for (const p of this.powers) p.at += this.t; for (const e of this.ents) if (e.side === 0 && !e.still) { e.post = null; e.post = this.post(e.kind, AHEAD); } }
      const [x, z] = c.x === undefined ? this.post(c.kind, AHEAD) : [c.x, c.z], time = d.time * this.mod.quick;
      this.queue.push({ kind: c.kind, left: time, time, x, z, paid: cost });
      return { ok: true, x, z };
    }
    if (c.t === 'move') {
      const es = c.ids.map((i) => this.get(i)).filter((e) => e && e.side === 0 && !e.still);
      es.forEach((e, i) => {
        const [ox, oz] = es.length > 1 ? manOffset(i, es.length, 2.6 + es.length * .9) : [0, 0];
        e.auto = false; this.moveTo(e, Math.max(2, Math.min(W - 3, c.x + ox)), Math.max(2, Math.min(H - 2, c.z + oz)));
        e.order = null;
      });
      return { ok: es.length > 0 };
    }
    if (c.t === 'attack') {
      const t = this.get(c.target); if (!t) return no('');
      const es = c.ids.map((i) => this.get(i)).filter((e) => e && e.side === 0 && e.wp.length && (t.def.fly ? e.wp[0].w.air : e.wp[0].w.ground));   // a tank cannot chase a helicopter
      for (const e of es) { e.order = t.id; e.path = null; }
      return es.length ? { ok: true, ids: es.map((e) => e.id) } : no(t.def.fly ? 'Cannot hit aircraft' : 'Cannot hit that');
    }
    const e = c.id && this.get(c.id);
    if (c.t === 'sell' && e && e.side === 0 && e !== this.hq) {
      const back = this.refund(e); this.money += back; e.hp = 0; e.sold = true; this.ev('sold', { x: e.x, z: e.z, back }); this.remove(e); return { ok: true, back };
    }
    if (c.t === 'upgrade' && e && e.def.build === 'def' && e.wp.length && e.ready) {
      if (e.level >= 3) return no('Fully upgraded');
      const cost = this.upgradeCost(e); if (this.money < cost) return no('Not enough money');
      this.money -= cost; this.spent += cost; e.paid += cost; e.level++;
      const f = e.hp / e.max; e.max = e.def.hp * this.mod.base * (1 + LEVEL.hp * (e.level - 1)) * RANK_HP ** e.rank; e.hp = Math.min(e.max, e.max * f + e.max * .15);
      this.ev('upgraded', { id: e.id, x: e.x, z: e.z }); return { ok: true };
    }
    if (c.t === 'repair' && e && e.side === 0 && e.hp < e.max - 1) {
      const cost = this.repairCost(e); if (this.money < cost) return no('Not enough money');
      if (e.fix > 0) return no('Already being repaired');
      this.money -= cost; this.spent += cost; e.fix = e.max - e.hp; return { ok: true };
    }
    if (c.t === 'power') {
      const p = this.powers.find((q) => q.key === c.key); if (!p) return no('');
      if (this.wait(p) > 0) return no('Still recharging');
      const at = c.x === undefined ? this.best(c.key) : [c.x, c.z]; if (!at) return no('Nothing to use it on');
      p.at = this.t + p.cool; this.usePower(c.key, ...at); return { ok: true, x: at[0], z: at[1] };
    }
    return no('');
  }
  /** Seconds until a power is ready. Like everything else, its clock starts with your first order. */
  wait(p) { return p.at - (this.begun ? this.t : 0); }
  /** Everything back for the first four seconds, so a slip of the finger costs nothing. After that, by condition. */
  refund(e) { return Math.round((e.paid || 0) * (this.t - (e.born ?? -99) < 4 ? 1 : .6 * (.4 + .6 * e.hp / e.max))); }
  upgradeCost(e) { return Math.round(e.def.cost * LEVEL.cost[e.level - 1]); }
  repairCost(e) { return Math.max(5, Math.round((1 - e.hp / e.max) * (e === this.hq ? 500 : (e.paid || e.def.cost || 300)) * .45)); }

  /** The next free place, at the base or further ahead: tanks and soldiers in front, rockets behind them, trucks at the back. */
  post(kind, ahead = 0) {
    const d = UNITS[kind], taken = [...this.ents.filter((e) => e.side === 0 && !e.still).map((e) => [...(e.post || [e.x, e.z]), e.def.r, !!e.def.fly]), ...this.queue.map((q) => [q.x, q.z, UNITS[q.kind].r, !!UNITS[q.kind].fly])];
    let best = null, bs = 1e9;
    for (let i = 0; i < 9; i++) for (let j = -6; j <= 6; j++) {
      const x = this.hq.x + ahead + [26, 20, 14][d.line] - i * 2 + (i > 5 ? 16 : 0), z = this.hq.z + (d.fly ? 8 : 0) + j * 3; if (z < 5 || z > H - 5 || (!d.fly && [[0, 0], [2, 0], [-2, 0], [0, 2], [0, -2]].some(([a, b]) => this.terrain.blocked(x + a, z + b))) || Math.hypot(x - this.hq.x, z - this.hq.z) < this.hq.def.r + 3) continue;
      if (taken.some((q) => q[3] === !!d.fly && Math.hypot(q[0] - x, q[1] - z) < q[2] + d.r + .4)) continue;
      const s = Math.abs(j) * 1.1 + i * 3; if (s < bs) { bs = s; best = [x, z]; }
    }
    return best || [this.hq.x + ahead + 14, this.hq.z];
  }
  moveTo(e, x, z) {
    if (!e.auto) e.post = [x, z];
    if (e.def.fly) { e.path = [[x, z]]; e.idle = 0; return; }
    e.path = findPath(this.dyn, e.x, e.z, x, z) || [[x, z]];
    e.idle = 0;
  }
  /** Where a power does the most good right now: the thickest crowd it can hurt, or the most hurt of yours. Null if there is nothing to do. */
  best(key) {
    const P = POWERS[key]; if (key === 'reserve') return this.post('warden', AHEAD); const mend = key === 'repair', L = [];
    for (const e of this.ents) if (mend ? e.side === 0 && e.hp < e.max * .9 && !(e.fix > 0) : e.side === 1 && !e.def.fly) L.push([e.x + Math.cos(e.a) * e.v * (P.lands || 0), e.z + Math.sin(e.a) * e.v * (P.lands || 0), mend ? (1 - e.hp / e.max) * (e.def.cost || 400) : e.def.worth * e.hp / e.max]);
    let b = null, bs = 0; for (const [x, z] of L) { let s = 0; for (const [a, c, v] of L) if (Math.hypot(a - x, c - z) < P.r) s += v; if (s > bs) { bs = s; b = [x, z]; } } return b;
  }
  usePower(key, x, z) {
    const S = (d, o) => this.strikes.push({ at: this.t + d, ...o });
    this.ev('power', { key, x, z });
    if (key === 'barrage') for (let i = 0; i < 10; i++) { const a = this.rnd() * 6.28, r = Math.sqrt(this.rnd()) * 8; S(2 + i * .28, { kind: 'shell', x: x + Math.cos(a) * r, z: z + Math.sin(a) * r, dmg: 165, splash: 5.2 }); }
    if (key === 'airstrike') {
      const a = Math.atan2(z - this.hq.z, x - this.hq.x);
      this.ev('jet', { x, z, a, at: this.t + 2.6 });
      for (let i = 0; i < 9; i++) { const d = (i - 4) * 4.6; S(2.6 + i * .09, { kind: 'bomb', x: x + Math.cos(a) * d, z: z + Math.sin(a) * d, dmg: 340, splash: 6.5 }); }
    }
    if (key === 'fire') S(1.6, { kind: 'fire', x, z });
    if (key === 'repair') for (const e of this.ents) if (e.side === 0 && dist(e, { x, z }) < POWERS.repair.r + (e === this.hq ? 6 : 0)) { e.fix = Math.max(e.fix || 0, Math.min(e.max - e.hp, e.max * (e === this.hq ? .2 : .5))); this.ev('mend', { id: e.id, x: e.x, z: e.z }); }
    if (key === 'reserve') for (const s of [-3.5, 3.5]) { const e = this.spawn('warden', 0, 2, this.hq.z + s * 4, { free: true, paid: 0, post: this.post('warden', AHEAD) }); this.ev('arrive', { id: e.id, kind: 'warden' }); }
  }

  // ------------------------------------------------------------ time
  step() {
    if (this.over) return;
    this.tick++; this.t = this.tick * DT;
    for (const e of this.ents) { e.px = e.x; e.pz = e.z; e.pa = e.a; e.pta = e.ta; }
    this.calm = !this.spawns.length && !this.ents.some((e) => e.side === 1);
    if (this.begun) this.money += this.income * DT;
    this.runWaves(); this.runQueue(); this.runStrikes();
    const l = this.tick % this.fields.length;
    if (this.dirty[l]) { this.dirty[l] = false; this.fields[l] = this.makeField(l); }
    for (const e of [...this.ents]) if (e.hp > 0) this.think(e);
    this.runShots(); this.separate();
    if (this.ents.some((e) => e.hp <= 0)) for (const e of this.ents.filter((q) => q.hp <= 0)) this.remove(e);
    if (this.hq.hp <= 0) this.finish(false);
    else if (this.wave >= this.m.waves.length && !this.spawns.length && !this.ents.some((e) => e.side === 1)) this.finish(true);
  }
  finish(win) {
    const f = Math.max(0, this.hq.hp / this.hq.max);
    this.over = { win, hq: f, stars: win ? 1 + (f >= .75) + (this.lost <= this.m.par) : 0, par: this.m.par, kills: this.kills, lost: this.lost, time: this.t, wave: this.wave };
    this.ev('over', this.over);
  }
  remove(e) {
    e.hp = Math.min(e.hp, 0); this.map.delete(e.id); this.ents = this.ents.filter((q) => q !== e);
    if (e.still) { for (const n of this.nodes) if (n.by === e.id) n.by = 0; if (e.kind !== 'mine') this.refreshGrid(); }
  }
  /** What the next attack brings, as exact numbers: [[kind, how many], ...] */
  coming(i = this.wave) { const n = new Map(); for (const [k, c] of this.m.waves[i] || []) n.set(k, (n.get(k) || 0) + this.count(k, c)); return [...n]; }
  count(kind, n) { return UNITS[kind].boss ? 1 : Math.max(1, Math.round(n * this.diff.count)); }
  /** What beating attack n earns: a share of what the next one is worth, in time to spend it on the right thing. */
  pay(n) { let v = 0; for (const [k, c] of this.m.waves[n] || []) v += (UNITS[k].worth || 0) * c; return Math.round(v * this.m.pay * this.mod.income / 25) * 25; }
  reward(beaten) { const n = this.pay(this.wave); this.paid = this.wave; if (n) { this.money += n; if (beaten) this.ev('pay', { n }); } }
  runWaves() {
    const M = this.m; if (!this.begun) return;
    if (this.wave < M.waves.length) {
      const cleared = this.wave > 0 && !this.spawns.length && !this.ents.some((e) => e.side === 1);
      if (cleared && this.paid < this.wave) this.reward(true); if (cleared && this.waveAt - this.t > M.rest) this.waveAt = this.t + M.rest;
      if (this.t >= this.waveAt) {
        if (this.wave && this.paid < this.wave) this.reward();
        const w = M.waves[this.wave]; let air = false, armor = false, boss = false;
        for (const [kind, n, lane, delay, gap] of w) {
          const d = UNITS[kind], c = this.count(kind, n);
          for (let i = 0; i < c; i++) this.spawns.push({ at: this.t + delay + i * gap, kind, lane, k: i });
          air ||= !!d.fly; armor ||= d.armor === 'heavy'; boss ||= !!d.boss;
        }
        this.wave++; this.waveAt = this.t + M.gap;
        this.ev('wave', { n: this.wave, of: M.waves.length, air, armor, boss, last: this.wave === M.waves.length });
      }
    }
    if (this.spawns.length) {
      const due = this.spawns.filter((s) => s.at <= this.t);
      if (due.length) {
        this.spawns = this.spawns.filter((s) => s.at > this.t);
        for (const s of due) {
          const L = this.m.lanes[s.lane][0], side = (s.k % 2 ? 1 : -1) * (s.k ? 2.2 + (s.k % 3) : 0);
          const e = this.spawn(s.kind, 1, L[0], Math.max(4, Math.min(H - 4, L[1] + side)), { lane: s.lane, jit: (this.rnd() - .5) });
          this.ev('foe', { id: e.id, kind: s.kind, boss: e.def.boss });
        }
      }
    }
  }
  runQueue() {
    const q = this.queue[0]; if (!q) return;
    q.left -= DT;
    if (q.left > 0) return;
    this.queue.shift();
    const e = this.spawn(q.kind, 0, this.hq.x + 8.5, this.hq.z + (this.rnd() - .5) * 6, { paid: q.paid, post: [q.x, q.z] });
    this.ev('arrive', { id: e.id, kind: q.kind });
  }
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
    const d = e.def;
    if (e.fix > 0) { const n = Math.min(e.fix, e.max * .12 * DT + 20 * DT); e.fix -= n; e.hp = Math.min(e.max, e.hp + n); if (e.fix <= .5) e.fix = 0; }
    if (!e.ready) {
      const T = d.time * this.mod.quick; e.prog += DT / T; e.hp = Math.min(e.max, e.hp + e.max * .75 * DT / T);
      if (e.prog >= 1) { e.ready = true; this.ev('built', { id: e.id, kind: e.kind, x: e.x, z: e.z }); }
      return;
    }
    if (e.kind === 'mine') return this.mine(e);
    if (e.rank >= 2 && this.t - e.hurt > 3) e.hp = Math.min(e.max, e.hp + e.max * .012 * DT);
    if (this.calm && e.side === 0 && !e.still) e.hp = Math.min(e.max, e.hp + e.max * .025 * DT);        // your troops patch themselves up between attacks
    if (e.supp > 0) e.supp -= DT;
    if (d.bomb) return this.drone(e);
    this.aim(e);
    if (!e.still) { if (d.fly) e.side ? this.fly(e) : this.hover(e); else if (e.side) this.advance(e); else this.obey(e); }
    this.shoot(e);
  }

  scale(e, w) { // damage out
    let k = 1;
    if (e.side === 1) return this.diff.dmg;
    if (e.still) k *= 1 + LEVEL.dmg * (e.level - 1);
    k *= this.mod.hit;
    if (e.kind === 'truck') k *= this.mod.how;
    return k * (1 + .18 * e.rank);
  }
  reach(e, w) { return w.range * (e.side === 0 && e.still ? 1 + LEVEL.range * (e.level - 1) : 1); }
  canHit(e, w, t) {
    if (t.hp <= 0 || t.side === e.side || t.kind === 'mine') return false;
    if (t.def.fly ? !w.air : !w.ground) return false;
    const r = dist(e, t) - t.def.r * .6;
    if (r > this.reach(e, w) || r < w.min) return false;
    if (e.def.fly || t.def.fly || w.proj === 'arc') return true;
    return this.terrain.clear(e.x, e.z, t.x, t.z) || t === this.hq;
  }
  pick(e, w) {
    if (e.order && !w.aux) { const t = this.get(e.order); if (t && this.canHit(e, w, t)) return t; }
    let best = null, bs = 1e9; const R = this.reach(e, w);
    for (const t of this.ents) {
      if (t.side === e.side || Math.abs(t.x - e.x) > R + 8 || Math.abs(t.z - e.z) > R + 8) continue;
      const mult = VS[w.type][t.def.armor]; if (!mult) continue;
      let s = dist(e, t) / R - Math.min(mult, 1.3) * .8;
      if (w.first === 'air' && t.def.fly && !t.def.bomb) s -= 2;
      if (w.type === 'missile' && t.def.bomb) s += .8;
      if (e.side === 1) { if (t.kind === 'barricade') s += .9; if (t === this.hq) s -= .5; if (t.wp.length && t !== this.hq) s -= .25; if (e.def.hunts === t.kind) s -= .8; }
      else { if (t.def.boss) s -= .15; s += t.hp / t.max * .2; if (w.type === 'ap' && t.def.armor === 'inf') s += .5; }
      if (s < bs && this.canHit(e, w, t)) { bs = s; best = t; }
    }
    return best;
  }
  aim(e) {
    let main = null;
    e.wp.forEach((p, i) => {
      let t = this.get(p.target);
      if (!t || (this.tick + e.id) % 8 === 0 || !this.canHit(e, p.w, t)) { t = p.left > 0 && t ? t : this.pick(e, p.w); p.target = t ? t.id : 0; }
      if (i === 0) main = t;
    });
    e.target = main ? main.id : 0;
    const rate = (e.def.fly ? 4 : e.still ? e.def.turn || 3 : e.def.boss ? .55 : e.def.veh ? 2.2 : e.def.turn) * DT;
    e.ta = main ? turn(e.ta, Math.atan2(main.z - e.z, main.x - e.x), rate) : e.still ? turn(e.ta, 0, rate * .3) : turn(e.ta, e.a, rate * .6);
  }
  advance(e) {
    const d = e.def, t = this.get(e.target), moving = d.speed * (e.supp > 0 && d.men ? .4 : 1);
    const push = this.wave >= this.m.waves.length && this.t > this.waveAt + 25;      // last wave is out: no more waiting around
    let want = this.steer(e.lane, e.x, e.z), sp = moving;
    if (t) {
      const near = dist(e, t) - t.def.r * .6, R = this.reach(e, d.weapons[0]);
      if (push && !d.boss && near > R * .3 && t !== this.hq) sp *= .6;
      else if (near < R * d.hold || (d.weapons[0].proj === 'arc' && near < R)) sp = d.boss ? moving * .3 : 0;
      else sp *= d.veh ? .6 : .75;
      if (d.boss && t === this.hq && near < R * .7) sp = 0;
      if (d.hunts && t.kind !== d.hunts && t !== this.hq && near > 6) sp = moving * .8;
    }
    // a wall in the way: shoot it, or lean on it
    const ax = e.x + Math.cos(want) * (d.r + 1.6), az = e.z + Math.sin(want) * (d.r + 1.6);
    const wall = this.struct[Math.floor(az / CELL) * GW + Math.floor(ax / CELL)];
    if (wall && this.get(wall)) {
      if (e.wp[0] && e.wp[0].left <= 0 && (!t || t.kind === 'barricade' || t.id === wall)) { const s = this.get(wall); if (this.canHit(e, d.weapons[0], s) || d.weapons[0].min) { e.wp[0].target = wall; e.target = wall; } }
      if (d.boss) { const s = this.get(wall); if (s !== this.hq) this.hit(s, 260 * DT, e); sp *= .8; } else { sp = 0; if (d.weapons[0].min) { const s = this.get(wall); if (dist(e, s) < d.weapons[0].min) this.hit(s, 45 * DT, e); } }   // too close to shell it: ram it
    }
    this.drive(e, want, sp);
  }
  /** Nobody has to tell your troops where to go. They go for the enemy, stop where they can hit him, and hold the middle of the field in between. */
  hunt(e) {
    if (e.order) { e.auto = false; return; } if ((e.path && !e.auto) || !this.begun) return;
    if (e.target) { if (e.path) e.path = null; return; }                               // close enough: stop and shoot
    if ((this.tick + e.id) % 10) return;
    const w = e.def.weapons[0]; let foe = null, bs = 1e9;
    for (const t of this.ents) { const k = t.side === 1 && t.x < CHASE && (t.def.fly ? w.air : w.ground) && VS[w.type][t.def.armor]; if (!k) continue; const s = dist(e, t) - Math.min(k, 1.3) * 25 - (dist(t, this.hq) < 34 ? 30 : 0); if (s < bs) { bs = s; foe = t; } }   // the nearest, but rather one it is good against, and first of all one at your base
    if (foe && dist(e, foe) < w.min + 2) return;
    const [x, z] = foe ? [foe.x, foe.z] : e.post ||= [e.x, e.z]; if (!foe && Math.hypot(e.x - x, e.z - z) < 2.5) return;
    e.auto = true; this.moveTo(e, x, z);
  }
  obey(e) {
    this.hunt(e);
    const d = e.def, foe = e.order && this.get(e.order);
    if (e.order && !foe) e.order = null;
    if (foe) {
      if (this.canHit(e, d.weapons[0], foe)) { e.path = null; this.drive(e, d.veh ? e.a : e.ta, 0); return; }
      if (!e.path || (this.tick + e.id) % 20 === 0) this.moveTo(e, foe.x, foe.z);
    }
    if (e.path && e.path.length) {
      const [x, z] = e.path[0], r = Math.hypot(x - e.x, z - e.z);
      if (r < (e.path.length > 1 ? 1.6 : .7)) { e.path.shift(); if (!e.path.length) { e.path = null; e.idle = 0; } }
      else { this.drive(e, Math.atan2(z - e.z, x - e.x), d.speed * (e.path.length === 1 ? Math.min(1, .35 + r / 4) : 1) * (e.supp > 0 && d.men ? .7 : 1)); e.stuck = e.v < d.speed * .1 ? (e.stuck || 0) + DT : 0; if (e.stuck > 2.5) { e.stuck = 0; const last = e.path[e.path.length - 1]; if (Math.hypot(last[0] - e.x, last[1] - e.z) < 7) e.path = null; else this.moveTo(e, ...last); } return; }
    }
    e.idle += DT;
    this.drive(e, d.veh ? e.a : e.target ? e.ta : e.a, 0);
  }
  drive(e, want, sp) {
    const d = e.def;
    const off = Math.abs(wrap(want - e.a));
    if (sp > 0 || d.men) e.a = turn(e.a, want, d.turn * DT);
    const goal = sp * (d.veh ? Math.max(0, Math.cos(Math.min(1.57, off))) : 1);
    e.v += Math.max(-d.speed * 3 * DT, Math.min(d.speed * (d.veh ? .9 : 4) * DT, goal - e.v));
    if (e.v < .01) { e.v = 0; return; }
    this.slide(e, e.x + Math.cos(e.a) * e.v * DT, e.z + Math.sin(e.a) * e.v * DT);
  }
  slide(e, x, z) {
    const T = this.terrain;
    if (e.x > W - 4 || x > W - 4) { e.x = Math.min(W - .5, x); e.z = Math.max(1, Math.min(H - 1, z)); return; }
    if (!T.blocked(x, z)) { e.x = x; e.z = z; } else if (!T.blocked(x, e.z)) e.x = x; else if (!T.blocked(e.x, z)) e.z = z;
    else if (T.blocked(e.x, e.z)) { e.x = x; e.z = z; }
    e.x = Math.max(1, Math.min(W - .5, e.x)); e.z = Math.max(1, Math.min(H - 1, e.z));
  }
  fly(e) {
    const d = e.def, t = this.get(e.target) || this.nearestFoe(e) || this.hq, r = dist(e, t), to = Math.atan2(t.z - e.z, t.x - e.x), R = d.weapons[0].range;
    // close in, then strafe round the target
    const want = r > R * .8 ? to : to + (e.id % 2 ? 1 : -1) * (r < R * .45 ? 2.2 : 1.45), sp = r > R * .8 ? d.speed : d.speed * .42;
    e.a = turn(e.a, r > R * .8 ? want : to, d.turn * DT); e.v += (sp - e.v) * DT * 1.6;
    e.x = Math.max(1, Math.min(W + 6, e.x + Math.cos(want) * e.v * DT)); e.z = Math.max(1, Math.min(H - 1, e.z + Math.sin(want) * e.v * DT));
  }
  /** Your helicopter: flies to what it hunts, holds there, and turns to face what it can hit. */
  hover(e) {
    this.hunt(e);
    const d = e.def, foe = e.order && this.get(e.order), t = this.get(e.target); if (e.order && !foe) e.order = null;
    if (foe && this.canHit(e, d.weapons[0], foe)) e.path = null; else if (foe) e.path = [[foe.x, foe.z]];
    const goal = e.path?.[0], r = goal ? Math.hypot(goal[0] - e.x, goal[1] - e.z) : 0; if (goal && r < 1) e.path = null;
    const to = goal && r >= 1 ? Math.atan2(goal[1] - e.z, goal[0] - e.x) : 0, sp = goal && r >= 1 ? Math.min(d.speed, 2 + r * .9) : 0;
    e.v += (sp - e.v) * DT * 3; if (e.v < .02) e.v = 0; if (sp) e.to = to; else e.idle += DT;
    if (t) e.a = turn(e.a, Math.atan2(t.z - e.z, t.x - e.x), d.turn * DT); else e.a = turn(e.a, sp ? to : 0, d.turn * DT);
    e.x = Math.max(1, Math.min(W - 1, e.x + Math.cos(e.to || 0) * e.v * DT)); e.z = Math.max(1, Math.min(H - 1, e.z + Math.sin(e.to || 0) * e.v * DT));
  }
  nearestFoe(e) { let b = null, bd = 1e9; for (const t of this.ents) if (t.side !== e.side && t.kind !== 'mine' && t.kind !== 'barricade') { const r = dist(e, t); if (r < bd) { bd = r; b = t; } } return b; }
  drone(e) {
    let t = this.get(e.prey);
    if (!t) {
      const c = this.ents.filter((q) => q.side === 0 && q.kind !== 'mine' && q.kind !== 'barricade');
      let sum = 0; const ws = c.map((q) => { const w = (q.wp.length ? 3 : 2) / (12 + dist(e, q)); sum += w; return w; });
      let r = this.rnd() * sum; t = c[0]; for (let i = 0; i < c.length; i++) { r -= ws[i]; if (r <= 0) { t = c[i]; break; } }
      e.prey = t ? t.id : 0; if (!t) return;
    }
    const to = Math.atan2(t.z - e.z, t.x - e.x), r = dist(e, t);
    e.a = turn(e.a, to + Math.sin(this.t * 3 + e.id) * (r > 12 ? .45 : .1), e.def.turn * DT);
    e.v += (e.def.speed * (r < 14 ? 1.35 : 1) - e.v) * DT * 2;
    e.x += Math.cos(e.a) * e.v * DT; e.z += Math.sin(e.a) * e.v * DT; e.ta = e.a;
    if (r < t.def.r * .7 + 1.2) { e.hp = 0; e.blew = true; this.ev('boom', { x: e.x, z: e.z, size: 1.3, air: true }); this.splash(1, e.x, e.z, e.def.bomb.dmg * this.diff.dmg, e.def.bomb.splash, 'he'); }
  }
  mine(e) {
    if (this.t - e.born < 2) return;
    for (const t of this.ents) if (t.side === 1 && !t.def.fly && dist(e, t) < 1.1 + t.def.r * .6) {
      e.hp = 0; this.ev('boom', { x: e.x, z: e.z, size: 1.6, dirt: true }); this.splash(0, e.x, e.z, 300, 4, 'ap', true); return;
    }
  }

  shoot(e) {
    for (let i = 0; i < e.wp.length; i++) {
      const p = e.wp[i], w = p.w;
      p.cd -= DT;
      const t = this.get(p.target); if (!t) { p.left = 0; continue; }
      if (p.left > 0) { p.gap -= DT; if (p.gap <= 0) { p.left--; p.gap = w.gap; this.fire(e, w, i, t, w.burst - p.left - 1); } continue; }
      if (p.cd > 0) continue;
      const to = Math.atan2(t.z - e.z, t.x - e.x);
      if (!w.aux && Math.abs(wrap(to - e.ta)) > (w.proj === 'rail' ? .03 : e.def.fly ? .5 : .12)) continue;
      if (!this.canHit(e, w, t)) { p.target = 0; continue; }
      p.cd = w.reload * (1 + (this.rnd() - .5) * .12) * (e.supp > 0 && e.def.men ? 1.35 : 1); p.left = w.burst - 1; p.gap = w.gap;
      this.fire(e, w, i, t, 0);
    }
  }
  fire(e, w, wi, t, n) {
    const men = e.def.men ? Math.max(1, Math.ceil(e.hp / e.max * e.def.men)) : 0;
    let dmg = w.dmg * this.scale(e, w);
    if (men) dmg *= w.proj === 'rocket' ? 1 : men / e.def.men;
    if (men && w.proj === 'rocket' && n >= men) return;
    const acc = w.acc * (e.v > 1 && !e.def.fly ? .75 : 1), hit = this.rnd() < acc, r = dist(e, t);
    const s = { side: e.side, by: e.id, type: w.type, dmg, splash: w.splash, x0: e.x, z0: e.z, t0: this.t, target: t.id, hit };
    if (w.proj === 'bullet') {
      this.ev('fire', { id: e.id, wi, proj: 'bullet', heavy: w.heavy, men, man: men ? (this.rnd() * men) | 0 : 0, target: t.id, hit });
      if (hit) { this.damage(t, dmg, w.type, e, e.x, e.z); if (t.def.men) t.supp = Math.max(t.supp, .7); }
      return;
    }
    if (w.proj === 'rail') {
      const a = Math.atan2(t.z - e.z, t.x - e.x), L = this.reach(e, w) + 4;
      this.ev('fire', { id: e.id, wi, proj: 'rail', target: t.id, a, len: L });
      for (const q of [...this.ents]) if (q.side !== e.side && !q.def.fly && q.kind !== 'mine') {
        const dx = q.x - e.x, dz = q.z - e.z, al = dx * Math.cos(a) + dz * Math.sin(a), of = Math.abs(-dx * Math.sin(a) + dz * Math.cos(a));
        if (al > 0 && al < L && of < q.def.r + .5) this.damage(q, dmg, 'rail', e, e.x, e.z);
      }
      return;
    }
    let x = t.x, z = t.z; const dur = Math.max(.05, r / w.speed);
    if (w.proj === 'arc') { x += Math.cos(t.a) * t.v * dur * .85; z += Math.sin(t.a) * t.v * dur * .85; }
    if (!hit) { const a = this.rnd() * 6.28, m = w.proj === 'arc' ? 2 + this.rnd() * (e.side ? 5 : 3.2) : t.def.r + 1 + this.rnd() * 2.4; x += Math.cos(a) * m; z += Math.sin(a) * m; }
    Object.assign(s, { x, z, dur, proj: w.proj, id: this.id++, big: w.big });
    this.shots.push(s);
    this.ev('fire', { id: e.id, wi, proj: w.proj, n, target: t.id, man: men ? n % men : 0, men, shot: s, big: w.big, salvo: w.rocketArt });
  }
  runShots() {
    if (!this.shots.length) return;
    const keep = [];
    for (const s of this.shots) {
      const t = this.map.get(s.target);
      if (s.hit && t && s.proj !== 'arc') { s.x = t.x; s.z = t.z; }
      if (this.t - s.t0 < s.dur) { keep.push(s); continue; }
      const air = t && t.def.fly && s.hit;
      this.ev('land', { shot: s, x: s.x, z: s.z, hit: s.hit && !!t, armor: t && s.hit ? t.def.armor : null, size: s.splash ? (s.big ? 2.5 : s.dmg > 100 ? 1.7 : 1) : .7, air });
      if (s.splash) this.splash(s.side, s.x, s.z, s.dmg, s.splash, s.type, false, this.map.get(s.by));
      else if (s.hit && t && t.hp > 0) this.damage(t, s.dmg, s.type, this.map.get(s.by), s.x0, s.z0);
    }
    this.shots = keep;
  }
  splash(side, x, z, dmg, r, type, flat, by) {
    for (const e of [...this.ents]) {
      if (e.side === side || e.def.fly || e.hp <= 0 || e.kind === 'mine') continue;
      const d = Math.max(0, Math.hypot(e.x - x, e.z - z) - e.def.r * .7);
      if (d < r) { this.damage(e, dmg * (flat ? 1 : 1 - .65 * d / r), type, by, null, null); if (e.def.men) e.supp = Math.max(e.supp, 1.1); }
    }
  }
  damage(t, dmg, type, by, fx, fz) {
    let k = VS[type][t.def.armor] ?? 1;
    if (t.def.men && t.side === 0 && t.idle > 2.5) k *= .62;                    // dug in
    if (t.def.face && fx !== null) {                                              // thick front, thin back
      const off = Math.abs(wrap(Math.atan2(fz - t.z, fx - t.x) - t.a));
      if (off < .9) k *= t.def.face; else if (off > 2.2) k *= 1.6;
    }
    this.hit(t, dmg * k, by);
  }
  hit(t, dmg, by) {
    if (t.hp <= 0 || dmg <= 0) return;
    const men = t.def.men && Math.ceil(t.hp / t.max * t.def.men);
    t.hp -= dmg; t.hurt = this.t;
    if (t === this.hq && this.t - (this.hqWarn ?? -99) > 12) { this.hqWarn = this.t; this.ev('hqhit'); }
    if (men && Math.ceil(Math.max(0, t.hp) / t.max * t.def.men) < men) for (let i = Math.ceil(Math.max(0, t.hp) / t.max * t.def.men); i < men; i++) this.ev('mandown', { id: t.id, man: i, side: t.side, kind: t.kind, x: t.x, z: t.z });
    if (t.hp > 0) return;
    t.hp = 0;
    this.ev('death', { id: t.id, kind: t.kind, side: t.side, x: t.x, z: t.z, a: t.a, ta: t.ta });
    if (t.side === 1) {
      this.kills++; this.money += t.def.bounty;
      if (by && by.hp > 0 && by.def.cost && by !== this.hq) {
        by.xp += t.def.bounty * 4;
        while (by.rank < 2 && by.xp > by.def.cost * RANKS[by.rank]) { by.rank++; const f = by.hp / by.max; by.max *= RANK_HP; by.hp = by.max * Math.min(1, f + .25); this.ev('rank', { id: by.id, rank: by.rank, x: by.x, z: by.z }); }
      }
    } else if (t !== this.hq && t.kind !== 'mine') { this.lost++; this.ev('lost', { kind: t.kind, x: t.x, z: t.z }); }
  }

  separate() {
    const E = this.ents, T = this.terrain;
    for (let i = 0; i < E.length; i++) {
      const a = E[i]; if (a.still || a.hp <= 0 || a.def.bomb) continue;
      for (let j = 0; j < E.length; j++) {
        const b = E[j]; if (a === b || b.hp <= 0 || !!a.def.fly !== !!b.def.fly || b.kind === 'mine' || (!b.still && j < i)) continue;
        const need = (a.def.r + b.def.r) * (b.still ? .92 : .84), dx = a.x - b.x, dz = a.z - b.z;
        if (Math.abs(dx) > need || Math.abs(dz) > need) continue;
        const r = Math.hypot(dx, dz) || .01; if (r >= need) continue;
        const push = (need - r) * .35, nx = dx / r || (a.id % 2 ? 1 : -1), nz = dz / r, wa = b.still ? 1 : b.def.r / (a.def.r + b.def.r);
        const move = (e, k) => { const x = e.x + nx * push * k, z = e.z + nz * push * k; if (e.def.fly || !T.blocked(x, z)) { e.x = Math.max(.5, Math.min(W - .5, x)); e.z = Math.max(.5, Math.min(H - .5, z)); } };
        move(a, wa); if (!b.still) move(b, -(1 - wa));
      }
    }
  }
}
