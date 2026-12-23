// What the game tells the player: what beats what, what is coming, and that both sides have the same things.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { MISSIONS, unlocked } from '../src/sim/missions.js';
import { UNITS, POWERS, BEATS, TROOPS, TWIN, TPS, DIFFICULTY, typeOf, beatenBy } from '../src/sim/data.js';
import { play } from './bots.js';

const flat = { ...MISSIONS[0], ridges: [], woods: [], ruins: [], roads: [[[0, 40], [140, 40]]], lanes: [[[138, 40], [100, 40], [60, 40]]], waves: [[['conscript', 1, 0, 0, 1]]], with: [], lead: 1e9 };
const run = (s, sec) => { const ev = []; for (let k = 0; k < sec * TPS && !s.over; k++) { s.step(); ev.push(...s.events.splice(0)); } return ev; };
const fresh = (i, o = {}) => new Sim(MISSIONS[i], { kinds: unlocked(i).kinds, seed: 3, ...o });

/** How many of each to put up so that a costs no more than b, and as nearly the same as it can be. */
function split(a, b) { const A = UNITS[a].cost, B = UNITS[b].cost; let best = null; for (let n = 1; n <= 12; n++) { const m = Math.ceil(n * A / B - 1e-9), waste = m * B / (n * A); if (n * A >= 300 && (!best || waste < best[2] - .001)) best = [n, m, waste]; } assert.ok(best[2] < 1.15, `${a} and ${b} cannot be compared fairly`); return best; }
/** Our troops wait in front of the base, theirs march in, nobody gives an order. Returns what is left of each side. */
function duel(ours, no, theirs, nt, seed) {
  const s = new Sim(flat, { seed }); s.hq.wp = []; s.begun = true; s.wave = 1; s.waveAt = 1e9; for (let i = 0; i < no; i++) { const [x, z] = s.post(ours); s.spawn(ours, 0, x, z, { idle: 9, post: [x, z] }); } for (let i = 0; i < nt; i++) s.spawn(TWIN[theirs][0], 1, 96 + (i % 3) * 5, 40 + ((i % 5) - 2) * 6, { lane: 0, jit: 0 });
  const left = (side) => s.ents.filter((e) => e.side === side && !e.still).reduce((n, e) => n + e.hp / e.max * UNITS[typeOf(e.kind)].cost, 0), a = left(0), b = left(1); for (let k = 0; k < 90 * TPS && left(0) && left(1) && !s.over; k++) { s.step(); s.events.length = 0; } return [left(0) / a, left(1) / b];
}
for (const a of TROOPS) for (const b of BEATS[a]) test(`${UNITS[a].name} beats ${UNITS[b].name} for the same money, whichever side has it`, () => {
  const [n, m] = split(a, b); let us = 0, them = 0; for (let k = 1; k <= 5; k++) { let [w, l] = duel(a, n, b, m, k * 7); us += w > l; [l, w] = duel(b, m, a, n, k * 11); them += w > l; } assert.ok(us >= 4, `yours won ${us} of 5`); assert.ok(them >= 4, `theirs won ${them} of 5`);
});
test('nothing beats everything, everything is beaten by something, and nothing goes both ways', () => { for (const k of TROOPS) { assert.ok(beatenBy(k).length, `nothing beats ${k}`); assert.ok(BEATS[k].length); for (const o of BEATS[k]) assert.ok(!BEATS[o].includes(k), `${k} and ${o} beat each other`); } });

test('both sides have the same things: the enemy never brings what you do not have, and does bring what is new', () => {
  MISSIONS.forEach((m, i) => { const mine = unlocked(i).kinds, theirs = new Set(m.waves.flat().map((g) => typeOf(g[0]))); for (const k of theirs) assert.ok(mine.includes(k), `${m.id}: they have ${k}, you do not`); for (const k of m.adds) assert.ok(theirs.has(k), `${m.id}: ${k} is new for you only`); for (const k of m.with) assert.ok(mine.includes(k), `${m.id} starts with ${k}`); });
  for (const k of TROOPS) { const [id] = TWIN[k]; assert.equal(UNITS[id].name, UNITS[k].name); assert.equal(UNITS[id].hp, UNITS[k].hp); assert.equal(UNITS[id].speed, UNITS[k].speed); assert.deepEqual(UNITS[id].weapons, UNITS[k].weapons); }
});
test('take your time: nothing comes and nothing changes until you add your first troop', () => { for (let i = 0; i < 8; i++) { const s = fresh(i), m = s.money; run(s, 120); assert.equal(s.wave, 0, MISSIONS[i].id); assert.equal(s.money, m); assert.equal(s.hq.hp, s.hq.max); assert.ok(s.cmd({ t: 'train', kind: 'rifle' }).ok, `${MISSIONS[i].id}: cannot afford the first one`); run(s, MISSIONS[i].lead + 1); assert.equal(s.wave, 1, `${MISSIONS[i].id} never started`); } });
test('waiting before the first order does not store up powers', () => {
  for (const key of ['reserve', 'fire', 'repair']) { const s = fresh(4, { powers: [key] }), use = () => s.cmd({ t: 'power', key, x: 40, z: 40 }).ok, n = s.ents.length; for (let k = 0; k < 5; k++) { run(s, 100); assert.equal(use(), false, `${key} worked before the battle began`); } assert.equal(s.ents.length, n); s.cmd({ t: 'train', kind: 'rifle' }); s.waveAt = 1e9; run(s, 5); assert.equal(use(), false, `${key} was ready at once`); run(s, POWERS[key].first); assert.ok(use(), `${key} never became ready`); }
});
test('one enemy squad left and nothing but repairs is a stand-off, and spending on soldiers instead ends it', () => {
  const s = fresh(0); s.begun = true; s.wave = s.paid = MISSIONS[0].waves.length; for (const e of s.ents) if (e.side === 0 && !e.still) s.remove(e); s.spawn('conscript', 1, 60, 40, { lane: 0, jit: 0 }); const go = (sec, add) => { for (let t = 0; t < sec * TPS && !s.over; t++) { s.step(); s.events.length = 0; s.cmd(add ? { t: 'train', kind: 'rifle' } : { t: 'repair', id: s.hq.id }); } };
  go(300); assert.equal(s.over, null, 'no stand-off any more: this test can go'); go(200, true); assert.ok(s.over?.win, 'adding soldiers did not end it');
});
test('"attack beaten" is only said when it was', () => { const s = fresh(1); s.cmd({ t: 'train', kind: 'rifle' }); s.hq.hp = s.hq.max = 1e9; let said = 0; for (let t = 0; t < 200 * TPS && s.wave < 4; t++) { s.step(); for (const e of s.ents) if (e.side === 1) { e.hp = e.max = 1e6; e.wp = []; } for (const e of s.events.splice(0)) if (e.type === 'pay') said++; } assert.ok(s.wave > 2); assert.equal(said, 0); });
test('the next attack shown is exactly the attack that comes', () => {
  for (const difficulty of Object.keys(DIFFICULTY)) for (let i = 0; i < 8; i++) { const s = fresh(i, { difficulty }); s.cmd({ t: 'train', kind: 'rifle' }); s.hq.hp = s.hq.max = 1e9; for (let w = 0; w < MISSIONS[i].waves.length; w++) { const said = Object.fromEntries(s.coming()), got = {}, spawn = s.spawn.bind(s); s.spawn = (k, side, ...r) => { if (side === 1) got[k] = (got[k] || 0) + 1; return spawn(k, side, ...r); }; for (let t = 0; t < 200 * TPS && (s.wave <= w || s.spawns.length); t++) s.step(); s.spawn = spawn; assert.deepEqual(got, said, `${MISSIONS[i].id} attack ${w + 1} on ${difficulty}`); for (const e of s.ents) if (e.side === 1) e.hp = 0; s.step(); } }
});
test('one tap is enough: everything you add finds its own place in front of the base, on open ground, until the army is full', () => {
  for (let i = 0; i < 8; i++) for (const kind of unlocked(i).kinds) { const s = fresh(i); s.money = 1e5; const at = []; let r; while ((r = s.cmd({ t: 'train', kind })).ok) at.push([r.x, r.z]); assert.equal(r.why, 'Your army is full'); s.waveAt = 1e9; run(s, 90); for (const [x, z] of at) { assert.ok(UNITS[kind].fly || !s.terrain.blocked(x, z), `${MISSIONS[i].id} ${kind} sent onto rock`); assert.ok(x > s.hq.x && x < s.hq.x + 50); } const got = s.ents.filter((e) => e.kind === kind && e.side === 0); assert.equal(got.length, at.length + MISSIONS[i].with.filter((k) => k === kind).length); for (const e of got) assert.ok(Math.hypot(e.x - e.post[0], e.z - e.post[1]) < 6, `${MISSIONS[i].id} ${kind} stopped ${Math.hypot(e.x - e.post[0], e.z - e.post[1]) | 0} m from its place`); }
});
test('left alone, soldiers go for a rocket team that outranges them, then walk back', () => { const s = new Sim(flat, { seed: 2 }); s.begun = true; s.waveAt = 1e9; const e = s.spawn('rifle', 0, 40, 40, { idle: 9, post: [40, 40] }), f = s.spawn('breaker', 1, 64, 40, { lane: 0 }); f.def = { ...f.def, speed: 0, weapons: [] }; f.wp = []; let far = 0; for (let t = 0; t < 60 * TPS && !s.over; t++) { s.step(); far = Math.max(far, e.x); if (f.hp <= 0 && t % 200 === 199) break; } run(s, 15); assert.ok(f.hp <= 0, 'never finished it'); assert.ok(far > 46, `went only to ${far | 0}`); assert.ok(Math.hypot(e.x - 40, e.z - 40) < 4, `ended at ${e.x | 0},${e.z | 0}`); });
test('beating an attack pays, once, and hurt troops mend while it is quiet', () => { const s = fresh(1); s.cmd({ t: 'train', kind: 'rifle' }); for (let t = 0; t < 60 * TPS && !s.wave; t++) s.step(); for (let t = 0; t < 30 * TPS && s.spawns.length; t++) s.step(); s.events.length = 0; for (const e of s.ents) if (e.side === 1) e.hp = 0; const w = s.ents.find((e) => e.kind === 'warden'); w.hp = w.max * .5; const ev = run(s, 5); assert.equal(ev.filter((e) => e.type === 'pay').length, 1); assert.ok(ev.find((e) => e.type === 'pay').n > 0); assert.ok(w.hp > w.max * .55); });
test('choosing well wins and one kind of troop does not carry you: missions 6 to 8', () => {
  for (const i of [5, 6, 7]) { let good = 0, same = 0; for (let k = 1; k <= 4; k++) good += play(i, 'smart', { seed: k, upgrades: { charges: 2, rounds: 1, supply: 1 } }).win; for (const t of ['rifle', 'warden', 'lynx', 'truck']) same += play(i, 'only:' + t, { seed: 1 }).win; assert.ok(good >= 3, `mission ${i + 1}: choosing well won ${good} of 4`); assert.ok(same <= 1, `mission ${i + 1}: one kind alone won ${same} of 4`); }
});
