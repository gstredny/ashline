// The campaign. x runs from your side (0) to the enemy side (140); z runs 0 (top of the screen) to 80.
// Every mission: two bases, and both sides buy from the same list. Each mission adds one new thing, to both sides.
// adds: what is new. plan: what the enemy buys, one after the other, over and over; the screen always shows the next one.
// start, income: your money at the start and per second. foe: the same for the enemy, and how strong his base is next to yours.
// foe.normal: this much more money for him, on Normal only. From mission 4 on, so tapping anything wins clearly less often than choosing well.
export const W = 140, H = 80;

export const MISSIONS = [
  {
    id: 'm1', name: 'First light', place: 'Harrow farms', theme: 'fields', hq: [14, 40], den: [98, 40], start: 100, income: 6, foe: { start: 60, income: 3.9, base: 0.5 },
    brief: 'The Karn Legion crossed the border at dawn and dug in at Harrow farms. All they have is soldiers. So do you.',
    tip: 'Tap Soldiers. They march off and attack by themselves.',
    adds: ['rifle'], plan: ['rifle'],
    ridges: [{ p: [[52, -4], [60, 9], [74, 12], [96, 4]], r: 9, h: 9 }, { p: [[48, 86], [58, 70], [76, 66], [98, 74]], r: 10, h: 10 }],
    woods: [[34, 10, 6], [116, 18, 7], [118, 62, 8], [36, 70, 6]],
    roads: [[[0, 41], [22, 40], [48, 44], [72, 38], [98, 40], [140, 40]], [[72, 38], [84, 22], [110, 10]]],
    ruins: [[62, 26, 9, 7, .2], [74, 55, 8, 6, -.15]],
  },
  {
    id: 'm2', name: 'Dust road', place: 'Kessel quarry', theme: 'desert', hq: [14, 38], den: [98, 40], start: 200, income: 8, foe: { start: 170, income: 6.8, base: 0.8 },
    brief: 'You have tanks now. So do they. A tank rolls right over soldiers.',
    tip: 'Tanks beat soldiers. Only another tank stops a tank here.',
    adds: ['warden'], plan: ['rifle', 'rifle', 'warden', 'rifle', 'rifle', 'rifle'],
    ridges: [{ p: [[44, -4], [54, 12], [70, 20], [88, 16], [100, 0]], r: 9, h: 13 }, { p: [[54, 58], [66, 55], [78, 58]], r: 7, h: 11 }, { p: [[40, 86], [60, 78], [110, 80]], r: 6, h: 10 }],
    woods: [],
    roads: [[[0, 38], [30, 38], [58, 38], [80, 37], [98, 40], [140, 38]], [[30, 38], [46, 60], [66, 68], [84, 62], [98, 40]]],
    ruins: [[114, 24, 8, 8, .4], [34, 20, 7, 6, 0]],
  },
  {
    id: 'm3', name: 'Cold front', place: 'Orsk pass', theme: 'snow', hq: [14, 41], den: [98, 41], start: 200, income: 8, foe: { start: 170, income: 6.8, base: 0.9 },
    brief: 'Orsk is the last open pass. Rocket teams stop tanks, and soldiers stop rocket teams. Both sides know it.',
    tip: 'Rocket teams beat tanks. Soldiers beat rocket teams. Tanks beat soldiers.',
    adds: ['rocket'], plan: ['warden', 'rocket', 'rocket', 'rifle', 'rifle', 'rifle', 'warden', 'warden', 'rocket', 'rifle', 'rifle'],
    ridges: [{ p: [[47, 41], [57, 43], [67, 40]], r: 8, h: 14 }, { p: [[40, -4], [66, 4], [110, 0]], r: 8, h: 15 }, { p: [[36, 86], [70, 80], [112, 82]], r: 8, h: 14 }],
    woods: [[120, 40, 6], [38, 16, 5], [40, 68, 5], [118, 14, 6]],
    roads: [[[0, 42], [28, 40], [44, 26], [70, 24], [86, 34], [98, 41], [140, 41]], [[28, 40], [44, 57], [68, 58], [86, 48], [98, 41]]],
    ruins: [[30, 24, 7, 6, .3]],
  },
  {
    id: 'm4', name: 'Broken bridge', place: 'River Tamsen', theme: 'river', hq: [14, 40], den: [98, 40], start: 300, income: 10, foe: { start: 360, income: 12, base: 1, normal: 1.3 },
    brief: 'Two bridges, and their tanks are on both. Helicopters do not need a bridge.',
    tip: 'Helicopters beat tanks, and tanks cannot shoot back. Rocket teams beat helicopters.',
    adds: ['heli'], plan: ['warden', 'warden', 'rifle', 'rifle', 'heli', 'rocket', 'rocket', 'rifle', 'warden', 'heli'],
    ridges: [{ p: [[108, -2], [116, 10]], r: 8, h: 11 }, { p: [[104, 86], [116, 76]], r: 8, h: 11 }],
    river: { p: [[60, -6], [53, 14], [60, 40], [54, 60], [60, 86]], w: 12 }, bridges: [[56, 26, 24, 9, 0], [57, 53, 24, 9, 0]],
    woods: [[34, 12, 6], [36, 70, 6], [120, 40, 7]],
    roads: [[[0, 40], [24, 40], [40, 27], [56, 26], [74, 27], [98, 40], [140, 40]], [[24, 40], [40, 52], [57, 53], [74, 52], [98, 40]]],
    ruins: [[82, 14, 8, 6, 0], [112, 24, 9, 7, .2], [82, 67, 8, 7, -.2]],
  },
  {
    id: 'm5', name: 'Rotor season', place: 'Lorne highlands', theme: 'highland', hq: [14, 40], den: [98, 40], start: 300, income: 10, foe: { start: 390, income: 13, base: 1, normal: 1.3 },
    brief: 'They have stopped using the roads. Gunships are coming over the highlands, and you finally have something built to bring them down.',
    tip: 'Anti-air beats helicopters. Tanks beat anti-air.',
    adds: ['lynx'], plan: ['heli', 'rifle', 'rifle', 'heli', 'lynx', 'warden', 'warden', 'rifle', 'heli', 'heli', 'rocket', 'rocket'],
    ridges: [{ p: [[44, 25], [56, 28], [70, 24]], r: 7, h: 12 }, { p: [[46, 58], [60, 55], [74, 59]], r: 7, h: 12 }, { p: [[100, -4], [122, 8]], r: 9, h: 14 }, { p: [[100, 84], [124, 74]], r: 9, h: 14 }],
    woods: [[34, 10, 6], [32, 70, 6], [118, 26, 5], [118, 56, 5]],
    roads: [[[0, 40], [40, 41], [74, 41], [98, 40], [140, 40]], [[26, 40], [40, 14], [74, 12], [98, 40]]],
    ruins: [[58, 41, 7, 6, .5], [84, 18, 7, 6, .1]],
  },
  {
    id: 'm6', name: 'Blackout', place: 'Vesna district', theme: 'night', hq: [14, 40], den: [98, 40], start: 300, income: 11, foe: { start: 300, income: 11, base: 1, normal: 1.3 },
    brief: 'The power is out across Vesna and the streets are full of their soldiers. Your rocket trucks can hit them from far away. Theirs can hit you.',
    tip: 'Rocket trucks beat anything on foot. Helicopters beat rocket trucks.',
    adds: ['truck'], plan: ['rifle', 'rifle', 'rifle', 'truck', 'warden', 'rocket', 'rocket', 'rocket', 'heli', 'rifle', 'rifle', 'truck', 'warden'],
    ridges: [], woods: [],
    roads: [[[0, 40], [140, 40]], [[30, 40], [30, 14], [140, 14]], [[30, 40], [30, 66], [140, 66]], [[56, 14], [56, 66]], [[84, 14], [84, 66]]],
    ruins: [[43, 27, 20, 12, 0], [70, 27, 20, 12, 0], [43, 53, 20, 12, 0], [70, 53, 20, 12, 0], [122, 27, 18, 12, 0], [122, 53, 18, 12, 0], [44, 3, 26, 6, 0], [82, 3, 26, 6, 0], [44, 77, 26, 6, 0], [82, 77, 26, 6, 0]],
  },
  {
    id: 'm7', name: 'Ashfall', place: 'Brandt steelworks', theme: 'ash', hq: [14, 40], den: [98, 40], start: 400, income: 13, foe: { start: 480, income: 15.6, base: 1, normal: 1.3 },
    brief: 'The steelworks has burned for three days. Both sides pulled their heavy tanks out of it, and theirs are pointed at you.',
    tip: 'A heavy tank beats any tank head on. Rocket teams and helicopters beat a heavy tank.',
    adds: ['heavy'], plan: ['warden', 'warden', 'rifle', 'rifle', 'heavy', 'heli', 'rifle', 'rifle', 'rocket', 'truck', 'heavy', 'lynx', 'heli'],
    ridges: [{ p: [[44, 26], [56, 25], [70, 27]], r: 6, h: 9 }, { p: [[46, 55], [60, 56], [72, 53]], r: 6, h: 9 }],
    woods: [],
    roads: [[[0, 40], [140, 40]], [[26, 40], [38, 14], [80, 13], [98, 40]], [[26, 40], [38, 66], [80, 67], [98, 40]]],
    ruins: [[118, 28, 16, 9, 0], [118, 53, 14, 10, 0], [60, 3, 20, 5, 0], [62, 78, 20, 4, 0], [30, 24, 7, 6, .3]],
  },
  {
    id: 'm8', name: 'The Ash Line', place: 'Last ridge before home', theme: 'dusk', hq: [14, 40], den: [98, 41], start: 400, income: 14, foe: { start: 620, income: 21.7, base: 1.25, normal: 1.3 },
    brief: 'Everything they have is here, and it is the same as everything you have. Choose better than they do.',
    tip: 'Look at what they make next, then tap what beats it.',
    adds: [], plan: ['rifle', 'rifle', 'rifle', 'warden', 'heli', 'heli', 'rocket', 'rocket', 'rifle', 'heavy', 'truck', 'lynx', 'heli', 'warden', 'warden', 'rifle', 'rifle', 'heavy', 'rocket', 'truck'],
    ridges: [{ p: [[46, 25], [58, 23], [72, 26]], r: 7, h: 13 }, { p: [[46, 57], [60, 59], [74, 56]], r: 7, h: 13 }, { p: [[106, -4], [128, 4]], r: 7, h: 12 }, { p: [[106, 84], [128, 76]], r: 7, h: 12 }],
    woods: [[32, 16, 4], [32, 64, 4]],
    roads: [[[0, 40], [98, 41], [140, 40]], [[26, 40], [40, 12], [80, 12], [98, 41]], [[26, 40], [40, 69], [80, 69], [98, 41]]],
    ruins: [[114, 24, 8, 7, .3], [114, 58, 8, 7, -.3]],
  },
];

/** What both sides can add in a mission: everything introduced up to and including it. Generals and their powers join in mission 4. */
export function unlocked(index) { return { kinds: MISSIONS.slice(0, index + 1).flatMap((m) => m.adds), powers: index >= 3 }; }
