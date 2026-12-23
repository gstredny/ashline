// Every number that decides a battle lives here. Distances in metres, times in seconds.
export const TPS = 20;

// Damage multiplier: what each weapon does to each kind of armor.
export const VS = {
  bullet:  { inf: 1.0, light: .42, heavy: .07, air: .15, drone: 1.0, struct: .22 },
  cannon:  { inf: .45, light: .7,  heavy: .2,  air: 1.15, drone: 1.3, struct: .5 },
  ap:      { inf: .35, light: 1.0, heavy: 1.0, air: 0,   drone: 0,   struct: .8 },
  he:      { inf: 1.25, light: .8, heavy: .42, air: 0,   drone: 0,   struct: 1.0 },
  missile: { inf: .2,  light: 1.1, heavy: 1.3, air: 1.7, drone: .6, struct: .8 },
  rail:    { inf: .5,  light: 1.0, heavy: 1.7, air: 0,   drone: 0,   struct: 1 },
  fire:    { inf: 1.4, light: .5,  heavy: .22, air: 0,   drone: 0,   struct: .6 },
};

const w = (o) => ({ min: 0, splash: 0, acc: 1, air: false, ground: true, speed: 0, burst: 1, gap: .12, ...o });

export const UNITS = {
  // ---- your emplacements
  mgnest:    { name: 'MG nest', blurb: 'Shreds infantry and drones. Useless against tanks.', build: 'def', cost: 100, time: 2.5, hp: 430, armor: 'struct', r: 2.2, turn: 5,
               weapons: [w({ type: 'bullet', dmg: 9.5, reload: .15, range: 21, proj: 'bullet', air: true, acc: .9 })] },
  atgun:     { name: 'Anti-tank gun', blurb: 'Punches through armor. Slow against infantry.', build: 'def', cost: 190, time: 4, hp: 520, armor: 'struct', r: 2.6, turn: 1.8,
               weapons: [w({ type: 'ap', dmg: 165, reload: 2.5, range: 28, proj: 'shell', speed: 150, acc: .93 })] },
  barricade: { name: 'Barricade', blurb: 'Concrete and wire. Holds them under your guns.', build: 'def', cost: 45, time: 1.5, hp: 900, armor: 'struct', r: 2.4, weapons: [] },
  howitzer:  { name: 'Howitzer', blurb: 'Fires over ridges at huge range. Cannot hit anything close.', build: 'def', cost: 340, time: 6, hp: 420, armor: 'struct', r: 3.2, turn: .9,
               weapons: [w({ type: 'he', dmg: 150, reload: 4.6, range: 52, min: 15, proj: 'arc', speed: 34, splash: 5.5, acc: .7 })] },
  sam:       { name: 'SAM battery', blurb: 'Kills helicopters at long range. Also hits armor.', build: 'def', cost: 280, time: 5, hp: 400, armor: 'struct', r: 2.6, turn: 2.5,
               weapons: [w({ type: 'missile', dmg: 92, reload: 3.4, range: 37, proj: 'rocket', speed: 46, burst: 2, gap: .35, air: true, first: 'air' })] },
  rail:      { name: 'Railgun', blurb: 'One shot goes through everything in line.', build: 'def', cost: 620, time: 8, hp: 700, armor: 'struct', r: 3, turn: 1.1,
               weapons: [w({ type: 'rail', dmg: 520, reload: 5.5, range: 42, proj: 'rail' })] },
  depot:     { name: 'Supply depot', blurb: 'Raises your income. Goes on a marked supply point.', build: 'def', cost: 130, time: 3, hp: 480, armor: 'struct', r: 3.4, weapons: [] },
  mine:      { name: 'Minefield', blurb: 'Six buried charges. One use each.', build: 'def', cost: 90, time: 1, hp: 1, armor: 'struct', r: .6, weapons: [] },
  // ---- your troops. The enemy fields the same seven, see TWIN below.
  rifle:     { name: 'Soldiers', blurb: 'Cheap and quick. Dig in when they stand still.', build: 'troop', cost: 50, time: 2, hp: 300, men: 5, armor: 'inf', r: 1.6, speed: 6, turn: 9, cap: 1, line: 0,
               weapons: [w({ type: 'bullet', dmg: 11, reload: .25, range: 17, proj: 'bullet', air: true, acc: .85 })] },
  warden:    { name: 'Tank', blurb: 'Rolls over soldiers. Cannot shoot at helicopters.', build: 'troop', cost: 200, time: 4, hp: 1050, armor: 'heavy', r: 2.9, speed: 7, turn: 1.5, cap: 2, line: 0, veh: true, face: .75,
               weapons: [w({ type: 'ap', dmg: 135, reload: 2.7, range: 25, proj: 'shell', speed: 150, acc: .9 }), w({ type: 'bullet', dmg: 7, reload: .2, range: 18, proj: 'bullet', aux: true, acc: .8 })] },
  rocket:    { name: 'Rocket team', blurb: 'Kills tanks and helicopters. Soldiers overrun it.', build: 'troop', cost: 100, time: 3, hp: 210, men: 3, armor: 'inf', r: 1.5, speed: 5.4, turn: 9, cap: 1, line: 1,
               weapons: [w({ type: 'missile', dmg: 105, reload: 3.6, range: 25, proj: 'rocket', speed: 38, burst: 2, gap: .5, air: true, acc: .9 })] },
  heli:      { name: 'Helicopter', blurb: 'Hunts tanks and trucks, which cannot shoot back.', build: 'troop', cost: 300, time: 5, hp: 560, armor: 'air', r: 3, speed: 12, turn: 2.4, cap: 3, line: 1, fly: 10,
               weapons: [w({ type: 'missile', dmg: 80, reload: 4.4, range: 22, proj: 'rocket', speed: 40, burst: 2, gap: .4, acc: .85 }), w({ type: 'cannon', dmg: 13, reload: .2, range: 19, proj: 'bullet', heavy: true, air: true, aux: true, acc: .75 })] },
  lynx:      { name: 'Anti-air', blurb: 'Shoots helicopters down. Tanks crush it.', build: 'troop', cost: 150, time: 4, hp: 560, armor: 'light', r: 2.5, speed: 9, turn: 2.6, cap: 2, line: 1, veh: true,
               weapons: [w({ type: 'cannon', dmg: 24, reload: .28, range: 24, proj: 'bullet', heavy: true, air: true, acc: .9, first: 'air' })] },
  truck:     { name: 'Rocket truck', blurb: 'Shells people on foot from far away. Helpless up close.', build: 'troop', cost: 300, time: 5, hp: 380, armor: 'light', r: 2.8, speed: 5.6, turn: 1.4, cap: 3, line: 2, veh: true,
               weapons: [w({ type: 'he', dmg: 46, reload: 9, range: 46, min: 12, proj: 'arc', speed: 32, splash: 4.6, burst: 8, gap: .22, acc: .5, rocketArt: true })] },
  heavy:     { name: 'Heavy tank', blurb: 'Beats any tank head on. Slow.', build: 'troop', cost: 400, time: 6, hp: 2300, armor: 'heavy', r: 3.6, speed: 3.6, turn: .9, cap: 4, line: 0, veh: true, face: .6,
               weapons: [w({ type: 'ap', dmg: 135, reload: 3.3, range: 25, proj: 'shell', speed: 150, burst: 2, gap: .3, acc: .87 }), w({ type: 'bullet', dmg: 7, reload: .2, range: 18, proj: 'bullet', aux: true, acc: .8 })] },
  // ---- old enemies, kept for later missions
  raider:    { name: 'Raider car', note: 'Fast. Goes for your supply depots.', foe: true, bounty: 13, hp: 290, armor: 'light', r: 2, speed: 10.5, turn: 2.6, veh: true, hold: .5, hunts: 'depot',
               weapons: [w({ type: 'bullet', dmg: 8, reload: .16, range: 15, proj: 'bullet', heavy: true, acc: .8 })] },
  jackal:    { name: 'Jackal light tank', note: 'Light tank. MG fire hurts it, slowly.', foe: true, bounty: 23, hp: 540, armor: 'light', r: 2.4, speed: 6.8, turn: 1.9, veh: true, hold: .8,
               weapons: [w({ type: 'ap', dmg: 78, reload: 2.4, range: 20, proj: 'shell', speed: 140, acc: .85 })] },
  wasp:      { name: 'Wasp drones', note: 'Exploding drones. Volume of fire stops them.', foe: true, bounty: 3, hp: 46, armor: 'drone', r: .6, speed: 14, turn: 4.5, fly: 5.5, bomb: { dmg: 175, splash: 3.2 }, weapons: [] },
  goliath:   { name: 'Goliath siege tank', note: 'Siege tank. One shell can flatten a nest.', foe: true, boss: true, bounty: 240, hp: 9000, armor: 'heavy', r: 4.8, speed: 2.3, turn: .5, veh: true, hold: .66, face: .7,
               weapons: [w({ type: 'he', dmg: 420, reload: 6.5, range: 34, proj: 'shell', speed: 80, splash: 6.5, acc: .9, big: true }), w({ type: 'bullet', dmg: 9, reload: .16, range: 17, proj: 'bullet', aux: true, acc: .8 })] },
  colossus:  { name: 'The Colossus', note: 'Three turrets on eight tracks. The last thing they have.', foe: true, boss: true, bounty: 0, hp: 24000, armor: 'heavy', r: 7.5, speed: 1.75, turn: .3, veh: true, hold: .6, face: .75,
               weapons: [w({ type: 'he', dmg: 330, reload: 5.5, range: 38, proj: 'shell', speed: 90, splash: 6, burst: 2, gap: .45, acc: .9, big: true }),
                         w({ type: 'ap', dmg: 150, reload: 3.2, range: 27, proj: 'shell', speed: 150, burst: 2, gap: .3, acc: .9, turret2: true }),
                         w({ type: 'bullet', dmg: 11, reload: .14, range: 19, proj: 'bullet', aux: true, acc: .85, air: true })] },
  command:   { name: 'Your base', hp: 3000, armor: 'struct', r: 7.5, weapons: [w({ type: 'bullet', dmg: 9, reload: .22, range: 17, proj: 'bullet', aux: true, air: true, acc: .8 })] },
};

/** Both sides have the same things. Each of yours, what the enemy calls it, and how close it comes before it stops to fight. */
export const TWIN = { rifle: ['conscript', .85], warden: ['boar', .78], rocket: ['breaker', .92], heli: ['vulture', .75], lynx: ['flak', .8], truck: ['hailstorm', .95], heavy: ['mammoth', .72] };
export const TROOPS = Object.keys(TWIN);
for (const k of TROOPS) { const { build, cost, cap, line, blurb, ...same } = UNITS[k], [id, hold] = TWIN[k]; UNITS[id] = { ...same, foe: true, twin: k, worth: cost, bounty: Math.round(cost * .1), hold }; }
/** The type of anything on the field, whichever side it is on. */
export const typeOf = (k) => UNITS[k].twin || k;
/** What each type beats, for the same money. The cards show this and tests/beats.test.js proves it. */
export const BEATS = {
  rifle: ['rocket'], warden: ['rifle', 'lynx'], rocket: ['warden', 'heli', 'heavy'], heli: ['warden', 'heavy', 'truck'], lynx: ['heli'], truck: ['rifle', 'rocket'], heavy: ['warden', 'rifle', 'lynx'],
};
export const beatenBy = (type) => TROOPS.filter((k) => BEATS[k].includes(type));

export const LEVEL = { dmg: .32, hp: .3, range: .05, cost: [.65, .95] };   // field upgrades for an emplacement
export const RANKS = [2.2, 6];                                             // veteran, elite: multiples of own cost destroyed

export const POWERS = {
  barrage:  { name: 'Artillery barrage', blurb: 'Ten shells on one spot. Lands after 2 seconds.', cool: 70, first: 25, r: 9 },
  airstrike:{ name: 'Airstrike', blurb: 'A jet drops a line of bombs away from your base.', cool: 100, first: 45, r: 7 },
  repair:   { name: 'Field workshop', blurb: 'Gives troops nearby half their health back, and mends some of your base.', cool: 80, first: 30, r: 20 },
  reserve:  { name: 'Armored reserve', blurb: 'Two free tanks arrive, above your troop limit.', cool: 130, first: 60, r: 5 },
  fire:     { name: 'Firestorm', blurb: 'Sets the ground alight for 9 seconds.', cool: 75, first: 30, r: 8.5 },
};

export const GENERALS = {
  ortega: { name: 'Maj. Sol Ortega', role: 'Engineer', unlock: 0, power: 'repair', perk: 'Everything you add arrives twice as fast.' },
  voss:   { name: 'Col. Mara Voss', role: 'Armor', unlock: 3, power: 'reserve', perk: 'Tanks, trucks and anti-air cost 12% less and have 20% more health.' },
  kane:   { name: 'Gen. Idris Kane', role: 'Artillery', unlock: 5, power: 'fire', perk: 'Rocket trucks hit 25% harder. Your power recharges 20% faster.' },
};

export const UPGRADES = {
  rounds:  { group: 'Weapons', name: 'Tungsten rounds', effect: ['+12% gun damage', '+24% gun damage', '+36% gun damage'] },
  charges: { group: 'Weapons', name: 'Shaped charges', effect: ['+12% shell and missile damage', '+24% shell and missile damage', '+36% shell and missile damage'] },
  optics:  { group: 'Weapons', name: 'Long optics', effect: ['+5% range', '+10% range', '+15% range'] },
  walls:   { group: 'Base', name: 'Hardened concrete', effect: ['+15% base health', '+30% base health', '+45% base health'] },
  crews:   { group: 'Base', name: 'Repair crews', effect: ['Your base mends 0.3% a second', 'Your base mends 0.6% a second', 'Your base mends 0.9% a second'] },
  drill:   { group: 'Troops', name: 'Combat drill', effect: ['+12% troop health', '+24% troop health', '+36% troop health, and a bigger army'] },
  supply:  { group: 'Command', name: 'Supply lines', effect: ['+10% income', '+20% income', '+30% income'] },
  chest:   { group: 'Command', name: 'War chest', effect: ['Start with $90 more', 'Start with $180 more', 'Start with $270 more'] },
};
export const UPGRADE_COST = [1, 2, 3];

export const DIFFICULTY = {
  easy:   { name: 'Easy', hp: .78, dmg: .72, count: .8, income: 1.25, start: 1.35 },
  normal: { name: 'Normal', hp: 1, dmg: 1, count: 1, income: 1, start: 1 },
  hard:   { name: 'Hard', hp: 1.1, dmg: 1.1, count: 1.2, income: 1, start: 1 },
};
