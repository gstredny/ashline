// Everything the game promises the player on a card, a button or an upgrade must really happen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { MISSIONS } from '../src/sim/missions.js';
import { TPS, POWERS, UPGRADES } from '../src/sim/data.js';
import { brain } from './bots.js';

const M = MISSIONS.map((m) => ({ ...m, with: [], nodes: [[24, 24, 2.5]] }));   // the same battlefields with nothing standing on them yet
const make = (o = {}, i = 0) => { const s = new Sim(M[i], { kinds: null, powers: Object.keys(POWERS), ...o }); s.money = 1e5; s.waveAt = 1e9; return s; };
const run = (s, sec) => { const ev = []; for (let k = 0; k < sec * TPS && !s.over; k++) { s.step(); ev.push(...s.events.splice(0)); } return ev; };
const put = (s, kind, x, z) => { const c = s.cmd({ t: 'build', kind, x, z }); assert.ok(c.ok, `${kind}: ${c.why}`); return s.get(c.id); };
const foe = (s, kind, x, z, still = true) => { const e = s.spawn(kind, 1, x, z, { lane: 0 }); e.jit = 0; if (still) { e.def = { ...e.def, speed: 0, weapons: [] }; e.wp = []; e.hp = e.max = 1e6; } return e; };
const lostIn = (s, t, sec) => { const a = t.hp; run(s, sec); return a - t.hp; };

test('repair costs supplies, brings the health back, and cannot be bought twice at once', () => {
  const s = make(), e = put(s, 'mgnest', 40, 34); run(s, 5); assert.ok(e.hp > e.max - .01); e.hp = e.max * .3; const m = s.money, cost = s.repairCost(e), inc = s.income;
  assert.equal(e.fix, 0, 'the screen shows the button only when this is a number'); assert.ok(s.cmd({ t: 'repair', id: e.id }).ok); assert.equal(s.money, m - cost); assert.equal(s.cmd({ t: 'repair', id: e.id }).ok, false); run(s, 12); assert.ok(e.hp > e.max - 1, `${e.hp} of ${e.max}`); assert.ok(s.money <= m - cost + inc * 12.1);
  assert.equal(s.cmd({ t: 'repair', id: e.id }).ok, false, 'sold a repair for something undamaged');
});
test('a misplaced building sells for what it cost, a finished one for less, a wrecked one for less again', () => {
  const s = make(), c = s.cost('atgun'), a = put(s, 'atgun', 40, 34); assert.ok(a.hp < a.max * .5, 'starts half built'); run(s, 1); assert.equal(s.cmd({ t: 'sell', id: a.id }).back, c);
  const b = put(s, 'atgun', 40, 34); run(s, 8); assert.ok(b.hp > b.max - 1, 'finished at full health'); const full = s.refund(b); assert.ok(full > c * .5 && full < c * .7); b.hp = b.max * .1; assert.ok(s.refund(b) < full * .6);
});
test('each field upgrade level hits harder, reaches further and takes more', () => {
  const at = (n) => { const s = make({ seed: 3 }), e = put(s, 'mgnest', 44, 40); run(s, 4); for (let i = 0; i < n; i++) assert.ok(s.cmd({ t: 'upgrade', id: e.id }).ok); const t = foe(s, 'boar', 56, 40); return { dmg: lostIn(s, t, 25), max: e.max, reach: s.reach(e, e.wp[0].w) }; };
  const [a, b, c] = [0, 1, 2].map(at); assert.ok(b.dmg > a.dmg * 1.15 && c.dmg > b.dmg * 1.1, `${a.dmg | 0} ${b.dmg | 0} ${c.dmg | 0}`); assert.ok(a.max < b.max && b.max < c.max && a.reach < b.reach && b.reach < c.reach);
});
test('upgrading a gun that earned a rank never makes it weaker', () => {
  for (const rank of [0, 1, 2]) { const s = make(), e = put(s, 'mgnest', 40, 34); run(s, 4); const base = e.max; e.rank = rank; e.max *= 1.15 ** rank; e.hp = e.max; const was = e.max; s.cmd({ t: 'upgrade', id: e.id }); assert.ok(e.max > was, `rank ${rank}: ${was | 0} to ${e.max | 0}`); assert.ok(Math.abs(e.max - base * 1.3 * 1.15 ** rank) < .01); assert.ok(e.hp <= e.max); }
});
test('mines blow up under vehicles, once each, and hurt them', () => {
  const s = make(); assert.ok(s.cmd({ t: 'build', kind: 'mine', x: 60, z: 40 }).ok); const n = () => s.ents.filter((e) => e.kind === 'mine').length; assert.equal(n(), 6); run(s, 3); const t = foe(s, 'boar', 60, 40); const lost = lostIn(s, t, 1); assert.ok(lost >= 300, `${lost}`); assert.ok(n() < 6); const left = n(); run(s, 3); assert.equal(n(), left);
});
test('drones fly to something of yours and blow a hole in it', () => { const s = make(), e = put(s, 'depot', s.nodes[0].x, s.nodes[0].z); run(s, 5); for (const q of [e, s.hq]) q.wp = []; const hp = e.hp + s.hq.hp; for (let i = 0; i < 4; i++) foe(s, 'wasp', e.x + 25, e.z + i * 2, false); run(s, 12); assert.ok(e.hp + s.hq.hp < hp - 200, `${hp - e.hp - s.hq.hp}`); assert.equal(s.ents.filter((q) => q.kind === 'wasp').length, 0); });
test('tanks are thick in front and thin behind', () => { const hit = (fx) => { const s = make(), t = foe(s, 'boar', 70, 40), a = t.hp; s.damage(t, 100, 'ap', null, fx, 40); return a - t.hp; }; const front = hit(50), back = hit(90), top = (() => { const s = make(), t = foe(s, 'boar', 70, 40), a = t.hp; s.damage(t, 100, 'ap', null, null, null); return a - t.hp; })(); assert.ok(front < top && top < back, `${front} ${top} ${back}`); assert.ok(back > front * 2); });
test('troops that stand still dig in and take less', () => { const s = make(); s.cmd({ t: 'train', kind: 'rifle', x: 40, z: 40 }); run(s, 20); const e = s.ents.find((q) => q.kind === 'rifle'), hit = () => { const a = e.hp; s.damage(e, 10, 'bullet', null, null, null); return a - e.hp; }; const dug = hit(); s.cmd({ t: 'move', ids: [e.id], x: 60, z: 40 }); run(s, .5); assert.ok(dug < hit() * .7); });

test('every one of the eight armory upgrades changes what it says it changes', () => {
  const seen = new Set(), check = (k, f, min) => { const a = f({}), b = f({ [k]: 1 }), c = f({ [k]: 3 }); seen.add(k); assert.ok(b > a && c > b && c >= a * min, `${k}: ${a} ${b} ${c}`); };
  const damage = (kind) => (up) => { const s = make({ upgrades: up, seed: 9 }), e = put(s, kind, 44, 40); run(s, 6); return lostIn(s, foe(s, 'boar', 58, 40), 40); };
  check('rounds', damage('mgnest'), 1.25); check('charges', damage('atgun'), 1.25);
  check('optics', (up) => { const s = make({ upgrades: up }), e = put(s, 'atgun', 40, 34); return s.reach(e, e.wp[0].w); }, 1.14); check('walls', (up) => make({ upgrades: up }).hq.max, 1.44);
  check('crews', (up) => { const s = make({ upgrades: up }), e = s.hq; e.hp = 100; run(s, 10); return e.hp; }, 1.5);
  check('drill', (up) => { const s = make({ upgrades: up }); s.cmd({ t: 'train', kind: 'rifle' }); run(s, 4); return s.ents.find((e) => e.kind === 'rifle').max; }, 1.35); assert.equal(make({ upgrades: { drill: 3 } }).capMax, 19);
  check('supply', (up) => make({ upgrades: up }).income, 1.29); check('chest', (up) => new Sim(MISSIONS[0], { upgrades: up }).money, 1.3); assert.deepEqual([...seen].sort(), Object.keys(UPGRADES).sort());
});
test('tanks sent at a helicopter they cannot hit stay where they are and say so', () => {
  const s = make(); s.cmd({ t: 'train', kind: 'warden', x: 40, z: 40 }); s.cmd({ t: 'train', kind: 'rocket', x: 40, z: 46 }); run(s, 30); const w = s.ents.find((e) => e.kind === 'warden'), r = s.ents.find((e) => e.kind === 'rocket'), v = foe(s, 'vulture', 110, 40, false), x = w.x; v.wp = []; v.hp = v.max = 1e6; s.fly = () => {};
  const no = s.cmd({ t: 'attack', ids: [w.id], target: v.id }); assert.equal(no.ok, false); assert.ok(no.why); assert.ok(s.cmd({ t: 'attack', ids: [w.id, r.id], target: v.id }).ok); run(s, 8); assert.ok(Math.abs(w.x - x) < 2, `went from ${x | 0} to ${w.x | 0}`); assert.ok(r.x > 55, 'the rocket team should go');
});
test('a rocket truck boxed in by barricades pushes out, so the battle can end', () => { const s = make(), t = foe(s, 'hailstorm', 100, 40, false); for (let a = 0; a < 6; a++) s.spawn('barricade', 0, 100 + Math.cos(a * 1.047) * 5, 40 + Math.sin(a * 1.047) * 5); s.refreshGrid(); for (const e of s.ents) if (e.side === 0) e.wp = []; run(s, 90); assert.equal(s.over, null); assert.ok(Math.hypot(t.x - 100, t.z - 40) > 6, 'still stuck after a minute and a half'); });
test('the same battle plays out the same, unit by unit', () => {
  const go = () => { const s = new Sim(MISSIONS[3], { seed: 11 }), b = brain(s, 3, 'smart', 4), out = []; for (let i = 0; i < 150 * TPS && !s.over; i++) { s.step(); b(s.events.splice(0)); if (i % 200 === 0) out.push(s.ents.map((e) => [e.id, e.x, e.z, e.hp, e.a].join()).join(';')); } return out; }; const a = go(), b = go(); assert.ok(a.length > 5); assert.deepEqual(a, b);
});
