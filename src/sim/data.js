// Every number that decides a battle lives here. Distances in metres, times in seconds.
export const TPS = 20;

// Damage multiplier: what each weapon does to each kind of armor.
export const VS = {
  bullet:  { inf: 1.0, light: .42, heavy: .07, air: .15, struct: .15 },
  cannon:  { inf: .45, light: .7,  heavy: .2,  air: 1.15, struct: .25 },
  ap:      { inf: .35, light: 1.0, heavy: 1.0, air: 0,   struct: .35 },
  he:      { inf: 1.25, light: .8, heavy: .42, air: 0,   struct: .4 },
  missile: { inf: .2,  light: 1.1, heavy: 1.3, air: 1.7, struct: .3 },
  fire:    { inf: 1.4, light: .5,  heavy: .22, air: 0,   struct: .3 },
};

const w = (o) => ({ min: 0, splash: 0, acc: 1, air: false, ground: true, speed: 0, burst: 1, gap: .12, ...o });

export const UNITS = {
  // ---- your troops. The enemy fields the same seven, see TWIN below.
  rifle:     { name: 'Soldiers', blurb: 'Cheap and quick. Send plenty.', cost: 50, time: 2, hp: 300, men: 5, armor: 'inf', r: 1.6, speed: 6, turn: 9, cap: 1,
               weapons: [w({ type: 'bullet', dmg: 11, reload: .25, range: 17, proj: 'bullet', air: true, acc: .85 })] },
  warden:    { name: 'Tank', blurb: 'Rolls over soldiers. Cannot shoot at helicopters.', cost: 200, time: 4, hp: 1050, armor: 'heavy', r: 2.9, speed: 7, turn: 1.5, cap: 2, veh: true, face: .75,
               weapons: [w({ type: 'ap', dmg: 135, reload: 2.7, range: 25, proj: 'shell', speed: 150, acc: .9 }), w({ type: 'bullet', dmg: 7, reload: .2, range: 18, proj: 'bullet', aux: true, acc: .8 })] },
  rocket:    { name: 'Rocket team', blurb: 'Kills tanks and helicopters. Soldiers overrun it.', cost: 100, time: 3, hp: 210, men: 3, armor: 'inf', r: 1.5, speed: 5.4, turn: 9, cap: 1,
               weapons: [w({ type: 'missile', dmg: 105, reload: 3.6, range: 25, proj: 'rocket', speed: 38, burst: 2, gap: .5, air: true, acc: .9 })] },
  heli:      { name: 'Helicopter', blurb: 'Hunts tanks and trucks, which cannot shoot back.', cost: 300, time: 5, hp: 560, armor: 'air', r: 3, speed: 12, turn: 2.4, cap: 3, fly: 10,
               weapons: [w({ type: 'missile', dmg: 80, reload: 4.4, range: 22, proj: 'rocket', speed: 40, burst: 2, gap: .4, acc: .85 }), w({ type: 'cannon', dmg: 13, reload: .2, range: 19, proj: 'bullet', heavy: true, air: true, aux: true, acc: .75 })] },
  lynx:      { name: 'Anti-air', blurb: 'Shoots helicopters down. Tanks crush it.', cost: 150, time: 4, hp: 560, armor: 'light', r: 2.5, speed: 9, turn: 2.6, cap: 2, veh: true,
               weapons: [w({ type: 'cannon', dmg: 24, reload: .28, range: 24, proj: 'bullet', heavy: true, air: true, acc: .9, first: 'air' })] },
  truck:     { name: 'Rocket truck', blurb: 'Shells people on foot from far away. Helpless up close.', cost: 300, time: 5, hp: 380, armor: 'light', r: 2.8, speed: 5.6, turn: 1.4, cap: 3, veh: true,
               weapons: [w({ type: 'he', dmg: 46, reload: 5.5, range: 46, min: 12, proj: 'arc', speed: 32, splash: 4.6, burst: 8, gap: .22, acc: .6, rocketArt: true })] },
  heavy:     { name: 'Heavy tank', blurb: 'Beats any tank head on. Slow.', cost: 400, time: 6, hp: 2300, armor: 'heavy', r: 3.6, speed: 3.6, turn: .9, cap: 4, veh: true, face: .6,
               weapons: [w({ type: 'ap', dmg: 135, reload: 3.3, range: 25, proj: 'shell', speed: 150, burst: 2, gap: .3, acc: .87 }), w({ type: 'bullet', dmg: 7, reload: .2, range: 18, proj: 'bullet', aux: true, acc: .8 })] },
  // ---- the bases. Theirs is the same as yours.
  command:   { name: 'Your base', base: true, hp: 4000, armor: 'struct', r: 7.5,
               weapons: [w({ type: 'bullet', dmg: 14, reload: .22, range: 20, proj: 'bullet', aux: true, air: true, acc: .8 })] },
};

UNITS.den = { ...UNITS.command, name: 'Enemy base' };

/** Both sides have the same things. Each of yours, and the one in enemy colors. */
export const TWIN = { rifle: 'conscript', warden: 'boar', rocket: 'breaker', heli: 'vulture', lynx: 'flak', truck: 'hailstorm', heavy: 'mammoth' };
export const TROOPS = Object.keys(TWIN);
for (const k of TROOPS) { const { cost, blurb, ...same } = UNITS[k]; UNITS[TWIN[k]] = { ...same, twin: k, worth: cost, bounty: Math.round(cost * .1) }; }
/** The type of anything on the field, whichever side it is on. */
export const typeOf = (k) => UNITS[k].twin || k;
/** What each type beats, for the same money. The cards show this and tests/beats.test.js proves it. */
export const BEATS = {
  rifle: ['rocket'], warden: ['rifle', 'lynx'], rocket: ['warden', 'heli', 'heavy'], heli: ['warden', 'heavy', 'truck'], lynx: ['heli'], truck: ['rifle', 'rocket'], heavy: ['warden', 'rifle', 'lynx'],
};
export const beatenBy = (type) => TROOPS.filter((k) => BEATS[k].includes(type));

export const CAP = 16;                                                     // the biggest army a side can have
export const FAST = 180;                                                  // win within this many seconds for the third star
export const OVERTIME = 240;                                              // seconds until both bases start to burn
export const RANKS = [2.2, 6];                                             // veteran, elite: multiples of its own cost destroyed

export const POWERS = {
  barrage:  { name: 'Artillery', blurb: 'Ten big shells land where most of them are.', cool: 70, first: 25, r: 9, lands: 3 },
  airstrike:{ name: 'Airstrike', blurb: 'A jet drops a line of bombs where most of them are.', cool: 100, first: 45, r: 7, lands: 2.9 },
  repair:   { name: 'Repair', blurb: 'Mends the troops that need it most.', cool: 80, first: 30, r: 20 },
  reserve:  { name: 'Two tanks', blurb: 'Two free tanks roll out of your base.', cool: 130, first: 60, r: 5 },
  fire:     { name: 'Firestorm', blurb: 'Sets the ground on fire where most of them are.', cool: 75, first: 30, r: 8.5, lands: 3 },
};

export const GENERALS = {
  ortega: { name: 'Maj. Sol Ortega', role: 'Engineer', unlock: 0, power: 'repair', perk: 'Everything you add arrives twice as fast.' },
  voss:   { name: 'Col. Mara Voss', role: 'Armor', unlock: 3, power: 'reserve', perk: 'Tanks, trucks and anti-air cost 12% less and have 20% more health.' },
  kane:   { name: 'Gen. Idris Kane', role: 'Artillery', unlock: 5, power: 'fire', perk: 'Rocket trucks hit 25% harder. Your power recharges 20% faster.' },
};

/** Four things a star can buy, six times each: 24 stars in the campaign, 24 to spend. What they do is in the Sim constructor. */
export const UPGRADES = { hit: 'Hit harder', troop: 'Tougher troops', base: 'Stronger base', money: 'More money' };
export const UPGRADE_MAX = 6;

/** hp and dmg: theirs. foe: how fast their money comes in. income and start: yours. */
export const DIFFICULTY = {
  easy:   { name: 'Easy', hp: .8, dmg: .75, foe: .75, income: 1.2, start: 1.3 },
  normal: { name: 'Normal', hp: 1, dmg: 1, foe: 1, income: 1, start: 1 },
  hard:   { name: 'Hard', hp: 1.1, dmg: 1.1, foe: 1.25, income: 1, start: 1 },
};
