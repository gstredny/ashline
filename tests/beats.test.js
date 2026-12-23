// What the game tells the player: what beats what, what the enemy makes next, and that both sides have the same things.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { MISSIONS, unlocked } from '../src/sim/missions.js';
import { UNITS, BEATS, TROOPS, TWIN, TPS, DIFFICULTY, typeOf, beatenBy } from '../src/sim/data.js';
import { play, shop } from './bots.js';

const flat = { ...MISSIONS[0], ridges: [], woods: [], ruins: [], roads: [[[0, 40], [140, 40]]] };
/** How many of each to put up so that a costs no more than b, and as nearly the same as it can be. */
function split(a, b) { const A = UNITS[a].cost, B = UNITS[b].cost; let best = null; for (let n = 1; n <= 12; n++) { const m = Math.ceil(n * A / B - 1e-9), waste = m * B / (n * A); if (n * A >= 300 && (!best || waste < best[2] - .001)) best = [n, m, waste]; } assert.ok(best[2] < 1.15, `${a} and ${b} cannot be compared fairly`); return best; }
/** Both sides roll out of their bases and meet in the middle; the bases themselves stay out of it. Returns what is left of each side. */
function duel(ours, no, theirs, nt, seed) {
  const s = new Sim(flat, { seed }); for (const b of [s.hq, s.den]) { b.wp = []; b.hp = b.max = 1e9; }
  const put = (k, side, n) => { for (let i = 0; i < n; i++) s.spawn(side ? TWIN[k] : k, side, side ? 89 - (i / 5 | 0) * 5 : 23 + (i / 5 | 0) * 5, 40 + ((i % 5) - (Math.min(n, 5) - 1) / 2) * 6); }; put(ours, 0, no); put(theirs, 1, nt);
  const left = (side) => s.ents.filter((e) => e.side === side && !e.still).reduce((n, e) => n + e.hp / e.max * UNITS[typeOf(e.kind)].cost, 0), a = left(0), b = left(1); for (let k = 0; k < 120 * TPS && left(0) && left(1); k++) { s.step(); s.events.length = 0; } return [left(0) / a, left(1) / b];
}
for (const a of TROOPS) for (const b of BEATS[a]) test(`${UNITS[a].name} beats ${UNITS[b].name} for the same money, whichever side has it`, () => {
  const [n, m] = split(a, b); let us = 0, them = 0; for (let k = 1; k <= 5; k++) { let [w, l] = duel(a, n, b, m, k * 7); us += w > l; [l, w] = duel(b, m, a, n, k * 11); them += w > l; } assert.ok(us >= 4, `yours won ${us} of 5`); assert.ok(them >= 4, `theirs won ${them} of 5`);
});
test('nothing beats everything, everything is beaten by something, and nothing goes both ways', () => { for (const k of TROOPS) { assert.ok(beatenBy(k).length, `nothing beats ${k}`); assert.ok(BEATS[k].length); for (const o of BEATS[k]) assert.ok(!BEATS[o].includes(k), `${k} and ${o} beat each other`); } });
test('in every mission, whatever the enemy brings after soldiers, you have something that beats it', () => MISSIONS.forEach((m, i) => { const mine = unlocked(i).kinds; for (const k of new Set(m.plan)) if (k !== 'rifle' && k !== m.adds[0]) assert.ok(beatenBy(k).some((q) => mine.includes(q)), `${m.id}: nothing beats ${k}`); }));

test('both sides have the same things: the enemy never makes what you do not have, and does make what is new', () => {
  MISSIONS.forEach((m, i) => { const mine = unlocked(i).kinds; for (const k of m.plan) assert.ok(mine.includes(k), `${m.id}: they have ${k}, you do not`); for (const k of m.adds) assert.ok(m.plan.includes(k), `${m.id}: ${k} is new for you only`); });
  for (const k of TROOPS) for (const f of ['name', 'hp', 'speed', 'weapons', 'cap', 'time']) assert.deepEqual(UNITS[TWIN[k]][f], UNITS[k][f], `${k} ${f}`); for (const f of ['hp', 'weapons', 'r']) assert.deepEqual(UNITS.den[f], UNITS.command[f], `base ${f}`);
});
test('the picture of what they make next is exactly what comes next, and it is paid for', () => {
  for (const difficulty of Object.keys(DIFFICULTY)) for (let i = 0; i < 8; i++) {
    const s = new Sim(MISSIONS[i], { difficulty, seed: 3 }); s.cmd({ t: 'train', kind: 'rifle' }); for (const b of [s.hq, s.den]) { b.hp = b.max = 1e9; b.wp = []; } const said = [], came = []; let was = -1, paid = s.foe.money;
    for (let t = 0; t < 230 * TPS; t++) { if (s.foe.n !== was) { was = s.foe.n; said.push(s.next); } s.step(); for (const e of s.events.splice(0)) if (e.type === 'arrive' && e.side === 1) { came.push(typeOf(e.kind)); s.get(e.id).hp = 0; } }
    assert.ok(came.length > 8, `${came.length}`); assert.deepEqual(came, said.slice(0, came.length)); for (const q of came) paid -= UNITS[q].cost; assert.ok(paid + s.foe.income * 230 > -1, `${MISSIONS[i].id} got ${-paid | 0} for free`);
  }
});
test('take your time: nothing comes and nothing changes until you add your first troop', () => { for (let i = 0; i < 8; i++) { const s = new Sim(MISSIONS[i], { powers: ['reserve', 'fire'] }), m = s.money; for (let t = 0; t < 400 * TPS; t++) s.step(); assert.equal(s.ents.length, 2, MISSIONS[i].id); assert.equal(s.money, m); assert.equal(s.over, null); assert.equal(s.cmd({ t: 'power', key: 'reserve' }).ok, false, 'the wait stored up a power'); for (const k of [MISSIONS[i].adds[0] || 'warden']) assert.ok(s.cost(k) <= m, `${MISSIONS[i].id}: the arrow points at something you cannot afford`); assert.ok(s.cmd({ t: 'train', kind: 'rifle' }).ok); for (let t = 0; t < 60 * TPS; t++) s.step(); assert.ok(s.ents.some((e) => e.side === 1 && !e.still) || s.foe.n > 0); assert.equal(s.cmd({ t: 'power', key: 'reserve' }).ok, false === (s.t > 460)); } });
test('one tap is enough: whatever you add leaves the base and attacks theirs by itself, on every map', () => {
  for (let i = 0; i < 8; i++) for (const kind of unlocked(i).kinds) {
    const s = new Sim({ ...MISSIONS[i], foe: { start: 0, income: 0, base: 1 } }, { seed: 5 }); s.money = UNITS[kind].cost; assert.ok(s.cmd({ t: 'train', kind }).ok); s.den.wp = []; let t = 0, id = 0; for (; t < 90 * TPS && s.den.hp === s.den.max; t++) { s.step(); for (const e of s.events.splice(0)) if (e.type === 'arrive') id = e.id; }
    assert.ok(s.den.hp < s.den.max, `${MISSIONS[i].id}: ${kind} never reached their base, stopped at ${s.get(id)?.x | 0},${s.get(id)?.z | 0}`); const e = s.get(id); assert.ok(UNITS[kind].fly || !s.terrain.blocked(e.x, e.z), `${kind} stands in rock`);
  }
});
test('missions 4 to 8 together, on Normal: tapping anything wins clearly less often than choosing well, and less again on Hard', () => {
  const won = (who, difficulty) => { let w = 0; for (const i of [3, 4, 5, 6, 7]) for (let k = 1; k <= 5; k++) w += play(i, who, { seed: k, difficulty, upgrades: shop(i * 2) }).win; return w; }, any = won('random', 'normal'), well = won('smart', 'normal'), hard = won('random', 'hard'); assert.ok(any <= 17, `tapping anything won ${any} of 25`); assert.ok(well >= 22, `choosing well won ${well} of 25`); assert.ok(hard < any, `${hard} on Hard, ${any} on Normal`);
});
test('choosing well wins, choosing badly loses, and soldiers, anti-air or rocket trucks alone do not win the last two', () => {
  const won = (i, who, n, difficulty = 'normal') => { let w = 0; for (let k = 1; k <= n; k++) w += play(i, who, { seed: k, difficulty, upgrades: shop(i * 2) }).win; return w; };   // two stars spent for every mission won
  for (const i of [3, 4, 6, 7]) assert.ok(won(i, 'smart', 4) >= 3, `mission ${i + 1}: choosing well lost`); for (const i of [3, 4, 6]) assert.ok(won(i, 'wrong', 4) <= 1, `mission ${i + 1}: choosing badly won`); for (const i of [6, 7]) { for (const t of ['rifle', 'lynx', 'truck']) assert.equal(won(i, 'only:' + t, 2), 0, `mission ${i + 1}: ${t} alone won`); }
});
