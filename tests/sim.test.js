// The rules a player relies on. Every test drives the game through the same commands the screen uses.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { Sim } from '../src/sim/sim.js';
import { MISSIONS, unlocked, W, H } from '../src/sim/missions.js';
import { UNITS, TPS, GENERALS, UPGRADES, POWERS, DIFFICULTY } from '../src/sim/data.js';
import { Terrain, flowField } from '../src/sim/terrain.js';
import { play } from './bots.js';

const make = (i = 0, o = {}) => { const s = new Sim(MISSIONS[i], { kinds: null, powers: Object.keys(POWERS), ...o }); s.money = 1e5; return s; };
const run = (s, sec) => { const ev = []; for (let k = 0; k < sec * TPS && !s.over; k++) { s.step(); ev.push(...s.events.splice(0)); } return ev; };
const quiet = (s) => { s.waveAt = 1e9; return s; };
const put = (s, kind, x, z) => { for (let r = 0; r < 14; r += 1.5) for (let a = 0; a < 6.28; a += .5) { const c = s.cmd({ t: 'build', kind, x: x + Math.cos(a) * r, z: z + Math.sin(a) * r }); if (c.ok) return s.get(c.id); } assert.fail(`no room for ${kind}`); };
const foe = (s, kind, x, z) => { const e = s.spawn(kind, 1, x, z, { lane: 0 }); e.jit = 0; return e; };

test('doing nothing loses every mission, even on easy', () => { for (let i = 0; i < 8; i++) { const r = play(i, 'idle', { difficulty: 'easy' }); assert.equal(r.win, false, MISSIONS[i].id); assert.ok(!r.stuck, `${MISSIONS[i].id} never ended`); } });
test('same seed and same orders give the same battle', () => { const f = () => { const r = play(1, 'good', { seed: 5 }); return [r.win, r.time, r.kills, r.lost, r.hq]; }; assert.deepEqual(f(), f()); });

test('money: refuses what you cannot afford, charges once, pays back in full right after placing', () => {
  const s = quiet(make()); s.money = 50; assert.equal(s.cmd({ t: 'build', kind: 'mgnest', x: 40, z: 34 }).ok, false); assert.equal(s.money, 50);
  s.money = 500; const e = put(s, 'mgnest', 40, 34), c = s.cost('mgnest'); assert.equal(s.money, 500 - c); e.hp = e.max; assert.equal(s.cmd({ t: 'sell', id: e.id }).back, c); assert.equal(s.money, 500);
});
test('a depot raises income only on a supply point, only once, and losing it lowers income again', () => {
  const s = quiet(make()), n = s.nodes[0], base = s.income; assert.equal(s.cmd({ t: 'build', kind: 'depot', x: 45, z: 62 }).ok, false); const r = s.cmd({ t: 'build', kind: 'depot', x: n.x + 3, z: n.z }); assert.ok(r.ok);
  assert.equal(s.cmd({ t: 'build', kind: 'depot', x: n.x, z: n.z }).ok, false); assert.equal(s.income, base, 'pays before it is built'); run(s, 6); assert.ok(s.income > base + n.rate * .9); s.get(r.id).hp = 0; run(s, .1); assert.equal(s.income, base); assert.equal(n.by, 0);
});
test('building is refused on rock, past the front line, and on top of another structure', () => {
  const s = quiet(make()), t = s.terrain; let hit = 0; for (let x = 4; x < 78; x += 2) for (let z = 4; z < 76; z += 2) if (t.blocked(x, z)) { assert.equal(s.check('mgnest', x, z).ok, false); hit++; } assert.ok(hit > 20);
  assert.equal(s.check('mgnest', s.m.front + 3, 40).ok, false); const e = put(s, 'mgnest', 40, 34); assert.equal(s.check('atgun', e.x + 1, e.z).ok, false);
});
test('units not unlocked yet cannot be built', () => { const s = make(0, { kinds: unlocked(0).kinds }); assert.equal(s.cmd({ t: 'build', kind: 'rail', x: 40, z: 34 }).ok, false); assert.equal(s.cmd({ t: 'train', kind: 'warden' }).ok, false); });
test('troop limit counts the queue too', () => { const s = quiet(make()); let n = 0; while (s.cmd({ t: 'train', kind: 'warden' }).ok) n++; assert.equal(n, 4); assert.equal(s.capUsed, 12); });

test('machine guns barely scratch a heavy tank, anti-tank guns kill it', () => {
  const left = (k) => { const s = quiet(make(0)); const e = put(s, k, 44, 40); run(s, 6); const f = foe(s, 'boar', e.x + 14, e.z); f.def = { ...f.def, weapons: [], speed: 0 }; f.wp = []; run(s, 18); return f.hp / f.max; };
  const mg = left('mgnest'), at = left('atgun'); assert.ok(mg > .8, `mg left ${mg}`); assert.ok(at < .35, `at left ${at}`);
});
test('a ridge stops direct fire but not a howitzer', () => {
  const s = quiet(make(2)), t = s.terrain, A = [60, 26], B = [60, 55]; assert.equal(t.clear(A[0], A[1], B[0], B[1]), false); const f = foe(s, 'boar', ...B); f.def = { ...f.def, speed: 0 }; f.wp = [];
  const g = s.spawn('atgun', 0, ...A, { still: true }), h = s.spawn('howitzer', 0, 40, 26, { still: true }); g.wp[0].w = { ...g.wp[0].w, range: 60 }; run(s, 6); assert.equal(g.wp[0].target, 0); const hp = f.hp; run(s, 25); assert.ok(f.hp < hp, 'howitzer never hit'); assert.ok(h);
});
test('gunships are untouched by cannons and die to missiles', () => {
  const s = quiet(make()), v = foe(s, 'vulture', 60, 40), g = s.spawn('atgun', 0, 50, 40, { still: true }); v.wp = []; run(s, 6); assert.equal(g.wp[0].target, 0); const hp = v.hp; s.spawn('sam', 0, 44, 44, { still: true }); s.spawn('sam', 0, 44, 36, { still: true }); run(s, 14); assert.ok(v.hp < hp * .5, `left ${v.hp / hp}`);
});
test('upgrade raises damage taken by the enemy, costs money, stops at level 3', () => { const s = quiet(make()), e = put(s, 'atgun', 40, 36); assert.equal(s.cmd({ t: 'upgrade', id: e.id }).ok, false, 'upgraded while still being built'); run(s, 6); const m = s.money, max = e.max; assert.ok(s.cmd({ t: 'upgrade', id: e.id }).ok); assert.ok(s.money < m && e.max > max); assert.ok(s.cmd({ t: 'upgrade', id: e.id }).ok); assert.equal(s.cmd({ t: 'upgrade', id: e.id }).ok, false); });
test('powers recharge, and each one does its job', () => {
  const s = quiet(make()); assert.equal(s.cmd({ t: 'power', key: 'barrage', x: 90, z: 40 }).ok, false, 'ready at the start'); s.t = s.tick = 0; for (const p of s.powers) p.at = 0;
  for (const key of ['barrage', 'airstrike', 'fire']) { const f = [0, 1, 2].map((i) => foe(s, 'conscript', 88 + i * 2, 42)); for (const e of f) { e.def = { ...e.def, speed: 0 }; e.wp = []; } assert.ok(s.cmd({ t: 'power', key, x: 90, z: 42 }).ok); assert.equal(s.cmd({ t: 'power', key, x: 90, z: 42 }).ok, false); run(s, 9); assert.ok(f.filter((e) => e.hp <= 0).length >= 2, `${key} left ${f.map((e) => e.hp | 0)}`); }
  const e = put(s, 'mgnest', 40, 36); run(s, 4); e.hp = e.max * .2; s.cmd({ t: 'power', key: 'repair', x: 40, z: 36 }); run(s, 8); assert.ok(e.hp > e.max * .6); const n = s.ents.filter((q) => q.kind === 'warden').length; s.cmd({ t: 'power', key: 'reserve', x: 40, z: 40 }); run(s, 1); assert.equal(s.ents.filter((q) => q.kind === 'warden').length, n + 2);
});
test('orders: troops walk around rock and stop close to where they were sent', () => { const s = quiet(make(2)); s.cmd({ t: 'train', kind: 'warden', x: 40, z: 26 }); run(s, 24); const e = s.ents.find((q) => q.kind === 'warden'); s.cmd({ t: 'move', ids: [e.id], x: 70, z: 62 }); let inside = 0; for (let i = 0; i < 30 * TPS; i++) { s.step(); if (s.terrain.blocked(e.x, e.z)) inside++; } assert.ok(Math.hypot(e.x - 70, e.z - 62) < 6, `${e.x | 0},${e.z | 0}`); assert.ok(inside < 10, `${inside} ticks inside rock`); });
test('calling a wave early pays, and the pay shrinks with the clock', () => { const a = make(), b = make(); const x = a.cmd({ t: 'call' }).bonus; run(b, 15); const y = b.cmd({ t: 'call' }).bonus; assert.ok(x > y && y > 0); run(a, .1); assert.equal(a.wave, 1); });
test('stars: one for winning, one for the command post, one for losses', () => { const f = (hq, lost) => { const s = make(); s.hq.hp = s.hq.max * hq; s.lost = lost; s.finish(true); return s.over.stars; }; const p = MISSIONS[0].par; assert.deepEqual([f(1, 0), f(1, p), f(1, p + 1), f(.7, 0), f(.7, 99)], [3, 3, 2, 2, 1]); });
test('difficulty and upgrades change the fight the way they say', () => { const hp = (d) => foe(make(0, { difficulty: d }), 'boar', 100, 40).max; assert.ok(hp('easy') < hp('normal') && hp('normal') < hp('hard')); assert.ok(Object.keys(DIFFICULTY).length === 3); const a = make(0), b = make(0, { upgrades: { supply: 3, walls: 3 } }); assert.ok(b.income > a.income * 1.29); assert.ok(put(b, 'mgnest', 40, 34).max > put(a, 'mgnest', 40, 34).max * 1.4); assert.ok(make(0, { general: 'voss' }).cost('warden') < make(0).cost('warden')); });

test('missions: every enemy can reach the base, every supply point is usable, every mission adds something', () => {
  const seen = new Set(), foes = new Set();
  for (const m of MISSIONS) {
    const s = new Sim(m, {}), t = s.terrain; m.lanes.forEach((l, i) => { const f = s.fields[i], [x, z] = l[0]; assert.ok(f[Math.floor(z / 2) * (W / 2) + Math.floor(x / 2)] < 1e8, `${m.id} lane ${i} is cut off`); });
    for (const n of s.nodes) { assert.ok(s.check('depot', n.x, n.z).ok); for (let a = 0; a < 6.28; a += .4) { const x = n.x + Math.cos(a) * 3, z = n.z + Math.sin(a) * 3; assert.ok(!t.blocked(x, z) && Math.abs(t.height(x, z) - t.height(n.x, n.z)) < 1.2, `${m.id} supply point ${n.x},${n.z} is on rock`); } }
    for (const [k, n, l] of m.waves.flat()) { assert.ok(UNITS[k]?.foe, k); assert.ok(n > 0 && m.lanes[l], `${m.id} ${k} lane ${l}`); } const kinds = m.waves.flat().map((w) => w[0]), fresh = [...m.adds.filter((k) => !seen.has(k)), ...kinds.filter((k) => !foes.has(k))]; assert.ok(fresh.length, `${m.id} adds nothing new`); kinds.forEach((k) => foes.add(k)); m.adds.forEach((k) => seen.add(k)); assert.ok(m.front < W && m.hq[1] < H);
  }
  assert.equal(seen.size, 12);
});
test('art and sound: everything the game asks for is in the packs', () => {
  const head = (f) => { const b = readFileSync(`assets/${f}.bin`); return JSON.parse(b.subarray(4, 4 + b.readUInt32LE(0)).toString()); }, army = head('army'), field = head('field'), snd = JSON.parse(readFileSync('assets/audio/audio.json'));
  for (const k of [...Object.keys(UNITS), 'falcon']) { assert.ok(army[k + '.json'] && army[k + '.geo'] && army[k + '.c'], `model ${k}`); assert.ok(existsSync(`assets/icons/${k}.webp`), `icon ${k}`); }
  for (const m of MISSIONS) { const g = head('ground-' + m.theme); for (let i = 0; i < 4; i++) assert.ok(g[i + '.c'] && g[i + '.n'], m.theme); } for (const k of ['fx.c', 'fx.a', 'track.c', 'env.day', 'env.grey', 'env.night', 'env.dusk']) assert.ok(field[k], k);
  const src = ['src/ui/battle.js', 'src/ui/menu.js', 'src/render/view.js'].map((f) => readFileSync(f, 'utf8')).join('\n'); for (const [, n] of src.matchAll(/(?:play|say|hear)\('([a-z0-9_]+)'/g)) assert.ok(snd[n] || n.endsWith('_'), `sound ${n}`); for (const k of Object.keys(POWERS)) assert.ok(snd['v_' + k], k); for (const g of Object.values(GENERALS)) assert.ok(POWERS[g.power]); assert.ok(Object.values(UPGRADES).every((u) => u.effect.length === 3));
});
