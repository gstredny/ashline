// Saved progress: whatever is in storage, the game must open and the stars must add up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS } from '../src/sim/missions.js';
import { Sim } from '../src/sim/sim.js';
import { UPGRADES, UPGRADE_MAX } from '../src/sim/data.js';

const box = { v: null, bad: false }; globalThis.localStorage = { getItem: () => { if (box.bad) throw new Error('blocked'); return box.v; }, setItem: (_, v) => { if (box.bad) throw new Error('blocked'); box.v = v; } };
const { store } = await import('../src/save.js');
const open = (v) => { box.v = typeof v === 'string' ? v : JSON.stringify(v); return store.load(); };
const stars = (n) => Object.fromEntries(MISSIONS.slice(0, n).map((m) => [m.id, { stars: 3, diff: 'normal' }]));

test('damaged saves open with sane values and a mission still starts', () => {
  for (const v of ['', 'not json', 'null', '[]', '7', '"x"', { best: null }, { best: 5 }, { best: [] }, { up: null }, { up: { hit: 7 } }, { up: { hit: -2 } }, { up: { hit: 'two' } }, { up: { rounds: 3 } }, { up: { nonsense: 2 } }, { general: 'nobody' }, { general: null }, { difficulty: 'brutal' }, { difficulty: null }, { seen: null }, { sharp: 9 }, { best: { m1: null } }, { best: { m1: { stars: 99, diff: 'x' } } }, { best: { m1: { stars: 'lots' } } }, { best: { [MISSIONS[0].id]: { stars: 99 } } }]) {
    const S = open(v), tag = JSON.stringify(v), d = S.d;
    for (const n of [S.wins, S.earned, S.spent, S.free]) assert.ok(Number.isInteger(n) && n >= 0, `${tag}: ${[S.wins, S.earned, S.spent, S.free]}`); assert.ok(S.earned <= 24, tag); assert.ok(S.open(0), tag); assert.ok(['auto', 'high', 'low'].includes(d.sharp), tag); for (const k in d.up) assert.ok(UPGRADES[k], `${tag}: ${k}`);
    const s = new Sim(MISSIONS[0], { difficulty: d.difficulty, upgrades: d.up, general: d.general }); for (let i = 0; i < 40; i++) s.step(); assert.ok(Number.isFinite(s.money) && s.money > 0, `${tag}: money ${s.money}`);
  }
});
test('a good save comes back exactly', () => { const d = { best: { ...stars(4), [MISSIONS[1].id]: { stars: 1, diff: 'hard' } }, up: { hit: 2, money: 1 }, general: 'voss', difficulty: 'hard', music: false, sfx: true, voice: false, sharp: 'low' }; const S = open(d); assert.deepEqual(S.d, d); });
test('blocked storage does not stop the game', () => { box.bad = true; const S = store.load(); assert.ok(S.open(0)); S.save(); assert.equal(S.kept, false); box.bad = false; });
test('one star is one step, six steps each, all of them can be filled, and nothing is sold without a star', () => {
  const S = open({ best: { [MISSIONS[0].id]: { stars: 3 } } }); assert.equal(S.free, 3); for (let i = 2; i >= 0; i--) { assert.ok(S.buy('base')); assert.equal(S.free, i); } assert.equal(S.buy('base'), false); assert.equal(S.buy('hit'), false); assert.equal(S.d.up.base, 3); S.respec(); assert.equal(S.free, 3); assert.equal(S.buy('no such thing'), false);
  open({ best: stars(8) }); assert.equal(S.buy('no such thing'), false); for (const k in UPGRADES) { for (let i = 0; i < UPGRADE_MAX; i++) assert.ok(S.buy(k), k); assert.equal(S.buy(k), false, `${k} went past the last dot`); } assert.equal(S.free, 0, 'a full campaign fills every dot');
});
test('coming from the version with eight upgrades: every star spent there is free again, and nothing else changes', () => { const S = open({ best: { ...stars(2), m3: { stars: 1, diff: 'easy' } }, up: { rounds: 2, walls: 1, supply: 1 }, general: 'voss', difficulty: 'easy', seen: { x: 1 } }); assert.equal(S.earned, 7); assert.equal(S.spent, 0); assert.equal(S.free, 7); assert.equal(S.d.general, 'voss'); assert.equal(S.d.difficulty, 'easy'); assert.ok(S.open(3)); });
test('playing a mission again never loses stars, and only new ones are paid', () => { const S = open({}); const id = MISSIONS[0].id; assert.equal(S.result(id, { win: true, stars: 2 }, 'normal'), 2); assert.equal(S.result(id, { win: true, stars: 1 }, 'hard'), 0); assert.equal(S.stars(id), 2); assert.equal(S.result(id, { win: true, stars: 3 }, 'easy'), 1); assert.equal(S.d.best[id].diff, 'hard'); assert.equal(S.result(id, { win: false, stars: 0 }, 'easy'), 0); assert.ok(S.open(1) && !S.open(2)); });
