// The five maps, as plain data: where the road goes, where it forks, what lies in the way, and every colour.
//
// All maps share one plan: a ring of six valleys with a rocky range at 30, 90, 150 ... degrees. The road crosses each range by a pass.
// road, streams, forks: [angle in degrees, metres from the middle]. Everything placed "at" is in metres along the road.
// A fork's own metres are written [fork number, metres from where it leaves].
const xy = (x, z) => [(Math.atan2(z, x) * 180 / Math.PI + 390) % 360 - 30, Math.hypot(x, z)];
const turn = (l, by) => l.map(([a, r]) => [a + by, r]);
// The straight before and after every canyon, and the bridge around the jump. Turned to wherever a map wants it.
const LEAPWAY = [[210, 410], [218, 446], [224, 435], [231, 426], [238, 424], [245, 428], [252, 438], [259, 442], [270, 435]];
const GORGE = [[238, 205], [236, 290], [238, 370], [238, 480], [240, 560], [238, 640], [239, 712]];
const bridge = by => ({ from: 217 + by, to: 262 + by, pts: turn([[223, 480], [230, 515], [238, 525], [246, 515], [254, 480]], by), names: ['Jump the gap!', 'Take the bridge'], bridge: true, rough: 1 });

const AUTUMN = {
  id: 'autumn', name: 'Autumn Mountains', icon: '🍁', note: 'Golden woods, streams and a deep canyon.',
  valleys: ['Aspen Meadow', 'Maple Hills', 'The Pinewood', 'Boulder Bend', 'Golden Mile', 'Three Fords'], leapText: 'CANYON JUMP  ·  FULL GAS', leapSay: 'Canyon jump! Full gas!',
  road: [
    [-30, 430], [-21, 455], [-11, 485], [0, 502], [10, 505], [18, 474], [24, 428], [30, 402],
    [36, 397], [43, 440], [48, 508], [55, 558], [63, 550], [68, 490], [69, 422], [74, 364], [82, 352], [90, 380],
    [97, 420], [103, 480], [110, 540], [118, 575], [127, 560], [131, 500], [127, 440], [129, 382], [137, 350], [144, 375], [150, 420],
    [156, 470], [162, 530], [170, 560], [178, 530], [181, 470], [178, 405], [183, 347], [192, 332], [200, 360], [210, 410],
    ...LEAPWAY.slice(1), [277, 470], [283, 538], [291, 580], [300, 570], [305, 510], [301, 445], [303, 385], [311, 355], [320, 378],
  ],
  // streams start under the central mountain and end in a pond
  streams: [
    { w: 3.4, pts: [[50, 250], [54, 310], [52, 370], [57, 430], [55, 490], [58, 550], [60, 600], [59, 640]] },
    { w: 3.2, pts: [[112, 250], [116, 310], [113, 380], [118, 450], [115, 520], [119, 580], [118, 640]] },
    { w: 3.4, pts: [[166, 250], [164, 320], [169, 390], [166, 460], [171, 530], [169, 590], [171, 640]] },
    { w: 3.4, canyon: 15, pts: GORGE },
    { w: 3.8, pts: [[314, 250], [312, 300], [312, 355], [309, 410], [305, 455], [298, 480], [292, 520], [290, 580], [292, 640]] },
  ],
  forks: [
    { from: 126, to: 165, pts: [[135, 582], [143, 598], [150, 600], [157, 588]], names: ['Twisty valley', 'Bumpy high pass'], rough: 2.4 },
    { from: 173, to: 192, pts: [[181, 566], [187, 536], [190, 484], [189.5, 428], [188, 380]], names: ['Rockfall road', 'Hill road'], rough: 1.3 },
    bridge(0),
  ],
  crests: [286], ramps: [[98, 1.15, 14], [351.6, 1.7, 15]],
  trouble: [['oil', 155], ['tree', 415], ['fire', 1155], ['rocks', 2130], ['truck', 3040], ['works', 3736]],
  mist: [[740, 62, 13], [2070, 55, 12]],
  hills: 1, tall: 1, grip: 1, seed: 0,
  land: { g1: [.205, .185, .062], g2: [.36, .265, .085], g3: [.13, .16, .05], l1: [.42, .17, .035], l2: [.55, .34, .06], r1: [.155, .143, .134], r2: [.385, .34, .285], r3: [.36, .235, .145], moss: [.15, .165, .07], d1: [.265, .172, .098], d2: [.40, .285, .172], s1: [.235, .215, .195], s2: [.42, .37, .305], puddle: 1, cap: 0 },
  sky: { top: [.20, .42, .73], low: [.66, .77, .88], haze: [.70, .745, .80], glow: [1, .86, .66], c1: [.60, .64, .73], c2: [1, .95, .86], cover: 0, ground: '#4a3a20' },
  light: { sun: '#ffd6a0', power: 4.1, up: '#a9c4ea', down: '#6e5a38', fill: 1.35 }, fog: 1, mistCol: [.86, .87, .88],
  peaks: ['#6f6a62', '#8b8f97', '#f3efe8'],
  // species: 0 and 1 broad trees, 2 the mountain tree, 3 bush. look: for each valley, how many trees and which.
  trees: ['aspen', 'maple', 'pine', 'bush'], look: [[.2, [.75, .1, .15]], [.42, [.15, .7, .15]], [.68, [.08, .07, .85]], [.3, [.3, .2, .5]], [.16, [.6, .35, .05]], [.4, [.45, .3, .25]]],
  tints: [['#f0b41c', '#e8a013', '#f5cd3a', '#d9b431', '#b9b03a'], ['#b05c2c', '#984b29', '#c98234', '#7d3f28', '#cf9a3e'], ['#2e4a2c', '#38552f', '#27402b', '#41592d'], ['#8c7a2c', '#a5561e', '#6c742f', '#b8892a']],
  log: '#c05a24', stone: '#8d8378', stoneTop: [.19, .2, .07], blades: [[.17, .175, .055], [.42, .30, .095]], grass: 1,
  dust: [.78, .63, .46], dust2: [.62, .55, .37], bit: [.33, .23, .14], fall: { kind: 'leaf', rate: 7, c: [[.86, .5, .14], [.9, .72, .22]] },
  chip: 'linear-gradient(135deg,#6f8fb5,#e0a02c 55%,#a5481e)',
};

const CITY = {
  ...AUTUMN, id: 'city', name: 'Sunset City', icon: '🌆', note: 'Streets, towers, a river to jump and cobbled hills.',
  valleys: ['Palm Avenue', 'Market Street', 'The Docks', 'West Side', 'Old Town', 'Uptown'], leapText: 'BRIDGE OUT  ·  FULL GAS', leapSay: 'Bridge out! Full gas!',
  road: [
    xy(470, -195), xy(470, -80), xy(470, 40), xy(470, 150), xy(452, 215), xy(400, 250), xy(325, 262), xy(255, 264), xy(204, 288), xy(188, 340), xy(186, 425), xy(168, 480), xy(118, 502), xy(68, 482), xy(36, 440),
    ...turn(LEAPWAY, -120), xy(-428, 150), xy(-442, 60), xy(-442, -40), xy(-442, -140), xy(-428, -212), xy(-385, -252), xy(-300, -262), xy(-215, -264), xy(-164, -288), xy(-148, -340), xy(-146, -410), xy(-126, -466), xy(-76, -486), xy(0, -488), xy(90, -486), xy(146, -466), xy(168, -410), xy(172, -340), xy(195, -286), xy(250, -262), xy(330, -262), xy(405, -258), xy(452, -240),
  ],
  streams: [{ w: 4.2, canyon: 13, pts: turn(GORGE, -120) }],
  forks: [
    { from: xy(470, 105)[0], to: xy(186, 440)[0], pts: [xy(472, 190), xy(470, 272), xy(446, 330), xy(390, 352), xy(320, 352), xy(262, 366), xy(216, 398)], names: ['Main street', 'Back alley'], rough: 1.8 },
    bridge(-120),
    { from: xy(-149, -330)[0], to: xy(173, -330)[0], pts: [xy(-134, -374), xy(-92, -396), xy(-40, -392), xy(12, -400), xy(70, -394), xy(130, -384)], names: ['River drive', 'Cobble hill'], rough: 2.2 },
  ],
  crests: [], ramps: [[186, 1.3, 14]],
  trouble: [['works', 330], ['oil', 740], ['truck', 1475], ['rocks', 1960], ['oil', 2400, -1], ['tree', 2865], ['works', 3130, -1]], mist: [[1725, 56, 14], [2580, 50, 12]],
  say: { tree: 'Palm down! Go {way}!', rocks: 'Falling bricks!' }, board: { rocks: 'DANGER!' },
  // a town: [how many of the places get a house, lowest, highest, kind] for each valley. Kinds: 0 hotels, 1 shops, 2 warehouses, 3 towers, 4 cabins
  houses: { rows: 2, every: 19, back: 5.4, next: 25, tight: 7, wide: [7, 4], deep: [7, 4], valleys: [[.8, 8, 22, 0], [.9, 11, 34, 1], [.85, 8, 13, 2], [.9, 18, 74, 3], [.95, 8, 16, 1], [.95, 26, 112, 3]] },
  walls: ['#d9b39a', '#c9877a', '#e2cfae', '#a9b7b0', '#b77f8c', '#d8a765', '#8fa0b4'], roof: '#5c5552', hills: .3, tall: .62, seed: 100, town: true,
  land: { g1: [.205, .195, .185], g2: [.29, .275, .26], g3: [.12, .16, .07], l1: [.30, .21, .14], l2: [.38, .28, .19], r1: [.16, .14, .14], r2: [.36, .31, .28], r3: [.33, .25, .20], moss: [.13, .17, .07], d1: [.075, .073, .078], d2: [.125, .12, .122], s1: [.10, .10, .10], s2: [.18, .175, .17], puddle: 1, cap: 0, street: 1 },
  sky: { top: [.24, .25, .52], low: [.86, .56, .52], haze: [.80, .60, .60], glow: [1, .70, .42], c1: [.52, .38, .52], c2: [1, .70, .50], cover: .02, ground: '#4a3434' },
  light: { sun: '#ffb478', power: 3.9, up: '#b7a2d6', down: '#6d5148', fill: 1.5 }, fog: .9, mistCol: [.86, .72, .70], peaks: ['#5d5360', '#77697c', '#8a7488'],
  trees: ['palm', 'maple', 'pine', 'bush'], look: [[.12, [.9, .1, 0]], [.1, [.4, .6, 0]], [.1, [.7, .3, 0]], [.14, [.6, .4, 0]], [.1, [.2, .8, 0]], [.16, [.6, .4, 0]]],
  tints: [['#5f8a35', '#6f9a3c', '#527a30'], ['#4f7a30', '#5f8a35', '#7a9440', '#456b2c'], ['#2e4a2c', '#38552f', '#27402b'], ['#5b7a34', '#6c8a3c', '#4a6a2c']],
  log: '#5f7a30', stone: '#8c8580', stoneTop: [.22, .22, .2], blades: [[.12, .17, .05], [.26, .30, .10]], grass: .35,
  dust: [.62, .58, .55], dust2: [.60, .56, .50], bit: [.2, .2, .2], fall: null,
  chip: 'linear-gradient(160deg,#4a4785,#e8836b 60%,#ffb35c)',
};

const WINTER = {
  ...AUTUMN, id: 'winter', name: 'Frostbite Peaks', icon: '❄️', note: 'Snow, ice, a crevasse and a slippery road.',
  valleys: ['Snowball Fields', 'Icefall', 'The White Wood', 'Frozen Lakes', 'Avalanche Alley', 'Cabin Creek'], leapText: 'CREVASSE  ·  FULL GAS', leapSay: 'Ice crevasse! Full gas!',
  road: [
    [-30, 385], [-22, 362], [-12, 385], [-2, 440], [8, 480], [17, 480], [24, 440], ...turn(LEAPWAY, -180),
    [97, 470], [104, 530], [113, 565], [122, 550], [128, 490], [131, 430], [138, 385], [150, 380], [160, 400], [167, 450], [172, 510], [180, 550], [190, 545], [198, 500], [204, 440], [210, 400],
    [218, 375], [227, 370], [235, 400], [241, 460], [248, 520], [258, 545], [270, 540], [279, 520], [285, 460], [289, 400], [296, 360], [305, 350], [314, 380], [320, 420], [325, 412],
  ],
  streams: [
    { w: 3.4, canyon: 15, pts: turn(GORGE, -180) },
    { w: 3.2, pts: [[109, 250], [111, 330], [108, 420], [110, 500], [108, 580], [109, 640]] },
    { w: 3.4, pts: [[226, 250], [228, 310], [225, 370], [227, 450], [225, 530], [226, 640]] },
    { w: 3.2, pts: [[345, 250], [347, 320], [344, 400], [346, 480], [344, 560], [345, 640]] },
  ],
  forks: [
    bridge(-180),
    { from: 120, to: 183, pts: [[130, 580], [140, 592], [150, 592], [160, 588], [171, 574]], names: ['Valley road', 'Bumpy high pass'], rough: 2.3 },
    { from: 230, to: 294, pts: [[238, 386], [246, 362], [255, 336], [264, 328], [273, 330], [283, 342]], names: ['Lake road', 'Icy short cut'], rough: 2.0 },
  ],
  fogSay: 'Snow cloud ahead!', crests: [], ramps: [[203, 1.3, 14], [313, 1.4, 14]], seed: 200,
  trouble: [['ice', 120], ['rocks', 790], ['tree', 1440], ['truck', 2440], ['ice', [2, 210]], ['works', 2620], ['ice', 3255, -1]], mist: [[1180, 60, 13], [2290, 62, 13]],
  say: { rocks: 'Avalanche!' }, board: { rocks: 'AVALANCHE' },
  houses: { rows: 1, every: 34, back: 9, next: 0, tight: 0, wide: [3.4, 1.2], deep: [3, 1], valleys: [[.22, 3.4, 4.2, 4], [.1, 3.4, 4.2, 4], [.14, 3.4, 4.2, 4], [.12, 3.4, 4.2, 4], [.1, 3.4, 4.2, 4], [.55, 3.4, 4.6, 4]] }, walls: ['#6b4a32', '#7d5638', '#5d4030', '#8a3f2c'], roof: '#e9eef6', grip: .9, tall: 1.08,
  land: { g1: [.66, .72, .82], g2: [.86, .89, .94], g3: [.58, .66, .78], l1: [.7, .75, .82], l2: [.8, .84, .9], r1: [.16, .17, .20], r2: [.36, .37, .41], r3: [.30, .30, .33], moss: [.80, .84, .91], d1: [.44, .48, .55], d2: [.66, .70, .77], s1: [.55, .60, .68], s2: [.80, .85, .92], puddle: 0, cap: 1 },
  sky: { top: [.30, .50, .78], low: [.78, .85, .93], haze: [.80, .85, .91], glow: [1, .90, .80], c1: [.70, .75, .84], c2: [1, .97, .93], cover: -.05, ground: '#8f9ab0' },
  light: { sun: '#ffe0c0', power: 3.1, up: '#b4cdf0', down: '#8a93a8', fill: 1.35 }, fog: 1.35, mistCol: [.90, .92, .95], peaks: ['#8d95a3', '#a5afbf', '#ffffff'],
  trees: ['pine', 'pine', 'pine', 'bush'], look: [[.16, [.2, .1, .7]], [.24, [.2, .1, .7]], [.62, [.1, .1, .8]], [.18, [.2, .1, .7]], [.3, [.2, .1, .7]], [.36, [.2, .1, .7]]],
  tints: [['#5d7a68', '#4f6b5a'], ['#6c8878', '#56705f'], ['#3f5f4c', '#4a6b58', '#365243'], ['#8a8f86', '#7d8a80']], snow: .85,
  log: '#56705f', stone: '#7f858f', stoneTop: [.82, .86, .92], blades: [[.55, .58, .58], [.78, .78, .72]], grass: .22,
  dust: [.93, .95, .98], dust2: [.95, .97, 1], bit: [.85, .9, .96], fall: { kind: 'snow', rate: 95, c: [[1, 1, 1], [.92, .95, 1]] },
  chip: 'linear-gradient(160deg,#6f9ccf,#eaf2fb 60%,#9db4cc)',
};

const DESERT = {
  ...AUTUMN, id: 'desert', name: 'Red Rock Desert', icon: '🌵', note: 'Fast dunes, giant cactuses and dust storms.',
  valleys: ['Oasis Flats', 'Cactus Valley', 'Coyote Curves', 'The Mesas', 'Rattlesnake Gulch', 'Red Canyon'], leapText: 'RED CANYON  ·  FULL GAS', leapSay: 'Red Canyon jump! Full gas!',
  road: [
    ...turn(LEAPWAY, 60).slice(-1).map(([a, r]) => [a - 360, r]), [-22, 455], [-12, 500], [-3, 545], [7, 555], [16, 530], [23, 480], [30, 440], [37, 390], [45, 350], [55, 340], [64, 365], [71, 420], [77, 480], [84, 520], [90, 535],
    [98, 540], [106, 520], [112, 465], [117, 400], [124, 355], [134, 340], [143, 360], [150, 395], [158, 450], [166, 500], [176, 520], [185, 490], [191, 430], [197, 385], [204, 362], [210, 366],
    [219, 400], [225, 455], [231, 515], [240, 555], [250, 550], [257, 500], [262, 445], ...turn(LEAPWAY, 60).slice(0, -1),
  ],
  streams: [{ w: 3.4, pts: [[352, 250], [354, 330], [351, 420], [353, 500], [352, 580], [352, 640]] }, { w: 3.2, canyon: 17, pts: turn(GORGE, 60) }],
  forks: [
    { from: 13, to: 80, pts: [[23, 556], [34, 530], [45, 505], [56, 500], [68, 520]], names: ['Cactus road', 'Bumpy dunes'], rough: 1.8 },
    { from: 183, to: 233, pts: [[192, 524], [201, 534], [210, 530], [221, 538]], names: ['Mesa bends', 'Rocky pass'], rough: 1.8 },
    bridge(60),
  ],
  fogSay: 'Dust storm ahead!', crests: [103], ramps: [[155.5, 1.4, 14], [-14, 1.6, 15]], seed: 300,
  trouble: [['tree', 380], ['rocks', 860], ['works', 1100], ['oil', 1290], ['truck', 2020, -1], ['fire', 2370]], mist: [[1580, 66, 16], [2230, 58, 15]],
  say: { tree: 'Giant cactus down! Go {way}!', fire: 'Brush fire! Weave through!' }, board: { tree: 'CACTUS {arrow}' },
  houses: { rows: 1, every: 30, back: 8, next: 0, tight: 2, wide: [4, 2.5], deep: [3.6, 2], valleys: [[.35, 3.6, 5.5, 0], [.08, 3.6, 5, 0], [.06, 3.6, 5, 0], [.05, 3.6, 5, 0], [.4, 3.8, 7, 0], [.1, 3.6, 5, 0]] }, walls: ['#c08a5c', '#b57a50', '#d0a070', '#a86a48', '#8a6244'], roof: '#8f5c3c', hills: .8, tall: 1.05, terrace: 1,
  land: { g1: [.46, .27, .135], g2: [.62, .41, .225], g3: [.40, .24, .125], l1: [.5, .3, .15], l2: [.6, .4, .2], r1: [.27, .115, .065], r2: [.56, .285, .155], r3: [.60, .37, .22], moss: [.50, .29, .15], d1: [.43, .255, .14], d2: [.60, .40, .235], s1: [.36, .21, .13], s2: [.62, .42, .27], puddle: 0, cap: 0 },
  sky: { top: [.16, .42, .78], low: [.74, .82, .86], haze: [.84, .75, .64], glow: [1, .86, .62], c1: [.72, .68, .66], c2: [1, .96, .88], cover: -.09, ground: '#7a4a28' },
  light: { sun: '#ffdcae', power: 4.5, up: '#b0cbea', down: '#94603a', fill: 1.35 }, fog: .8, mistCol: [.84, .66, .46], peaks: ['#8f5a3e', '#a67d66', '#b88a70'],
  trees: ['cactus', 'cactus', 'dead', 'bush'], look: [[.1, [.5, .3, .2]], [.24, [.55, .4, .05]], [.12, [.5, .3, .2]], [.08, [.5, .3, .2]], [.08, [.4, .3, .3]], [.12, [.5, .4, .1]]],
  tints: [['#5f7f42'], ['#5a7a40'], ['#8a6a4a', '#7a5a3e'], ['#8f8a4c', '#a08c50', '#7c7a42', '#b08e4a']],
  log: '#9a7a58', stone: '#a85f3e', stoneTop: [.58, .33, .19], blades: [[.34, .28, .12], [.62, .50, .24]], grass: .16,
  dust: [.86, .62, .40], dust2: [.88, .66, .44], bit: [.5, .28, .16], fall: null,
  chip: 'linear-gradient(170deg,#5a9bd8,#f0b27a 50%,#b4512a)',
};

const VOLCANO = {
  ...AUTUMN, id: 'volcano', name: 'Volcano Island', icon: '🌋', note: 'Jungle, black sand and a river of lava to jump.',
  valleys: ['Jungle Gate', 'Fern Gully', 'Lava Pools', 'Fire River', 'Black Sands', 'Ash Slopes'], leapText: 'LAVA RIVER  ·  FULL GAS', leapSay: 'Lava river! Full gas!',
  road: [
    [-30, 500], [-20, 530], [-10, 540], [0, 520], [10, 470], [17, 410], [24, 372], [30, 365], [38, 385], [46, 432], [52, 490], [60, 540], [70, 555], [80, 530], [90, 480], [98, 420], [106, 378], [115, 364], [124, 382], [132, 428], [140, 438],
    ...turn(LEAPWAY, -60), [218, 470], [225, 530], [234, 570], [244, 560], [251, 510], [255, 450], [262, 402], [270, 382], [280, 390], [288, 432], [293, 490], [300, 540], [310, 555], [320, 530],
  ],
  streams: [
    { w: 3.4, pts: [[70, 250], [72, 330], [69, 420], [71, 500], [69, 570], [70, 640]] },
    { w: 4.6, canyon: 15, lava: true, pts: turn(GORGE, -60) },
    { w: 2.6, lava: true, pond: 17, pts: [[115, 205], [114, 240], [116, 275], [115, 300]] },
    { w: 2.6, lava: true, pond: 20, pts: [[268, 205], [266, 250], [269, 290], [267, 320]] },
    { w: 3, lava: true, pond: 24, pts: [[345, 205], [347, 280], [344, 350], [346, 425]] },
  ],
  forks: [
    { from: 10, to: 58, pts: [[17, 498], [24, 505], [32, 500], [41, 502], [50, 514]], names: ['Jungle road', 'Bumpy cliff pass'], rough: 1.6 },
    bridge(-60),
    { from: 242, to: 297, pts: [[252, 568], [261, 566], [270, 562], [280, 558], [289, 548]], names: ['Crater road', 'Black sand pass'], rough: 1.5 },
  ],
  fogSay: 'Thick smoke ahead!', crests: [], ramps: [[80, 1.4, 14], [322, 1.5, 14]], seed: 400,
  trouble: [['tree', 350], ['rocks', 1000], ['fire', 1210], ['truck', 1940], ['rocks', [2, 300], -1], ['works', 2480], ['oil', 3200, -1]], mist: [[880, 58, 14], [2070, 62, 15]],
  say: { tree: 'Palm down! Go {way}!', rocks: 'Lava bombs!', fire: 'Jungle fire! Weave through!' }, board: { rocks: 'LAVA BOMBS' },
  houses: { rows: 1, every: 36, back: 9, next: 0, tight: 0, wide: [3, 1], deep: [2.8, .8], valleys: [[.35, 3, 3.6, 4], [.14, 3, 3.6, 4], [0, 3, 3.6, 4], [0, 3, 3.6, 4], [.25, 3, 3.6, 4], [.05, 3, 3.6, 4]] }, walls: ['#a07a4c', '#8d6a42', '#b08a58'], roof: '#a8894e', tall: 1.15,
  land: { g1: [.085, .12, .045], g2: [.15, .19, .06], g3: [.055, .085, .035], l1: [.12, .10, .06], l2: [.17, .15, .07], r1: [.055, .048, .047], r2: [.19, .165, .155], r3: [.24, .13, .08], moss: [.09, .14, .045], d1: [.095, .078, .070], d2: [.175, .145, .125], s1: [.07, .06, .055], s2: [.23, .20, .185], puddle: .6, cap: 0 },
  sky: { top: [.19, .20, .30], low: [.66, .46, .40], haze: [.56, .46, .44], glow: [1, .60, .32], c1: [.30, .25, .27], c2: [.86, .56, .40], cover: .09, ground: '#2a1c18' },
  light: { sun: '#ffb880', power: 3.6, up: '#9aa0bc', down: '#5c3a2c', fill: 1.55 }, fog: 1.15, mistCol: [.46, .42, .41], peaks: ['#3b3230', '#54484a', '#6a5a58'],
  trees: ['palm', 'maple', 'dead', 'bush'], look: [[.44, [.6, .4, 0]], [.52, [.5, .5, 0]], [.2, [.45, .2, .35]], [.14, [.4, .1, .5]], [.2, [.85, .1, .05]], [.14, [.2, .1, .7]]],
  tints: [['#4f8a2c', '#5f9a34', '#427a28'], ['#2f6a28', '#3d7a2c', '#4a8a30', '#28582a'], ['#4a3c34', '#3a2e28'], ['#3f7a2c', '#5a9036', '#2f6428']],
  log: '#3d7a2c', stone: '#4c4644', stoneTop: [.10, .13, .055], blades: [[.07, .13, .035], [.20, .32, .09]], grass: .9,
  dust: [.40, .34, .32], dust2: [.36, .31, .28], bit: [.12, .1, .1], fall: { kind: 'ash', rate: 26, c: [[.42, .4, .4], [.3, .28, .28], [1.4, .6, .15]] },
  chip: 'linear-gradient(160deg,#3a2c38,#8a3a1e 55%,#ff8a2a)',
};

export const MAPS = [AUTUMN, CITY, WINTER, DESERT, VOLCANO];
// The map is chosen once, when the page loads: ?m=winter, or the one you had last time. Another map means loading again,
// which also gives a phone all its memory back.
const saved = () => { const q = new URLSearchParams(location.search), as = (q.get('as') || '').replace(/\W/g, ''); let v = q.get('m'); if (!v) try { v = localStorage.getItem('bb-map' + as); } catch {} return v; };
export const MAP = MAPS.find(m => m.id === saved()) || AUTUMN;
