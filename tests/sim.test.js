// The rules a player relies on. Every test drives the game through the same commands the screen uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { Sim } from '../src/sim/sim.js';
import { MISSIONS, unlocked, W, H } from '../src/sim/missions.js';
import { UNITS, TROOPS, TPS, GENERALS, UPGRADES, POWERS, DIFFICULTY, CAP, FAST, OVERTIME } from '../src/sim/data.js';
import { findPath } from '../src/sim/terrain.js';
import { play, brain } from './bots.js';

const make = (i = 0, o = {}) => { const s = new Sim({ ...MISSIONS[i], foe: { start: 0, income: 0, base: 1 } }, { powers: Object.keys(POWERS), ...o }); s.money = 1e5; return s; };
const run = (s, sec) => { const ev = []; for (let k = 0; k < sec * TPS && !s.over; k++) { s.step(); ev.push(...s.events.splice(0)); } return ev; };

test('doing nothing loses every mission, even on easy with every upgrade a player could have', () => { for (let i = 0; i < 8; i++) for (const difficulty of ['easy', 'normal']) { const r = play(i, 'idle', { difficulty, upgrades: difficulty === 'easy' ? { hit: 6, troop: 6, base: 6, money: 6 } : {} }); assert.equal(r.win, false, MISSIONS[i].id); assert.ok(!r.stuck, `${MISSIONS[i].id} never ended`); } });
test('same seed and same orders give the same battle', () => { const f = () => { const r = play(1, 'smart', { seed: 5 }); return [r.win, r.time, r.kills, r.lost, r.hq]; }; assert.deepEqual(f(), f()); });
test('the first mission is won by just tapping soldiers, on every difficulty', () => { for (const difficulty of Object.keys(DIFFICULTY)) for (let seed = 1; seed <= 3; seed++) assert.ok(play(0, 'only:rifle', { difficulty, seed }).win, difficulty); });

test('money: refuses what you cannot afford, charges once, and comes in at the rate it says', () => {
  const s = make(); s.money = 49; assert.deepEqual(s.cmd({ t: 'train', kind: 'rifle' }), { ok: false, why: 'money' }); assert.equal(s.money, 49); s.money = 260; assert.ok(s.cmd({ t: 'train', kind: 'warden' }).ok); assert.equal(s.money, 60); run(s, 10); assert.ok(Math.abs(s.money - 60 - s.income * 10) < 1, `${s.money}`);
});
test('things not unlocked yet cannot be made', () => { const s = make(0, { kinds: unlocked(0).kinds, powers: [] }); assert.equal(s.cmd({ t: 'train', kind: 'warden' }).why, 'kind'); assert.equal(s.cmd({ t: 'power', key: 'fire' }).why, 'kind'); assert.ok(s.cmd({ t: 'train', kind: 'rifle' }).ok); assert.equal(s.cmd({ t: 'dance' }).ok, false); });
test('the army limit counts what is still being made, frees up again, and holds for both sides', () => {
  const s = make(); let n = 0; while (s.cmd({ t: 'train', kind: 'warden' }).ok) n++; assert.equal(n, CAP / UNITS.warden.cap); assert.equal(s.cmd({ t: 'train', kind: 'rifle' }).why, 'full'); assert.equal(s.money, 1e5 - n * UNITS.warden.cost); s.den.hp = s.den.max = 1e9; run(s, 60); assert.equal(s.cmd({ t: 'train', kind: 'rifle' }).why, 'full'); s.ents.find((e) => e.kind === 'warden').hp = 0; run(s, .1); assert.ok(s.cmd({ t: 'train', kind: 'rifle' }).ok);
  const r = new Sim({ ...MISSIONS[7], foe: { start: 1e6, income: 0, base: 1 } }); r.cmd({ t: 'train', kind: 'rifle' }); r.hq.hp = r.hq.max = 1e9; let most = 0; for (let t = 0; t < 120 * TPS; t++) { r.step(); most = Math.max(most, r.used(1)); } assert.ok(most > CAP - 4 && most <= CAP, `${most}`);
});
test('they come one after the other, in the order you tapped', () => { const s = make(); for (const k of ['rifle', 'warden', 'rocket']) s.cmd({ t: 'train', kind: k }); const ev = run(s, 20).filter((e) => e.type === 'arrive' && e.side === 0); assert.deepEqual(ev.map((e) => e.kind), ['rifle', 'warden', 'rocket']); });

test('troops go round rock and never stand in it, on every map', () => { for (let i = 0; i < 8; i++) { const s = make(i); for (let n = 0; n < 5; n++) s.cmd({ t: 'train', kind: 'warden' }); s.den.wp = []; s.den.hp = s.den.max = 1e9; for (let t = 0; t < 60 * TPS; t++) { s.step(); s.events.length = 0; for (const e of s.ents) if (!e.still) assert.ok(!s.terrain.blocked(e.x, e.z), `${MISSIONS[i].id}: ${e.x | 0},${e.z | 0}`); } assert.ok(s.ents.filter((e) => e.kind === 'warden').every((e) => e.target === s.den.id), `${MISSIONS[i].id}: somebody just stands there`); } });
test('troops fight what is in the way first, and come back for something at the base', () => {
  const s = make(), t = s.spawn('conscript', 1, 60, 40); s.den.wp = []; const w = s.spawn('warden', 0, 25, 40); run(s, 12); assert.equal(s.get(t.id), null, 'went past an enemy'); run(s, 1); const f = s.spawn('conscript', 1, 28, 44); f.def = { ...f.def, speed: 0 }; f.still = true; s.hq.wp = []; assert.ok(w.x > 32 && w.x < 75, `${w.x}`); run(s, 25); assert.equal(s.get(f.id), null, 'left the base alone');
});
test('a ridge stops a tank shell', () => { const s = make(2), t = s.terrain; let seen = 0; for (let z = 24; z < 58; z += 2) if (!t.clear(57, 24, 57, 58)) seen++; assert.ok(seen); assert.equal(t.clear(57, 24, 57, 58), false); assert.equal(t.clear(26, 41, 34, 41), true); });
test('nobody stands around: a rocket truck with an enemy too close to hit goes for the next one', () => {
  for (const kind of ['conscript', 'boar', 'breaker', 'flak']) { const s = make(); s.hq.wp = []; s.den.wp = []; const e = s.spawn(kind, 1, 33, 42); e.def = { ...e.def, speed: 0 }; e.still = true; e.wp = []; e.hp = e.max = 1e6; const t = s.spawn('truck', 0, 25, 40), x = t.x; let shot = 0; for (let k = 0; k < 14 * TPS; k++) { s.step(); for (const v of s.events.splice(0)) if (v.type === 'fire' && v.id === t.id) shot++; } assert.ok(t.x > x + 10 || shot, `${kind}: stood at ${t.x | 0} and never fired`); }
});
test('nobody jogs on the spot: troops on the move slip past friends who stopped to shoot', () => {
  let worst = 0, where = ''; for (const i of [2, 4]) for (let seed = 1; seed <= 14; seed++) { const s = new Sim(MISSIONS[i], { kinds: unlocked(i).kinds, seed: seed * 31 + i }), b = brain(s, i, 'only:rifle', seed), at = new Map(); while (!s.over && s.t < 240) { s.step(); b(); const fired = new Set(s.events.splice(0).filter((e) => e.type === 'fire').map((e) => e.id)); for (const e of s.ents) if (!e.still) { const q = at.get(e.id); if (!q || fired.has(e.id) || Math.hypot(e.x - q[0], e.z - q[1]) > 1.5) at.set(e.id, [e.x, e.z, s.t]); else if (s.t - q[2] > worst) { worst = s.t - q[2]; where = `${MISSIONS[i].id} seed ${seed} ${e.kind} ${e.x | 0},${e.z | 0}`; } } } } assert.ok(worst < 7, `${worst.toFixed(1)} s: ${where}`);
});
test('a helicopter right above its target still hits it', () => { for (const d of [0, 1, 2]) { const s = make(); s.den.wp = []; const t = s.spawn('mammoth', 1, 60, 40); t.def = { ...t.def, speed: 0 }; t.still = true; t.wp = []; const h = s.spawn('heli', 0, 60 - d, 40); h.def = { ...h.def, speed: 0 }; run(s, 20); assert.ok(!s.get(t.id) || t.hp < t.max * .8, `${d} m: ${t.hp / t.max}`); } });
test('cannons cannot touch helicopters, rockets bring them down', () => {
  const go = (k) => { const s = make(), h = s.spawn('vulture', 1, 60, 40); h.def = { ...h.def, speed: 0 }; h.wp = []; s.hq.wp = []; s.den.wp = []; const e = s.spawn(k, 0, 45, 40); e.hp = e.max = 1e6; run(s, 25); return s.get(h.id); }; assert.ok(go('warden')); assert.ok(go('heavy')); assert.equal(go('rocket'), null); assert.equal(go('lynx'), null);
});
test('stars: one for winning, one for a base in good shape, one for being quick', () => { const f = (hq, clock, win = true) => { const s = make(); s.hq.hp = s.hq.max * hq; s.clock = clock; s.finish(win); return s.over.stars; }; assert.deepEqual([f(1, 60), f(.75, FAST), f(.7, 60), f(1, FAST + 1), f(.5, FAST + 1), f(1, 60, false)], [3, 3, 2, 2, 1, 0]); });
test('no battle drags on: after a while both bases burn, and it ends with a winner', () => {
  const end = (mine, theirs) => { const s = make(); s.cmd({ t: 'train', kind: 'rifle' }); s.hq.hp *= mine; s.den.hp *= theirs; for (const b of [s.hq, s.den]) b.wp = []; let at = 0; for (let t = 0; t < 500 * TPS && !s.over; t++) { for (const e of s.ents) if (!e.still) e.hp = 0; s.step(); for (const e of s.events.splice(0)) if (e.type === 'overtime') at = s.clock; } assert.ok(Math.abs(at - OVERTIME) < 1, `${at}`); assert.ok(s.over, 'never ended'); return s.over.win; }; assert.equal(end(1, .8), true); assert.equal(end(.8, 1), false); assert.equal(end(1, 1), false);
});
test('difficulty changes the enemy the way the screen says', () => {
  const [e, n, h] = ['easy', 'normal', 'hard'].map((d) => { const s = new Sim(MISSIONS[1], { difficulty: d }); return { hp: s.spawn('boar', 1, 100, 40).max, pay: s.foe.income, mine: s.income, start: s.money }; }); assert.ok(e.hp < n.hp && n.hp < h.hp); assert.ok(e.pay < n.pay && n.pay < h.pay); assert.ok(e.mine > n.mine && e.start > n.start); assert.equal(n.mine, h.mine); assert.equal(Object.keys(DIFFICULTY).length, 3); assert.equal(Object.keys(UPGRADES).length, 4); assert.equal(Object.keys(GENERALS).length, 3);
});

test('from mission 4 the enemy has 30% more money on Normal, and nothing else changed', () => MISSIONS.forEach((m, i) => { for (const [d, k] of [['easy', .75], ['normal', i > 2 ? 1.3 : 1], ['hard', 1.25]]) { const s = new Sim(m, { difficulty: d }); assert.ok(Math.abs(s.foe.income - m.foe.income * k) < 1e-9, `${m.id} ${d}: ${s.foe.income}`); assert.ok(Math.abs(s.foe.money - m.foe.start * k) < 1e-9); assert.equal(s.income, m.income * DIFFICULTY[d].income, 'your own money moved'); } }));
test('maps: both bases stand on open ground, on the same screen, with a way from one to the other', () => {
  for (const [i, m] of MISSIONS.entries()) {
    const s = new Sim(m, {}), t = s.terrain; for (const [x, z] of [m.hq, m.den]) { assert.ok(x > 8 && x < W - 8 && z > 8 && z < H - 8); for (let a = 0; a < 6.28; a += .2) for (let r = 0; r <= 11; r += 1) assert.ok(!t.blocked(x + Math.cos(a) * r, z + Math.sin(a) * r), `${m.id}: something stands on the base at ${x},${z}`); }
    const p = findPath(s.grid, m.hq[0] + 9, m.hq[1], m.den[0] - 9, m.den[1]); assert.ok(p?.length, `${m.id}: no way through`); assert.ok(Math.hypot(p.at(-1)[0] - m.den[0], p.at(-1)[1] - m.den[1]) < 14, `${m.id}: the way ends early`); const d = m.den[0] - m.hq[0]; assert.ok(d > 75 && d < 95, `${m.id}: ${d} apart`);
    assert.equal(m.adds.length, i < 7 ? 1 : 0, m.id); assert.ok(m.plan.length && m.brief && m.tip); assert.equal(m.id, 'm' + (i + 1), 'saved stars hang on these names');
  }
  assert.deepEqual([...unlocked(7).kinds].sort(), [...TROOPS].sort());
});
test('art and sound: everything the game asks for is in the packs', () => {
  const head = (f) => { const b = readFileSync(`assets/${f}.bin`); return JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()); }, army = head('army'), field = head('field'), snd = JSON.parse(readFileSync('assets/audio/audio.json'));
  for (const k of [...Object.keys(UNITS).filter((k) => k !== 'den'), 'falcon']) {   // their base is ours in red
    assert.ok(army[k + '.json'] && army[k + '.geo'] && army[k + '.c'], `model ${k}`); assert.ok(existsSync(`assets/icons/${k}.webp`), `icon ${k}`); }
  for (const m of MISSIONS) { const g = head('ground-' + m.theme); for (let i = 0; i < 4; i++) assert.ok(g[i + '.c'] && g[i + '.n'], m.theme); } for (const k of ['fx.c', 'fx.a', 'track.c', 'env.day', 'env.grey', 'env.night', 'env.dusk']) assert.ok(field[k], k);
  const src = ['src/ui/battle.js', 'src/ui/menu.js', 'src/render/view.js'].map((f) => readFileSync(f, 'utf8')).join('\n'); for (const [, n] of src.matchAll(/(?:play|say|hear)\('([a-z0-9_]+)'/g)) assert.ok(snd[n] || n.endsWith('_'), `sound ${n}`); for (const k of Object.keys(POWERS)) assert.ok(snd['v_' + k], k); for (const g of Object.values(GENERALS)) assert.ok(POWERS[g.power]);
});
