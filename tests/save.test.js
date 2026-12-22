// Saved progress: whatever is in storage, the game must open and the stars must add up.
import test from 'node:test';
import assert from 'node:assert/strict';
import { MISSIONS } from '../src/sim/missions.js';
import { Sim } from '../src/sim/sim.js';
import { UPGRADES } from '../src/sim/data.js';

const box = { v: null, bad: false }; globalThis.localStorage = { getItem: () => { if (box.bad) throw new Error('blocked'); return box.v; }, setItem: (_, v) => { if (box.bad) throw new Error('blocked'); box.v = v; } };
const { store } = await import('../src/save.js');
const open = (v) => { box.v = typeof v === 'string' ? v : JSON.stringify(v); return store.load(); };
const stars = (n) => Object.fromEntries(MISSIONS.slice(0, n).map((m) => [m.id, { stars: 3, diff: 'normal' }]));

test('damaged saves open with sane values and a mission still starts', () => {
  for (const v of ['', 'not json', 'null', '[]', '7', '"x"', { best: null }, { best: 5 }, { best: [] }, { up: null }, { up: { rounds: 5 } }, { up: { rounds: -2 } }, { up: { rounds: 'two' } }, { up: { nonsense: 2 } }, { general: 'nobody' }, { general: null }, { difficulty: 'brutal' }, { difficulty: null }, { seen: null }, { sharp: 9 }, { best: { m1: null } }, { best: { m1: { stars: 99, diff: 'x' } } }, { best: { m1: { stars: 'lots' } } }, { best: { [MISSIONS[0].id]: { stars: 99 } } }]) {
    const S = open(v), tag = JSON.stringify(v), d = S.d;
    for (const n of [S.wins, S.earned, S.spent, S.free]) assert.ok(Number.isInteger(n) && n >= 0, `${tag}: ${[S.wins, S.earned, S.spent, S.free]}`); assert.ok(S.earned <= 24, tag); assert.ok(S.open(0), tag); assert.ok(['auto', 'high', 'low'].includes(d.sharp), tag); assert.ok(d.seen && typeof d.seen === 'object', tag);
    const s = new Sim(MISSIONS[0], { difficulty: d.difficulty, upgrades: d.up, general: d.general }); for (let i = 0; i < 40; i++) s.step(); assert.ok(Number.isFinite(s.money) && s.money > 0, `${tag}: money ${s.money}`);
  }
});
test('a good save comes back exactly', () => { const d = { best: { ...stars(4), [MISSIONS[1].id]: { stars: 1, diff: 'hard' } }, up: { rounds: 2, supply: 1 }, general: 'voss', difficulty: 'hard', music: false, sfx: true, voice: false, sharp: 'low', seen: { hm1: 1 } }; const S = open(d); assert.deepEqual(S.d, d); });
test('blocked storage does not stop the game', () => { box.bad = true; const S = store.load(); assert.ok(S.open(0)); S.save(); assert.equal(S.kept, false); box.bad = false; });
test('upgrades cost 1, 2 and 3 stars, stop at level 3, and are refused without the stars', () => {
  const S = open({ best: { [MISSIONS[0].id]: { stars: 3 } } }); assert.equal(S.free, 3); assert.ok(S.buy('walls')); assert.equal(S.free, 2); assert.ok(S.buy('walls')); assert.equal(S.free, 0); assert.equal(S.buy('walls'), false); assert.equal(S.buy('rounds'), false); assert.equal(S.d.up.walls, 2); S.respec(); assert.equal(S.free, 3);
  open({ best: stars(8) }); for (let i = 0; i < 3; i++) assert.ok(S.buy('rounds')); assert.equal(S.free, 24 - 6); assert.equal(S.buy('rounds'), false); assert.equal(S.buy('no such thing'), false); assert.equal(Object.keys(UPGRADES).length, 8);
});
test('playing a mission again never loses stars, and only new ones are paid', () => { const S = open({}); const id = MISSIONS[0].id; assert.equal(S.result(id, { win: true, stars: 2 }, 'normal'), 2); assert.equal(S.result(id, { win: true, stars: 1 }, 'hard'), 0); assert.equal(S.stars(id), 2); assert.equal(S.result(id, { win: true, stars: 3 }, 'easy'), 1); assert.equal(S.d.best[id].diff, 'hard'); assert.equal(S.result(id, { win: false, stars: 0 }, 'easy'), 0); assert.ok(S.open(1) && !S.open(2)); });
