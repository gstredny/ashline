// Everything the game promises the player on a card, a button or an upgrade must really happen.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sim } from '../src/sim/sim.js';
import { MISSIONS } from '../src/sim/missions.js';
import { TPS, POWERS, UPGRADES, UPGRADE_MAX, UNITS } from '../src/sim/data.js';
import { brain } from './bots.js';

const poor = (i) => ({ ...MISSIONS[i], foe: { start: 0, income: 0, base: 1 } });
const make = (o = {}, i = 0) => { const s = new Sim(poor(i), { powers: Object.keys(POWERS), ...o }); s.money = 1e5; s.begun = true; return s; };
const run = (s, sec) => { const ev = []; for (let k = 0; k < sec * TPS && !s.over; k++) { s.step(); ev.push(...s.events.splice(0)); } return ev; };
/** An enemy that stands still, does nothing and does not die. */
const dummy = (s, kind, x, z) => { const e = s.spawn(kind, 1, x, z); e.def = { ...e.def, speed: 0, weapons: [] }; e.still = true; e.wp = []; e.hp = e.max = 1e6; return e; };
const lostIn = (s, t, sec) => { const a = t.hp; run(s, sec); return a - t.hp; };

test('every upgrade does what its picture says, more with every dot, and is worth having', () => {
  const seen = new Set(), check = (k, f, min) => { const v = Array.from({ length: UPGRADE_MAX + 1 }, (_, n) => f(n ? { [k]: n } : {})); seen.add(k); for (let n = 1; n < v.length; n++) assert.ok(v[n] > v[n - 1], `${k} dot ${n}: ${v}`); assert.ok(v.at(-1) >= v[0] * min, `${k}: ${v[0]} to ${v.at(-1)}`); };
  check('hit', (up) => { const s = make({ upgrades: up, seed: 9 }), t = dummy(s, 'boar', 60, 40); s.spawn('warden', 0, 40, 40); return lostIn(s, t, 40); }, 1.3);
  check('troop', (up) => { const s = make({ upgrades: up }); s.cmd({ t: 'train', kind: 'rifle' }); run(s, 4); return s.ents.find((e) => e.kind === 'rifle').max; }, 1.4);
  check('base', (up) => make({ upgrades: up }).hq.max, 1.8);
  check('money', (up) => new Sim(MISSIONS[0], { upgrades: up }).income, 1.29); check('money', (up) => new Sim(MISSIONS[0], { upgrades: up }).money, 2); assert.deepEqual([...seen].sort(), Object.keys(UPGRADES).sort());
});
test('your upgrades are yours: the enemy gets nothing from them', () => { const a = make(), b = make({ upgrades: { hit: 6, troop: 6, base: 6, money: 6 } }); assert.equal(a.den.max, b.den.max); assert.equal(a.foe.income, b.foe.income); assert.equal(a.spawn('boar', 1, 60, 40).max, b.spawn('boar', 1, 60, 40).max); const hurt = (s) => { const t = s.spawn('warden', 0, 40, 40), h = t.hp; s.damage(t, 100, 'ap', s.den, null, null); return h - t.hp; }; assert.equal(hurt(a), hurt(b)); });
test('tanks are thick in front and thin behind', () => { const hit = (fx) => { const s = make(), t = dummy(s, 'boar', 70, 40), a = t.hp; s.damage(t, 100, 'ap', null, fx, 40); return a - t.hp; }, front = hit(50), back = hit(90), top = hit(null); assert.ok(front < top && top < back, `${front} ${top} ${back}`); });
test('troops say what they cannot do: tanks leave helicopters alone and find something they can hit', () => { const s = make(), h = dummy(s, 'vulture', 55, 40), w = s.spawn('warden', 0, 30, 40); const a = h.hp; run(s, 25); assert.equal(h.hp, a); assert.ok(w.x > 65, `the tank stopped at ${w.x | 0} for something it cannot hit`); });
test('each general does what the card says', () => {
  const time = (g) => { const s = make({ general: g }); s.cmd({ t: 'train', kind: 'warden' }); return s.queue[0].time; }; assert.equal(time('ortega'), time('voss') / 2);
  const v = make({ general: 'voss' }), o = make(); for (const k of ['warden', 'heavy', 'truck', 'lynx']) { assert.ok(Math.abs(v.cost(k) / o.cost(k) - .88) < .01, k); assert.ok(Math.abs(v.spawn(k, 0, 40, 40).max / o.spawn(k, 0, 40, 40).max - 1.2) < .001, k); } assert.equal(v.cost('rifle'), o.cost('rifle')); assert.equal(v.cost('heli'), o.cost('heli'));
  const hit = (g) => { const s = make({ general: g, seed: 4 }), t = dummy(s, 'conscript', 80, 40); s.spawn('truck', 0, 40, 40); return lostIn(s, t, 40); }; assert.ok(Math.abs(hit('kane') / hit('ortega') - 1.25) < .02); const k = make({ general: 'kane' }); k.powers.forEach((p) => assert.ok(Math.abs(p.cool / POWERS[p.key].cool - .8) < .001));
});
test('one tap on a power: it finds the best place itself, does its job, and has to recharge', () => {
  for (const key of ['barrage', 'airstrike', 'fire']) { const s = make(), alone = dummy(s, 'conscript', 60, 20), L = [0, 1, 2].map((n) => dummy(s, 'conscript', 80 + n * 2, 50)); s.powers.forEach((p) => { p.at = 0; }); s.hq.wp = []; const r = s.cmd({ t: 'power', key }); assert.ok(r.ok); assert.ok(Math.hypot(r.x - 82, r.z - 50) < 4, `${key} aimed at ${r.x | 0},${r.z | 0}`); run(s, 13); assert.ok(L.every((e) => e.max - e.hp > 100), `${key}: ${L.map((e) => e.max - e.hp | 0)}`); assert.equal(alone.hp, alone.max); assert.equal(s.cmd({ t: 'power', key }).why, 'wait'); }
  const s = make(); s.powers.forEach((p) => { p.at = 0; }); assert.equal(s.cmd({ t: 'power', key: 'repair' }).why, 'nothing', 'a repair with nothing to mend was spent'); { const r = s.cmd({ t: 'power', key: 'barrage' }); assert.ok(r.ok && Math.hypot(r.x - s.den.x, r.z - s.den.z) < 1, 'with nobody on the field it goes for their base'); }
  const e = s.spawn('warden', 0, 40, 40); e.hp = e.max * .2; assert.ok(s.cmd({ t: 'power', key: 'repair' }).ok); run(s, 6); assert.ok(e.hp > e.max * .65, `${e.hp / e.max}`); assert.ok(s.cmd({ t: 'power', key: 'reserve' }).ok); assert.equal(s.ents.filter((q) => q.kind === 'warden').length, 3); assert.equal(s.used(0), UNITS.warden.cap, 'free tanks count against the limit');
});
test('repairing your base with a power works when only the base is hurt', () => { const s = make(); s.powers.forEach((p) => { p.at = 0; }); s.hq.hp = s.hq.max * .4; assert.ok(s.cmd({ t: 'power', key: 'repair' }).ok); run(s, 8); assert.ok(s.hq.hp > s.hq.max * .55); });
test('the same battle plays out the same, unit by unit', () => {
  const go = () => { const s = new Sim(MISSIONS[3], { seed: 11 }), b = brain(s, 3, 'smart', 4), out = []; for (let i = 0; i < 90 * TPS && !s.over; i++) { s.step(); b(); s.events.length = 0; if (i % 200 === 0) out.push(s.ents.map((e) => [e.id, e.x, e.z, e.hp, e.a].join()).join(';')); } return out; }; const a = go(), b = go(); assert.ok(a.length > 5); assert.deepEqual(a, b);
});
