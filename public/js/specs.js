// The four cars, what they are made of, and the three levels of driving help.
// Lengths in metres, mass in kg. "pw" is power per kg, "top" is the top speed in m/s.
// hub: wheel positions [half track, height at full droop, front z, rear z]. box: the body [half width, bottom, top, half length].
export const CARS = [
  { id: 'hopper', name: 'Hopper', kind: 'Dune buggy', note: 'Light and quick. Slides the most.',
    m: 800, pw: 178, top: 38, road: 1.0, wild: .74, drag: 1, freq: 1.45, damp: .3, travel: .42, turn: .6, hub: [.86, -.36, 1.28, -1.2], rF: .37, rR: .43, wF: .24, wR: .36, box: [.72, -.24, .95, 1.75], tough: .85, bars: [5, 4, 3, 1] },
  { id: 'goat', name: 'Goat', kind: 'Rock crawler', note: 'Climbs and grips anywhere. Not the fastest.',
    m: 1300, pw: 142, top: 34.5, road: 1.04, wild: .95, drag: .45, freq: 1.25, damp: .33, travel: .55, turn: .62, hub: [.92, -.5, 1.32, -1.3], rF: .52, rR: .52, wF: .36, wR: .36, box: [.8, -.26, 1.25, 1.85], tough: 1.15, bars: [3, 3, 5, 3] },
  { id: 'dustdevil', name: 'Dust Devil', kind: 'Desert race truck', note: 'The fastest on the road. Wide in the corners.',
    m: 1700, pw: 170, top: 40.5, road: .97, wild: .8, drag: .75, freq: 1.2, damp: .32, travel: .62, turn: .52, hub: [1.02, -.5, 1.62, -1.55], rF: .47, rR: .47, wF: .34, wR: .34, box: [.95, -.28, 1.1, 2.4], tough: 1.2, bars: [4, 5, 3, 3] },
  { id: 'bigoaf', name: 'Big Oaf', kind: 'Monster truck', note: 'Heavy and bouncy. Hard to stop, hard to wreck.',
    m: 2700, pw: 152, top: 35.5, road: 1.0, wild: .9, drag: .4, freq: 1.1, damp: .27, travel: .7, turn: .56, hub: [1.18, -.98, 1.5, -1.5], rF: .8, rR: .8, wF: .62, wR: .62, box: [.98, -.2, 1.35, 2.3], tough: 1.9, bars: [3, 3, 4, 5] },
];
export const BARS = ['Pickup', 'Top speed', 'Off road', 'Strength'];
export const PAINTS = ['#a81d12', '#c9560c', '#d39a10', '#3f6b2c', '#176a8c', '#1d3580', '#54297a', '#e0508f', '#c9c5b8'];
export const HELP = [
  { id: 0, name: 'No help', icon: '', note: 'All yours. A wrecked car is replaced after 5 seconds.', harm: 1, swap: 5 },
  { id: 1, name: 'Some help', icon: '🛟', note: 'Slows down for sharp corners. New car after 4 seconds.', harm: .7, swap: 4 },
  { id: 2, name: 'Little driver', icon: '🧸', note: 'Drives by itself a bit, stays near the road, is a little faster, and a new car comes in 2 seconds.', harm: .4, swap: 2 },
];
// Things that can come off a car, with where they sit [x, y, z] as parts of the body box, and how much they can take.
export const PANELS = [
  ['bumperF', 0, .15, 1.05, .5], ['bumperR', 0, .15, -1.05, .5], ['hood', 0, .55, .62, .8], ['tail', 0, .6, -.75, .9],
  ['doorL', 1, .45, -.02, .8], ['doorR', -1, .45, -.02, .8], ['fenderFL', 1, .45, .68, .65], ['fenderFR', -1, .45, .68, .65],
  ['fenderRL', 1, .5, -.68, .7], ['fenderRR', -1, .5, -.68, .7], ['roof', 0, 1.05, -.05, 1.1],
  ['wheel0', 1.2, 0, .72, 1.25], ['wheel1', -1.2, 0, .72, 1.25], ['wheel2', 1.2, 0, -.72, 1.35], ['wheel3', -1.2, 0, -.72, 1.35],
];
