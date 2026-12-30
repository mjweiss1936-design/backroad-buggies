// The land: heights, the dirt road and its forks, streams, trees, houses and rocks. No drawing in here.
//
// The world is a ring of six valleys around a central mountain. Rocky ranges run from
// the middle to the outer wall, and a pass is the only way through each one.
// So everybody can roam inside a valley, but must come back to a road six times.
// A canyon cuts one valley in two. Jump it, or take the bridge around.
// Which map it is, and where everything goes, is in maps.js.
//
// The main road is metres 0 to L. Side roads (forks) come after it: metre base + j is j metres into a side road.
// Everything that depends on the road (heights, bends, lanes) has one number for each of those metres.
import { clamp, lerp, smooth, noise, fbm, rng, TAU, wrapAngle } from './util.js';
import { MAP } from './maps.js';

export const SIZE = 1536, CELL = 2, N = SIZE / CELL + 1, HALF = SIZE / 2;
export const ROAD_W = 5.6;               // half the width of the road
export const RANGES = [30, 90, 150, 210, 270, 330];
const DEG = Math.PI / 180, START = 4;    // the start line's angle
export const VALLEYS = MAP.valleys;
const POND_R = 25;
const LEAP = { half: 10, rise: 2.7, run: 26, drop: 1.6 }; // the canyon: half its width, the ramp, and how much lower the far side is
export const DECK_W = 4.5;               // half the width of a ramp or a bridge

// What can be in the way. Every first number is metres along the road from where the trouble is, every second one metres to the right.
// lane: the way around it, used by the helpers and for clearing trees. pad: levelled ground.
const KINDS = {
  oil: { lane: [[-60, 0], [-17, 3.9], [21, 3.9], [60, 0]], pools: [[-9, -2.6, 3.7], [1, -1.3, 3.4], [12, -3, 3.4], [-19, -4, 1.5], [22, -.6, 1.6]], drums: [[-15, -7.4], [-4, -7.9], [-2.5, -7]], say: 'Oil! Keep {way}!', board: 'OIL {arrow}' },
  ice: { lane: [[-60, 0], [-17, 3.9], [21, 3.9], [60, 0]], pools: [[-9, -2.6, 3.7], [1, -1.3, 3.4], [12, -3, 3.4], [-19, -4, 1.5], [22, -.6, 1.6]], drums: [], say: 'Ice! Keep {way}!', board: 'ICE {arrow}' },
  tree: { lane: [[-70, 0], [-13, 10.8], [13, 10.8], [70, 0]], pad: [-19, 19, -9, 13], say: 'Tree down! Go {way}!', board: 'TREE {arrow}' },
  fire: { lane: [[-99, 0], [-59, 3], [-51, 3], [-4, -3], [4, -3], [51, 3], [59, 3], [91, 0]], logs: [[-55, -1], [0, 1], [55, -1]], say: 'Forest fire! Weave through!', board: 'FIRE!' },
  rocks: { lane: [[-76, 0], [-40, 3.6], [-32, 3.6], [-2, 0], [4, 0], [33, -3.6], [41, -3.6], [79, 0]], stones: [[-36, -.4, 1.7], [-33, -3.4, 1.3], [-39, -5.6, 1.1], [0, 4.3, 1.6], [2, -4.4, 1.7], [-2, 6.5, 1.3], [37, .5, 1.75], [39, 3.6, 1.35], [34, 6, 1.1]], say: 'Rockfall!', board: 'ROCKS!' },
  truck: { lane: [[-65, 0], [-14, -4], [14, -4], [60, 0]], pad: [-12, 14, -6, 17], say: 'Truck on fire! Keep {other}!', board: '{barrow} WRECK' },
  // around it on the left, or straight through: machines to dodge, and cones that cost speed
  works: { lane: [[-86, 0], [-30, -10.8], [26, -10.8], [83, 0]], pad: [-62, 60, -14.5, 7], digger: [-12, 2.7], roller: [11, -2.7], heaps: [[14, -5.6, 1.5], [-9, 6.3, 1.7]], cones: [...[-5, -3, -1, 1, 3, 5].map(d => [-23, d]), ...[-4, -2, 0, 2, 4].map(d => [0, d]), ...[-5, -3, -1, 1, 3, 5].map(d => [23, d]), [-17, .2], [-12, -.2], [-7, .2], [7, .1], [12, .3], [17, .1]], say: 'Road work! Around or through?', board: 'ROAD WORK' },
};

const polar = ([a, r]) => [Math.cos(a * DEG) * r, Math.sin(a * DEG) * r];

function spline(pts, closed, step) {
  const n = pts.length, at = i => closed ? pts[(i + n) % n] : pts[clamp(i, 0, n - 1)], fine = [];
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const [a, b, c, d] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    for (let k = 0; k < 40; k++) {
      const t = k / 40, t2 = t * t, t3 = t2 * t;
      fine.push([0, 1].map(j => .5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t2 + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t3)));
    }
  }
  fine.push(closed ? fine[0] : pts[n - 1]);
  let len = 0; const cum = [0];
  for (let i = 1; i < fine.length; i++) cum.push(len += Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  const count = Math.round(len / step), out = []; let j = 0;
  for (let i = 0; i < count + (closed ? 0 : 1); i++) {
    const s = i * len / count; while (j < cum.length - 2 && cum[j + 1] < s) j++;
    const t = (s - cum[j]) / (cum[j + 1] - cum[j] || 1);
    out.push([lerp(fine[j][0], fine[j + 1][0], t), lerp(fine[j][1], fine[j + 1][1], t)]);
  }
  return out;
}
function blur(a, sigma, closed) {
  const n = a.length, R = Math.ceil(sigma * 2.5), k = []; let sum = 0;
  for (let i = -R; i <= R; i++) { const g = Math.exp(-i * i / (2 * sigma * sigma)); k.push(g); sum += g; }
  return Float32Array.from(a, (_, i) => { let v = 0; for (let j = -R; j <= R; j++) v += k[j + R] * a[closed ? (i + j + n * 4) % n : clamp(i + j, 0, n - 1)]; return v / sum; });
}

// How bumpy the road is, in metres. roll: long swells, dip: shorter ones, both in the land itself. fine: rattle only the wheels feel.
export const ROUGH = { roll: .16, dip: .1, fine: .025 };

// the valley floors, before mountains, streams and the road
const Z = MAP.seed; // every map has its own hills
const floor = (x, z) => 30 + (450 - Math.hypot(x, z)) * .03 + MAP.hills * (17 * fbm(x / 250, z / 250, 2, Z + 3) + 9 * fbm(x / 95, z / 95, 2, Z + 9));
// 0 on the valley floor, 1 on a mountain
function mountain(x, z) {
  const r = Math.hypot(x, z), a = Math.atan2(z, x), warp = 11 * noise(x / 60, z / 60, Z + 21) + 4 * noise(x / 22, z / 22, Z + 22);
  let t = Math.max(1 - smooth(168, 232, r + warp), smooth(676, 736, r + warp));
  for (const g of RANGES) { const d = wrapAngle(a - g * DEG); if (Math.abs(d) < 1) t = Math.max(t, 1 - smooth(10, 44, Math.abs(r * Math.sin(d)) + warp)); }
  return t;
}

export class World {
  constructor() {
    const pts = spline(MAP.road.map(polar), true, 1);
    let s0 = 0, best = 9; pts.forEach(([x, z], i) => { const d = Math.abs(wrapAngle(Math.atan2(z, x) - START * DEG)); if (d < best) { best = d; s0 = i; } });
    const P = this.P = pts.map((_, i) => pts[(i + s0) % pts.length]), L = this.L = P.length;
    this.T = P.map((_, i) => { const a = P[(i - 2 + L) % L], b = P[(i + 2) % L], x = b[0] - a[0], z = b[1] - a[1], n = Math.hypot(x, z); return [x / n, z / n]; });
    // how sharply the road turns, 1/metres; positive is a turn to the right
    this.curve = blur(this.T.map((t, i) => { const u = this.T[(i + 4) % L]; return Math.atan2(t[0] * u[1] - t[1] * u[0], t[0] * u[0] + t[1] * u[1]) / 4; }), 5, true);
    // gates: the start line, then the six passes. Each is crossed by angle, anywhere along it.
    this.gates = [START, ...RANGES].map(deg => ({ deg, a: deg * DEG, s: this.sAt(deg) }));
    this.gates[0].s = 0;
    this.addForks(); this.mist = MAP.mist.map(([s, r, h]) => ({ s, r, h })); this.makeStreams(); this.placeTrouble(); this.makeRoadHeights(); this.makeLanes(); this.makeLand(); this.makeDecks(); this.makeNormals(); this.makeTrouble(); this.plant(); this.bake();
  }
  sAt(deg) { let b = 9, s = 0; for (let i = 0; i < this.L; i++) { const [x, z] = this.P[i], d = Math.abs(wrapAngle(Math.atan2(z, x) - deg * DEG)); if (d < b) { b = d; s = i; } } return s; }

  // Side roads leave the main road at metre a and come back at metre b.
  addForks() {
    const { P, T, L } = this, bends = []; this.forks = MAP.forks.map((o, id) => {
      const a = this.sAt(o.from), b = this.sAt(o.to), all = spline([P[(a - 30 + L) % L], P[a], ...o.pts.map(polar), P[b], P[(b + 30) % L]], false, 1), near = q => { let d = 1e9, k = 0; all.forEach(([x, z], i) => { const e = Math.hypot(x - q[0], z - q[1]); if (e < d) { d = e; k = i; } }); return k; }, i0 = near(P[a]), i1 = near(P[b]), base = P.length;
      const t = all.map((_, i) => { const u = all[Math.max(0, i - 2)], v = all[Math.min(all.length - 1, i + 2)], x = v[0] - u[0], z = v[1] - u[1], n = Math.hypot(x, z); return [x / n, z / n]; }), k = blur(t.map((q, i) => { const u = t[Math.min(all.length - 1, i + 4)]; return Math.atan2(q[0] * u[1] - q[1] * u[0], q[0] * u[0] + q[1] * u[1]) / 4; }), 5, false);
      for (let i = i0; i < i1; i++) { P.push(all[i]); T.push(t[i]); bends.push(k[i]); } const n = i1 - i0, q = P[base + 45], r = P[a], [tx, tz] = T[a]; return { id, a, b, base, n, names: o.names, rough: o.rough, bridge: o.bridge, side: Math.sign((q[1] - r[1]) * tx - (q[0] - r[0]) * tz) };
    });
    const E = this.E = P.length; this.curve = Float32Array.from([...this.curve, ...bends]);
    // how far around the mountain each metre is, so side roads count fairly in the standings
    this.prog = Float32Array.from({ length: E }, (_, i) => { if (i < L) return i; const f = this.forkOf(i); return f.a + (f.b - f.a) * (i - f.base) / f.n; });
  }
  forkOf(i) { return i < this.L ? null : this.forks.find(f => i >= f.base && i < f.base + f.n); }
  // the metre d further on. pick: for each fork, 1 for the side road.
  ahead(i, d, pick) {
    i = Math.round(i); d = Math.round(d); const L = this.L; if (i < L) i = ((i % L) + L) % L;
    for (let n = 0; n < 9; n++) { if (i >= L) { const f = this.forkOf(i), left = f.base + f.n - i; if (d < left) return i + d; d -= left; i = f.b; } else { const f = pick && this.forks.find(f => pick[f.id] && f.a >= i && f.a <= i + d); if (!f) return (i + d) % L; d -= f.a - i; i = f.base; } } return i;
  }
  // Where a fork starts, both roads are one. This says which of the two a car is on, by where it wants to go.
  follow(i, pick) { if (i < this.L) { const f = this.forks.find(f => pick[f.id] && i >= f.a && i < f.a + 38); return f ? f.base + i - f.a : i; } const f = this.forkOf(i); return !pick[f.id] && i - f.base < 38 ? f.a + i - f.base : i; }
  // the next (1) or an earlier (-1) metre of the same road
  step(i, d) { if (i < this.L) return (i + d + this.L) % this.L; const f = this.forkOf(i); return clamp(i + d, f.base, f.base + f.n - 1); }

  makeStreams() {
    this.streams = MAP.streams.map(({ w, pts, canyon, lava, pond }) => {
      const p = spline(pts.map(polar), false, 2), lv = blur(p.map(([x, z]) => floor(x, z)), 22, false);
      if (canyon) lv.forEach((_, i) => lv[i] -= canyon);
      let v = lv[0] - 1.4; const level = Float32Array.from(p, (_, i) => v = Math.min(v - .012, lv[i] - 1.4));
      return { w, p, canyon, lava, pond, level: blur(level, 6, false) };
    });
    this.ponds = this.streams.filter(s => !s.canyon).map(s => { const e = s.p.length - 1; return { x: s.p[e][0], z: s.p[e][1], r: s.pond || POND_R, level: s.level[e], lava: s.lava }; });
    // where the road meets a stream
    this.fords = []; this.canyon = null; this.spans = [];
    for (const st of this.streams) for (let i = 0; i < st.p.length - 1; i++) for (let k = 0; k < this.E; k += 1) {
      const a = st.p[i], b = st.p[i + 1], c = this.P[k]; if (Math.abs(a[0] - c[0]) > 4 || Math.abs(a[1] - c[1]) > 4) continue; const d = this.P[this.step(k, 1)];
      const X = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      if (X(a, b, c) * X(a, b, d) <= 0 && X(c, d, a) * X(c, d, b) <= 0 && st.canyon) { if (k < this.L) this.canyon = { s: k, st, deep: st.canyon, lava: st.lava }; else if (!this.spans.some(q => Math.abs(q - k) < 6)) this.spans.push(k); } else if (X(a, b, c) * X(a, b, d) <= 0 && X(c, d, a) * X(c, d, b) <= 0 && !this.fords.some(f => Math.abs(f.s - k) < 6)) this.fords.push({ s: k, x: c[0], z: c[1], level: st.level[i], w: st.w });
    }
  }
  makeRoadHeights() {
    const L = this.L, h = blur(this.P.slice(0, L).map(([x, z]) => floor(x, z)), 24, true), gap = (a, b) => { const d = Math.abs(a - b); return Math.min(d, L - d); };
    for (const g of this.gates.slice(1)) for (let i = 0; i < L; i++) h[i] += 13 * Math.exp(-((gap(i, g.s) / 62) ** 2));
    for (const f of this.fords) if (f.s < L) for (let i = 0; i < L; i++) { const d = gap(i, f.s), c = .13 * (Math.hypot(d, 20) - 20); h[i] = clamp(h[i], f.level - .65 - c, f.level - .65 + c); }
    let y = blur(h, 9, true);
    // no hill on the road is steeper than about 1 in 5
    for (let pass = 0; pass < 3; pass++) { for (let i = 1; i < 2 * L; i++) y[i % L] = clamp(y[i % L], y[(i - 1) % L] - .2, y[(i - 1) % L] + .2); for (let i = 2 * L; i > 0; i--) y[(i - 1) % L] = clamp(y[(i - 1) % L], y[i % L] - .2, y[i % L] + .2); }
    y = blur(y, 4, true);
    for (const deg of MAP.crests) { const up = 1.2, s = this.sAt(deg); if (this.fords.some(f => gap(f.s, s) < 40)) continue; for (let i = 0; i < L; i++) y[i] += up * Math.exp(-((gap(i, s) / 9) ** 2)); }
    // the canyon: level ground before it, a long ramp down behind it
    const C = this.canyon, lip = C.s - LEAP.half, far = C.s + LEAP.half, top = y[lip - LEAP.run]; C.top = top;
    for (let i = lip - LEAP.run - 40; i < far + 140; i++) { const flat = i < C.s ? top : top + LEAP.rise * .55 - LEAP.drop - .11 * clamp(i - far, 0, 72), k = i < C.s ? smooth(lip - LEAP.run - 40, lip - LEAP.run, i) : 1 - smooth(far + 72, far + 140, i); y[i] = lerp(y[i], flat, k); }
    // side roads: level with the main road where they meet, on their own in between
    { const all = new Float32Array(this.E); all.set(y); this.rough = new Float32Array(this.E).fill(1); for (const f of this.forks) {
      const at = i => this.P[f.base + i], own = blur(Array.from({ length: f.n }, (_, i) => floor(...at(i))), 24, false), join = [], sep = [];
      for (let i = 0; i < f.n; i++) { const [x, z] = at(i); let d = 1e9, k = 0; for (let s = f.a - 30; s <= f.b + 30; s++) { const q = this.P[(s + L) % L], e = Math.hypot(q[0] - x, q[1] - z); if (e < d) { d = e; k = (s + L) % L; } } sep.push(d); join.push(y[k]); }
      for (const g of RANGES) for (let i = 1; i < f.n; i++) { const u = wrapAngle(Math.atan2(at(i - 1)[1], at(i - 1)[0]) - g * DEG), v = wrapAngle(Math.atan2(at(i)[1], at(i)[0]) - g * DEG); if (Math.abs(u) < 1 && u < 0 && v >= 0) for (let k = 0; k < f.n; k++) own[k] += 14 * Math.exp(-(((k - i) / 62) ** 2)); }
      const wet = this.fords.filter(q => q.s >= f.base && q.s < f.base + f.n), over = this.spans.filter(q => q >= f.base && q < f.base + f.n), level = v => { for (const q of wet) v.forEach((_, i) => { const c = .13 * (Math.hypot(i - q.s + f.base, 20) - 20); v[i] = clamp(v[i], q.level - .65 - c, q.level - .65 + c); }); for (const q of over) v.forEach((_, i) => { v[i] = lerp(v[i], top, 1 - smooth(26, 75, Math.abs(i - q + f.base))); }); };
      let v = own.map((h, i) => lerp(join[i], h, smooth(10, 65, sep[i]))); level(v); v = blur(v, 9, false); for (let k = 0; k < 3; k++) { v[0] = join[0]; for (let i = 1; i < f.n; i++) v[i] = clamp(v[i], v[i - 1] - .2, v[i - 1] + .2); v[f.n - 1] = join[f.n - 1]; for (let i = f.n - 1; i > 0; i--) v[i - 1] = clamp(v[i - 1], v[i] - .2, v[i] + .2); } v = blur(v, 4, false); level(v);
      for (let i = 0; i < f.n; i++) { const far = smooth(12, 34, sep[i]), dry = wet.every(q => Math.abs(q.s - f.base - i) > 16) && over.every(q => Math.abs(q - f.base - i) > 34); this.rough[f.base + i] = lerp(1, f.rough, far); all[f.base + i] = lerp(join[i], v[i], smooth(10, 40, sep[i])) + (dry ? far * (f.rough - 1) * .13 * Math.cos(i * TAU / 13) * (.6 + .5 * noise(i / 30, f.id * 7 + .5, 91)) : 0); } f.sep = sep;
    } y = all; }
    // ramps. Each has a wooden deck with a clean edge; the earth under it ends a little earlier.
    this.calm = new Float32Array(this.E); this.jumps = [...MAP.ramps.map(([deg, rise, run]) => ({ s: this.sAt(deg), rise, run })), ...this.spans.map(s => ({ s: s + LEAP.half + 8, rise: 0, run: 2 * LEAP.half + 16, bridge: true })), { s: lip, rise: LEAP.rise, run: LEAP.run, canyon: true }].sort((a, b) => a.s - b.s);
    for (const j of this.jumps) {
      const [x, z] = this.P[j.s], b = this.P[j.s - 6], n = Math.hypot(x - b[0], z - b[1]); j.x = x; j.z = z; j.tx = (x - b[0]) / n; j.tz = (z - b[1]) / n; j.y0 = y[j.s - j.run]; j.m = clamp((y[j.s] - j.y0) / j.run, -.08, .08); j.y1 = j.y0 + j.m * j.run + j.rise;
      for (let i = j.s - j.run; i <= j.s; i++) { const u = (i - j.s) / j.run + 1; y[i] = j.y0 + j.m * j.run * u + j.rise * u * u * (1 - smooth(-5, -1, i - j.s)) - .22 * smooth(0, j.bridge ? .05 : .3, u); }
      for (let i = j.s - j.run - 14; i < j.s + 30; i++) this.calm[i] = Math.max(this.calm[i], smooth(j.s - j.run - 14, j.s - j.run - 2, i) * (1 - smooth(j.s + 4, j.s + 30, i)));
    }
    this.Y = y; for (const m of this.mist) { const p = this.at(m.s); Object.assign(m, { x: p.x, z: p.z, y: y[m.s] }); }
    // corners lean inward a little
    this.bank = blur(Float32Array.from(this.curve, (c, i) => clamp(c * 5, -.09, .09) * (1 - this.calm[i])), 4, false);
  }

  // Which troubles this map has. s: where, in metres of the main road, or metres past L on a side road. flip: -1 swaps left and right.
  placeTrouble() {
    this.trouble = MAP.trouble.map(([kind, at, flip = 1, say]) => {
      const K = KINDS[kind], s = Array.isArray(at) ? this.forks[at[0]].base + at[1] : at, m = l => l?.map(([a, d, ...r]) => [s + a, d * flip, ...r]), words = t => t.replace('{way}', flip > 0 ? 'right' : 'left').replace('{other}', flip > 0 ? 'left' : 'right').replace('{arrow}', flip > 0 ? '❯ ❯' : '❮ ❮').replace('{barrow}', flip > 0 ? '❮ ❮' : '❯ ❯');
      return { kind, s, flip, lane: m(K.lane), pad: K.pad && [s + K.pad[0], s + K.pad[1], ...(flip > 0 ? K.pad.slice(2) : [-K.pad[3], -K.pad[2]])], pools: m(K.pools), drums: m(K.drums), logs: K.logs?.map(([a, e]) => [s + a, e * flip]), stones: m(K.stones), digger: m([K.digger || [0, 0]])[0], roller: m([K.roller || [0, 0]])[0], heaps: m(K.heaps), cones: m(K.cones), say: words(say || MAP.say?.[kind] || K.say), board: words(MAP.board?.[kind] || K.board) };
    });
  }
  // the way around each trouble, and how sharply that bends
  makeLanes() {
    const l = new Float32Array(this.E); for (const { lane } of this.trouble) for (let k = 1; k < lane.length; k++) for (let [a, u] = lane[k - 1], [b, v] = lane[k], i = a; i <= b; i++) l[i] = lerp(u, v, smooth(a, b, i));
    this.lane = blur(l, 3, false); this.bend = this.curve.map((c, i) => c + (this.lane[this.step(i, 4)] - 2 * this.lane[i] + this.lane[this.step(i, -4)]) / 16);
  }
  makeLand() {
    const H = this.H = new Float32Array(N * N), D = this.D = new Float32Array(N * N).fill(99), S = this.S = new Int32Array(N * N).fill(-1);
    const F = new Float32Array(N * N).fill(99), FL = new Float32Array(N * N), W = this.W = new Float32Array(N * N).fill(-99), M = this.M = new Float32Array(N * N);
    // signed distance to the road (positive is to the right of travel), and which metre of road is nearest.
    // Kept apart for the main road and the side roads until the heights are done, so the ground between the two is one smooth slope.
    const R = 15, D2 = new Float32Array(N * N).fill(99), S2 = new Int32Array(N * N).fill(-1);
    for (let i = 0; i < this.E; i++) {
      const [x, z] = this.P[i], [tx, tz] = this.T[i], cx = Math.round((x + HALF) / CELL), cz = Math.round((z + HALF) / CELL), d1 = i < this.L ? D : D2, s1 = i < this.L ? S : S2;
      for (let b = cz - R; b <= cz + R; b++) for (let a = cx - R; a <= cx + R; a++) {
        const k = b * N + a, dx = a * CELL - HALF - x, dz = b * CELL - HALF - z, along = dx * tx + dz * tz, side = dz * tx - dx * tz;
        const d = Math.hypot(side, Math.max(0, Math.abs(along) - .6));
        if (d < Math.abs(d1[k])) { d1[k] = side < 0 ? -d : d; s1[k] = i; }
      }
    }
    const lava = this.lava = new Uint8Array(N * N), G = this.G = new Float32Array(N * N).fill(99), GL = new Float32Array(N * N); // distance to the middle of the canyon
    for (const st of this.streams) st.p.forEach(([x, z], i) => {
      const cx = Math.round((x + HALF) / CELL), cz = Math.round((z + HALF) / CELL);
      for (let b = cz - 22; b <= cz + 22; b++) for (let a = cx - 22; a <= cx + 22; a++) { const k = b * N + a, d = Math.hypot(a * CELL - HALF - x, b * CELL - HALF - z) - st.w; if (st.canyon) { if (d + st.w < G[k]) { G[k] = d + st.w; GL[k] = st.level[i]; } } else if (d < F[k]) { F[k] = d; FL[k] = st.level[i]; lava[k] = st.lava ? 1 : 0; } }
    });
    for (const p of this.ponds) { const c = v => Math.round((v + HALF) / CELL), q = 34; for (let b = c(p.z) - q; b <= c(p.z) + q; b++) for (let a = c(p.x) - q; a <= c(p.x) + q; a++) { if (a < 0 || b < 0 || a >= N || b >= N) continue; const k = b * N + a, x = a * CELL - HALF, z = b * CELL - HALF, d = Math.hypot(x - p.x, z - p.z) - p.r + 3 * noise(x / 14, z / 14, 5); if (d < F[k]) { F[k] = d; FL[k] = p.level; lava[k] = p.lava ? 1 : 0; } } }

    for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) {
      const k = b * N + a, x = a * CELL - HALF, z = b * CELL - HALF, m = M[k] = mountain(x, z);
      let h = floor(x, z) + (.55 * noise(x / 9, z / 9, 31) + .3 * noise(x / 4.6, z / 4.6, 32)) * (MAP.town ? .4 : 1);
      if (m > 0) h += m * MAP.tall * (62 + 30 * noise(x / 120, z / 120, Z + 41) + 34 * (1 - Math.abs(noise(x / 62 + .5 * noise(x / 40, z / 40, 45), z / 62, 42)) * 1.6) * m + 7 * noise(x / 13, z / 13, 43) + 3 * noise(x / 6, z / 6, 44));
      // mesas: walls and ledges instead of slopes
      if (MAP.terrace && m > .15) { const t = (h + 5 * noise(x / 45, z / 45, 46)) / 17, u = t - Math.floor(t); h = lerp(h, (Math.floor(t) + smooth(.42, .78, u)) * 17, smooth(.15, .45, m)); }
      const f = F[k];
      if (f < 40) { // banks, then the bed
        const bank = FL[k] + .55 + .5 * noise(x / 7, z / 7, 51) * smooth(0, 6, f);
        h = lerp(bank, h, smooth(1, 38, f) * (m > .3 ? 1 : 1));
        if (f < 1.6) h = lerp(FL[k] - 1 - .25 * noise(x / 5, z / 5, 52), h, smooth(-2.4, 1.6, f));
        if (f < 4) W[k] = FL[k];
      }
      const near = (D, S) => { // height the road wants here, and how much the land may keep its own
        let d = Math.abs(D[k]); if (d >= 30) return null;
        const s = S[k]; for (const { pad } of this.trouble) if (pad && s > pad[0] - 9 && s < pad[1] + 9) d = lerp(d, Math.min(d, 6), smooth(pad[0] - 9, pad[0], s) * (1 - smooth(pad[1], pad[1] + 9, s)) * smooth(pad[2] - 9, pad[2], D[k]) * (1 - smooth(pad[3], pad[3] + 9, D[k]))); // room to go around
        const rough = this.rough[s], y = this.Y[s] - clamp(D[k], -ROAD_W, ROAD_W) * this.bank[s] - .12 * smooth(3, 6.5, d) + .05 * noise(x / 5, z / 5, 61) + (1 - smooth(4.5, 7.5, d)) * (1 - this.calm[s]) * rough * (ROUGH.roll * noise(x / 8, z / 8, 62) + ROUGH.dip * noise(x / 4.2, z / 4.2, 63));
        return [y, smooth(ROAD_W + .8, lerp(25, 13.5, m), d), d];
      };
      const A = near(D, S), B = near(D2, S2); if (A && B) { const p = ((1.001 - A[1]) / (A[2] + 1)) ** 3, q = ((1.001 - B[1]) / (B[2] + 1)) ** 3; h = lerp((A[0] * p + B[0] * q) / (p + q), h, A[1] * B[1]); } else if (A || B) { const c = A || B; h = lerp(c[0], h, c[1]); }
      if (Math.abs(D2[k]) < Math.abs(D[k])) { D[k] = D2[k]; S[k] = S2[k]; } const d = Math.abs(D[k]);
      // the canyon: straight walls, a rocky floor and the river. It closes where the mountains begin.
      const g = G[k] + (d > 9 ? 2.2 * noise(x / 11, z / 11, 81) * smooth(9, 16, d) : 0); if (g < LEAP.half + 2.6) {
        const w = this.canyon.st.w, low = lerp(GL[k] - 1, GL[k] + .7 + .8 * noise(x / 5, z / 5, 82), smooth(w - 1.5, w + 2.5, g)) + 5 * smooth(8.4, 11, g) * (.6 + .5 * noise(x / 6, z / 6, 83));
        h = lerp(lerp(low, h, smooth(LEAP.half - .4, LEAP.half + 2.6, g)), h, smooth(.25, .75, m)); if (g < w + 2 && m < .5) { W[k] = GL[k]; lava[k] = this.canyon.lava ? 1 : 0; }
      }
      H[k] = h;
    }
  }
  // which squares have a wooden deck above them
  makeDecks() {
    const J = this.J = new Int8Array(N * N); this.jumps.forEach((j, n) => { for (let u = -j.run - 3; u <= 3; u++) for (let v = -DECK_W - 3; v <= DECK_W + 3; v++) J[this.cell(j.x + j.tx * u - j.tz * v, j.z + j.tz * u + j.tx * v)] = n + 1; });
  }
  // height of the deck here, or -1e9. y: how high the one who asks is, because a car can also be under it.
  deck(x, z, y = 1e9) { const n = this.J[this.cell(x, z)]; if (!n) return -1e9; const j = this.jumps[n - 1], dx = x - j.x, dz = z - j.z, u = dx * j.tx + dz * j.tz; if (u > 0 || u < -j.run || Math.abs(dz * j.tx - dx * j.tz) > DECK_W) return -1e9; const q = u / j.run + 1, h = j.y0 + j.m * j.run * q + j.rise * q * q; return y > h - 1 ? h : -1e9; }
  // has this fallen into the canyon?
  fell(p) { return this.G[this.cell(p.x, p.z)] < LEAP.half + 3 && p.y < this.canyon.top - 4; }
  // Where to put a car back on the road, so it always has a run-up. fell: it went into the canyon, so it goes on behind it.
  safeSpot(s, fell) { if (s < this.L) s = ((s % this.L) + this.L) % this.L; const c = this.canyon; if (fell || (s > c.s - LEAP.half - 1 && s < c.s + 40)) return c.s + 40; for (const j of this.jumps) { const back = j.canyon ? 95 : j.bridge ? j.run + 9 : 50; if (s > j.s - back && s < j.s + 3) return j.s - back; } for (const b of this.blocks) if (s > b - 16 && s < b + 9) s = b + 9; return s < this.L ? s : this.step(s, 0); }
  makeNormals() {
    const { H } = this, X = this.NX = new Float32Array(N * N), Z = this.NZ = new Float32Array(N * N), Y = this.NY = new Float32Array(N * N);
    for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) {
      const k = b * N + a, dx = (H[b * N + Math.min(a + 1, N - 1)] - H[b * N + Math.max(a - 1, 0)]) / (2 * CELL), dz = (H[Math.min(b + 1, N - 1) * N + a] - H[Math.max(b - 1, 0) * N + a]) / (2 * CELL), n = 1 / Math.hypot(dx, 1, dz);
      X[k] = -dx * n; Y[k] = n; Z[k] = -dz * n;
    }
  }

  // Everything that lies in the way. solids: circles to crash into. fires: { x, y, z, w, h, hot, smoke }. A hot one burns a car that touches it.
  makeTrouble() {
    const at = (s, d, up = 0) => { const p = this.at(s, d); return { x: p.x, y: this.land(p.x, p.z) + up, z: p.z, a: p.a }; };
    this.solids = []; this.fires = []; this.logs = []; this.blocks = []; this.slicks = []; this.drums = []; this.trucks = []; this.sites = []; this.cones = [];
    // a trunk from a to b
    const log = (a, b, kind, size, r, burn) => { this.logs.push({ a, b, kind, size, burn }); const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (r * 1.1)); for (let i = 0; i <= n; i++) { const t = i / n; this.solids.push({ x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), r: r * (1 - t * .45), y: lerp(a.y, b.y, t) + r, tree: true }); } };
    this.trouble.forEach((T, group) => {
      const s = T.s, f = T.flip, n0 = this.fires.length;
      if (T.pools) { this.slicks.push(...T.pools.map(([s, d, r]) => ({ ...at(s, d), r, ice: T.kind === 'ice' }))); T.drums.forEach(([s, d], i) => { const q = { ...at(s, d), turn: i * 1.9, lies: i < 2 }; this.drums.push(q); this.solids.push({ x: q.x, z: q.z, r: .42, y: q.y + .8, tree: true }); }); }
      if (T.kind === 'tree') { log(at(s, 6.3 * f, .55), at(s + 2, -9 * f, 1.2), 1, 2, .66, false); this.blocks.push(s); }
      if (T.logs) for (const [s, e] of T.logs) { const a = at(s - 2, e * 10.5, .3), b = at(s + 1, e * -.1, .35); log(a, b, 2, 1.25, .4, true); this.blocks.push(s); for (let i = 0; i < 6; i++) { const t = .12 + i * .165; this.fires.push({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t), w: 1.05 - i * .06, h: 2.9 - i * .24, hot: 1.3, smoke: i === 1 }); } }
      // rocks that fell out of a volcano still burn
      if (T.stones) for (const [s, d, r] of T.stones) { this.blocks.push(s); if (MAP.id === 'volcano' && r > 1.25) { const p = at(s, d, r * .9); this.fires.push({ x: p.x, y: p.y, z: p.z, w: r * .7, h: r * 1.7, hot: 0, smoke: r > 1.6 }); } }
      if (T.kind === 'truck') { // the cab stands across the middle of the road, the trailer lies on its side beside it
        const cab = at(s - 1, 1.9 * f), [tx, tz] = this.T[s], c = Math.cos(.22), n = Math.sin(.22) * f, fx = tx * c - tz * n, fz = tx * n + tz * c, h0 = at(s, 4.5 * f), rx = -fz * f, rz = fx * f, end = this.land(h0.x + rx * 12, h0.z + rz * 12), o = { x: h0.x + rx * 6 - fx * 1.2, z: h0.z + rz * 6 - fz * 1.2, y: (h0.y + end) / 2 + 1.22 };
        const K = { cab: { ...cab, a: cab.a + Math.PI - .42 * f }, box: { ...o, f: [fx, 0, fz], r: [rx, (end - h0.y) / 12, rz] } }; this.trucks.push(K); this.blocks.push(s);
        for (let i = -5.4; i <= 5.5; i += .9) this.solids.push({ x: o.x + rx * i + fx * 2.5, z: o.z + rz * i + fz * 2.5, r: 1.42, y: o.y + 1.3, tree: true }); for (let i = 3; i < 5.6; i += .8) this.solids.push({ x: o.x + rx * i + fx * .7, z: o.z + rz * i + fz * .7, r: .7, y: o.y + 1, tree: true });
        const ca = K.cab.a; for (let i = -2.4; i <= 2.5; i += .8) this.solids.push({ x: cab.x + Math.sin(ca) * i, z: cab.z + Math.cos(ca) * i, r: 1.15, y: cab.y + 2.8, tree: true });
        const flame = (x, z, y, w, h, hot, smoke) => this.fires.push({ x, z, y: this.land(x, z) + y, w, h, hot, smoke }); flame(cab.x + Math.sin(ca) * 1.9, cab.z + Math.cos(ca) * 1.9, 1.5, 1.15, 3.2, 2.1, true); flame(cab.x - Math.sin(ca) * .6, cab.z - Math.cos(ca) * .6, 2.6, 1.1, 2.8, 0, true); for (const [i, w] of [[-4.6, 1.3], [-2.2, 1.5], [.6, 1.35], [3.2, 1]]) flame(o.x + rx * i + fx * 2.4, o.z + rz * i + fz * 2.4, 2.1, w, w * 2.6, 0, i < 1);
      }
      if (T.kind === 'works') {
        const dig = at(...T.digger), rol = at(...T.roller), heaps = T.heaps.map(([s, d, r]) => ({ ...at(s, d), r })); dig.a += .5; rol.a += Math.PI + .12; this.blocks.push(T.digger[0], T.roller[0]);
        for (const [m, r, l] of [[dig, 1.5, [-.7, 0, .7]], [rol, 1.05, [-1.6, -.8, 0, .8, 1.6]]]) for (const i of l) this.solids.push({ x: m.x + Math.sin(m.a) * i, z: m.z + Math.cos(m.a) * i, r, y: m.y + 2.6, tree: true }); for (const h of heaps) this.solids.push({ x: h.x, z: h.z, r: h.r * .8, y: h.y + 1.1, tree: false });
        this.cones.push(...T.cones.map(([s, d]) => { const c = at(s, d); return { x: c.x, y: c.y, z: c.z, home: [c.x, c.y, c.z], v: [0, 0, 0], tip: 0, axis: 0, down: 0 }; })); this.sites.push({ ...at(s, 0), digger: dig, roller: rol, heaps });
      }
      for (let i = n0; i < this.fires.length; i++) this.fires[i].group = group;
    });
    for (const o of this.solids) o.trouble = true; // little drivers have to steer around these themselves
    this.oily = new Uint8Array(N * N); for (const q of this.slicks) for (let i = -q.r - 3; i <= q.r + 3; i++) for (let j = -q.r - 3; j <= q.r + 3; j++) this.oily[this.cell(q.x + i, q.z + j)] = 1;
  }
  // 0 to 1: how oily the ground is
  oil(x, z) { if (!this.oily[this.cell(x, z)]) return 0; let v = 0; for (const q of this.slicks) v = Math.max(v, 1 - smooth(q.r * .8, q.r, Math.hypot(x - q.x, z - q.z))); return v; }
  // A car at p, facing (fx, fz), half as wide as hw and as long as hl, moving with v. Sends the cones it touches flying and says how many.
  bowl(p, fx, fz, hw, hl, v) {
    if (!this.sites.some(q => Math.abs(p.x - q.x) < 45 && Math.abs(p.z - q.z) < 45)) return 0; let n = 0;
    for (const c of this.cones) { if (c.down > 0) continue; const dx = c.x - p.x, dz = c.z - p.z, l = dx * fx + dz * fz, s = dx * fz - dz * fx; if (Math.abs(l) > hl + .2 || Math.abs(s) > hw + .2 || p.y - c.y > 1.9) continue; const k = .75 + Math.random() * .4, side = (Math.sign(s) || 1) * (1 + Math.random() * 3); c.down = 13; c.v = [v.x * k + fz * side, 1.5 + Math.hypot(v.x, v.z) * (.08 + Math.random() * .12), v.z * k - fx * side]; c.axis = Math.atan2(v.x, v.z); n++; }
    return n;
  }
  // knocked cones tumble, lie still, and stand up again for whoever comes next
  rollCones(dt) {
    for (const c of this.cones) { if (c.down <= 0) continue; c.down -= dt; if (c.down <= 0) { [c.x, c.y, c.z] = c.home; c.tip = 0; c.down = 0; continue; } const v = c.v; v[1] -= 10 * dt; c.x += v[0] * dt; c.y += v[1] * dt; c.z += v[2] * dt; const sp = Math.hypot(v[0], v[2]), h = this.land(c.x, c.z) + .14; if (sp > .6) c.tip += sp * dt * 1.6; else c.tip += (Math.round(c.tip / Math.PI - .5) * Math.PI + Math.PI / 2 - c.tip) * Math.min(1, dt * 8); if (c.y < h) { c.y = h; v[1] = Math.abs(v[1]) * .35; const k = Math.max(0, 1 - dt * 5) * .96; v[0] *= k; v[2] *= k; } }
  }
  // is this in the flames?
  burns(p) { const c = this.cell(p.x, p.z); return !!(this.lava[c] && p.y < this.W[c] + 1.1) || this.fires.some(f => f.hot && Math.abs(f.x - p.x) < 4 && Math.hypot(f.x - p.x, f.z - p.z) < f.hot + .7 && p.y < f.y + 2.5); }

  /* ---- questions the cars ask ---- */
  // the same two triangles per square that get drawn, so wheels touch what you see
  height(x, z, y) { return Math.max(this.land(x, z), this.deck(x, z, y)); }
  land(x, z) {
    const fx = clamp((x + HALF) / CELL, 0, N - 1.001), fz = clamp((z + HALF) / CELL, 0, N - 1.001), a = fx | 0, b = fz | 0, u = fx - a, v = fz - b, k = b * N + a, H = this.H;
    return u + v < 1 ? H[k] + u * (H[k + 1] - H[k]) + v * (H[k + N] - H[k]) : H[k + N + 1] + (1 - u) * (H[k + N] - H[k + N + 1]) + (1 - v) * (H[k + 1] - H[k + N + 1]);
  }
  // what a wheel rolls on: the land, plus the small bumps of a dirt road
  ground(x, z, y) { const c = this.cell(x, z), d = Math.abs(this.D[c]), h = this.land(x, z), k = this.deck(x, z, y); if (k > h) return k; return h + (d > 7.5 ? 0 : ROUGH.fine * (this.rough[this.S[c]] || 1) * (1 - this.calm[this.S[c]]) * (1 - smooth(5, 7.5, d)) * (Math.sin(x * 1.9 + Math.sin(z * 1.1) * 1.4) * Math.sin(z * 2.1 + Math.sin(x * .9) * 1.3) + .5 * Math.sin(x * 3.7 - z * 2.9))); }
  normal(x, z, out, y) {
    const e = this.deck(x, z, y); if (e > -1e8 && e >= this.land(x, z)) { const j = this.jumps[this.J[this.cell(x, z)] - 1], q = ((x - j.x) * j.tx + (z - j.z) * j.tz) / j.run + 1, g = j.m + 2 * j.rise * q / j.run; out.set(-j.tx * g, 1, -j.tz * g); return out.normalize(); }
    const fx = clamp((x + HALF) / CELL, 0, N - 1.001), fz = clamp((z + HALF) / CELL, 0, N - 1.001), a = fx | 0, b = fz | 0, u = fx - a, v = fz - b, k = b * N + a;
    const w = (A) => (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + N] * (1 - u) + A[k + N + 1] * u) * v;
    out.set(w(this.NX), w(this.NY), w(this.NZ)); return out.normalize();
  }
  cell(x, z) { return clamp(Math.round((z + HALF) / CELL), 0, N - 1) * N + clamp(Math.round((x + HALF) / CELL), 0, N - 1); }
  onRoad(x, z) { return Math.abs(this.D[this.cell(x, z)]) < ROAD_W + .7; }
  water(x, z) { return this.W[this.cell(x, z)]; }
  // The nearest metre of road between two gates, counted around the mountain; how far away it is; and that metre itself, which may be on a side road.
  // `near` keeps the search short.
  nearest(x, z, from, to, near = -1) {
    const L = this.L, P = this.P; let best = 1e9, e = from; if (to <= from) to += L;
    const lo = near >= 0 ? Math.max(from, near - 40) : from, hi = near >= 0 ? Math.min(to, near + 60) : to, step = near >= 0 ? 1 : 4;
    for (let i = lo; i <= hi; i += step) { const p = P[i % L], d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < best) { best = d; e = i; } }
    let s = e; for (const f of this.forks) { if (f.b < lo || f.a > hi) continue; const k = f.n / (f.b - f.a), j1 = Math.min(f.n - 1, Math.ceil((hi - f.a) * k)); for (let j = Math.max(0, Math.floor((lo - f.a) * k)); j <= j1; j += step) { const p = P[f.base + j], d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < best) { best = d; e = f.base + j; s = Math.round(this.prog[e]); } } }
    return [s, Math.sqrt(best), s === e ? e % L : e];
  }
  grid(i) { const s = (this.L - 9 - Math.floor(i / 2) * 9 - (i % 2) * 3) % this.L, side = i % 2 ? 2.5 : -2.5; return this.spot(s, side); }
  // spot: a place beside the main road. at: the same, but side roads count too.
  spot(s, side = 0) { return this.at(((Math.round(s) % this.L) + this.L) % this.L, side); }
  at(s, side = 0) { s = Math.round(s); if (s < 0) s += this.L; if (s >= this.E) s = this.E - 1; const [x, z] = this.P[s], [tx, tz] = this.T[s]; return { x: x - tz * side, z: z + tx * side, a: Math.atan2(tx, tz), s }; }

  // not on a sharp crest, where a tree or a stone seen from far away would seem to float
  sits(x, z) { const h = this.height(x, z); let a = 0; for (const [i, j] of [[12, 0], [-12, 0], [0, 12], [0, -12]]) a += this.height(x + i, z + j) / 4; return h - a < 1.6; }
  /* ---- trees and rocks ---- */
  plant() {
    const R = rng(20261229 + Z), trees = this.trees = [], rocks = this.rocks = [], n = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; }, normalize() { return this; } };
    const LOOK = MAP.look;
    const F = (x, z) => { let d = 99; for (const s of this.streams) for (let i = 0; i < s.p.length; i += 2) d = Math.min(d, Math.hypot(s.p[i][0] - x, s.p[i][1] - z) - s.w); for (const p of this.ponds) d = Math.min(d, Math.hypot(p.x - x, p.z - z) - p.r - 3); return d; };
    // the way around a trouble stays clear
    const blocked = (x, z, k, r) => { const s = this.S[k]; return s >= 0 && Math.abs(this.lane[s]) > .3 && Math.abs(this.D[k] - this.lane[s]) < 3.5 + r || this.solids.some(o => Math.abs(o.x - x) < 9 && Math.hypot(o.x - x, o.z - z) < o.r + r); };
    this.build(R); const inside = (x, z, r) => this.houses.some(o => Math.abs(o.x - x) < 40 && Math.abs(o.z - z) < 40 && this.into(o, x, z) < r);
    for (const T of this.trouble) for (const [s, d, r] of T.stones || []) { const p = this.at(s, d); rocks.push({ x: p.x, z: p.z, s: r, a: s, k: s % 3, t: .5 + d / 20, trouble: true }); }
    const G = 8.5;
    for (let gz = -HALF + 12; gz < HALF - 12; gz += G) for (let gx = -HALF + 12; gx < HALF - 12; gx += G) {
      const x = gx + (R() - .5) * G * .8, z = gz + (R() - .5) * G * .8, p = R(), q = R(), e = R(), r = Math.hypot(x, z); if (r > 745) continue;
      const k = this.cell(x, z), m = this.M[k], d = Math.abs(this.D[k]); this.normal(x, z, n);
      const v = Math.floor((((Math.atan2(z, x) / DEG) + 390) % 360) / 60), [dense, mix] = LOOK[v], wood = clamp(dense + .75 * fbm(x / 75, z / 75, 2, 71), .02, .8);
      if (m > .12) { if (n.y > .55 && p < .34 && d > 13 && this.G[k] > LEAP.half + 5 && this.sits(x, z)) trees.push({ x, z, k: e < .86 ? 2 : 0, s: .75 + q * .6, t: R() }); continue; }
      if (d < 11 || F(x, z) < 3 || this.G[k] < LEAP.half + 5 || blocked(x, z, k, 4) || inside(x, z, 2.5)) continue;
      // more room on the outside of a bend, where people slide wide
      if (d < 21) { const s = this.S[k], c = this.curve[s] * -Math.sign(this.D[k]); if (d < 11 + clamp(c * 520, 0, 8)) continue; }
      if (p < wood) { const k = e < mix[0] ? 0 : e < mix[0] + mix[1] ? 1 : 2; trees.push({ x, z, k, s: .75 + q * .65, t: R() }); }
      else if (p < wood + .1) trees.push({ x, z, k: 3, s: .7 + q * .7, t: R() });
    }
    // rocks: along the road's edge, in the streams, scattered on the land, and heaps in Boulder Bend
    const rock = (x, z, s) => { const k = this.cell(x, z); if (this.G[k] > 7 && this.G[k] < LEAP.half + 4 + s) return; if (Math.abs(this.D[k]) < ROAD_W + 2.2 + s || blocked(x, z, k, s + .5) || inside(x, z, s + 1)) return; if (rocks.some(o => Math.hypot(o.x - x, o.z - z) < (o.s + s) * .8)) return; rocks.push({ x, z, s, a: R() * TAU, k: R() * 3 | 0, t: R() }); };
    for (let s = 0; s < this.E; s += 9) { const pass = this.gates.slice(1).some(g => Math.abs(g.s - s) < 60); if (R() < (pass ? .75 : .3)) { const side = (R() < .5 ? -1 : 1) * (ROAD_W + 4 + R() * 6), p = this.at(s, side); rock(p.x, p.z, .6 + R() * R() * 1.7); } }
    for (const st of this.streams) for (let i = 3; i < st.p.length; i += 5) if (R() < .7) rock(st.p[i][0] + (R() - .5) * st.w * 3, st.p[i][1] + (R() - .5) * st.w * 3, .5 + R() * .9);
    for (let i = 0; i < 620; i++) { const a = R() * TAU, r = 230 + R() * 450, x = Math.cos(a) * r, z = Math.sin(a) * r, v = Math.floor((a / DEG + 30) % 360 / 60); this.normal(x, z, n); if ((v === 3 || R() < (MAP.town ? .1 : .45)) && n.y > .72 && this.sits(x, z)) rock(x, z, .6 + R() * R() * (v === 3 ? 3 : 1.8)); }
    // no tree grows out of a rock
    this.trees = trees.filter(t => !rocks.some(o => Math.abs(o.x - t.x) < 4 && Math.hypot(o.x - t.x, o.z - t.z) < o.s + 1));
    // the burning forest
    this.trouble.forEach((T, group) => { if (T.kind !== 'fire') return; let n0 = 0; for (const t of this.trees) { const k = this.cell(t.x, t.z), s = this.S[k], d = Math.abs(this.D[k]); if (s < T.s - 85 || s > T.s + 90 || d > 31) continue; t.burn = true; if (d < 26 && t.k !== 3 && n0 < 20) { n0++; const y = this.land(t.x, t.z); this.fires.push({ x: t.x, y: y + 1.8 * t.s, z: t.z, w: 1.9 * t.s, h: 8 * t.s, hot: 0, smoke: n0 % 2 === 0, group }); } } });
    // what a car can hit, sorted into 16 m squares
    this.hard = new Map(); const add = o => { const k = (o.x >> 4) + ',' + (o.z >> 4); (this.hard.get(k) || this.hard.set(k, []).get(k)).push(o); }; this.solids.forEach(add);
    for (const o of this.houses) { const R = Math.hypot(o.hw, o.hd); for (let a = (o.x - R) >> 4; a <= (o.x + R) >> 4; a++) for (let b = (o.z - R) >> 4; b <= (o.z + R) >> 4; b++) { const k = a + ',' + b; (this.hard.get(k) || this.hard.set(k, []).get(k)).push(o); } }
    for (const t of this.trees) if (t.k !== 3) add({ x: t.x, z: t.z, r: .34 * t.s, y: this.height(t.x, t.z) + 8, tree: true });
    for (const o of rocks) add({ x: o.x, z: o.z, r: o.s * .92, y: this.height(o.x, o.z) + o.s * .75, tree: false, trouble: o.trouble });
  }
  // how far (x, z) is outside of a house; less than 0 is inside
  into(o, x, z) { const dx = x - o.x, dz = z - o.z, c = Math.cos(o.a), n = Math.sin(o.a), u = Math.abs(dx * c - dz * n) - o.hw, v = Math.abs(dx * n + dz * c) - o.hd; return u > 0 && v > 0 ? Math.hypot(u, v) : Math.max(u, v); }
  // Houses along the road, facing it. MAP.houses: for each valley [how many of the places get one, lowest, highest, kind], and how far apart.
  build(R) {
    this.houses = []; this.lamps = []; const H = MAP.houses; if (!H) return; const signs = this.forks.flatMap(f => [-1, 1].map(e => this.spot(f.a - 26, e * (ROAD_W + 4.6)))), free = (o, gap) => { for (const [u, v] of [[0, 0], [-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]) { const c = Math.cos(o.a), n = Math.sin(o.a), x = o.x + u * o.hw * c + v * o.hd * n, z = o.z - u * o.hw * n + v * o.hd * c, k = this.cell(x, z), s = this.S[k]; if (Math.abs(this.D[k]) < gap || this.M[k] > .13 || this.G[k] < 21 || this.W[k] > -90 || Math.hypot(x, z) > 700 || (s >= 0 && Math.abs(this.lane[s]) > .3 && Math.abs(this.D[k] - this.lane[s]) < 7.5)) return false; } return !this.solids.some(q => this.into(o, q.x, q.z) < q.r + 2) && !signs.some(q => this.into(o, q.x, q.z) < 3.2) && !this.houses.some(q => Math.hypot(q.x - o.x, q.z - o.z) < Math.hypot(q.hw, q.hd) + Math.hypot(o.hw, o.hd) - H.tight); };
    for (let row = 0; row < H.rows; row++) for (let s = 6; s < this.E; s += H.every) for (const e of [-1, 1]) {
      const p0 = this.at(s), v = Math.floor((((Math.atan2(p0.z, p0.x) / DEG) + 390) % 360) / 60), [many, lo, hi, kind] = H.valleys[v], q = R(), u = R(), t = R(), y = R(); if (q > many) continue; const hw = H.wide[0] + u * H.wide[1], hd = H.deep[0] + t * H.deep[1], p = this.at(s, e * (ROAD_W + H.back + hd + row * H.next));
      const o = { box: true, x: p.x, z: p.z, a: p.a + e * Math.PI / 2 + Math.PI, hw, hd, h: lo + (hi - lo) * y * y, kind, t, tree: true, r: 0 }; if (!free(o, ROAD_W + H.back - .8)) continue; let b = 1e9; for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]]) { const c = Math.cos(o.a), n = Math.sin(o.a); b = Math.min(b, this.land(o.x + i * hw * c + j * hd * n, o.z - i * hw * n + j * hd * c)); } o.base = b - .5; o.y = o.base + o.h; this.houses.push(o);
    }
    // street lamps
    if (MAP.town) for (let s = 12, i = 0; s < this.E; s += 34, i++) { const e = i % 2 ? 1 : -1, p = this.at(s, e * (ROAD_W + 2.7)), k = this.cell(p.x, p.z), q = this.S[k]; if (Math.abs(this.D[k]) < ROAD_W + 1.6 || this.G[k] < 22 || this.M[k] > .5 || (q >= 0 && Math.abs(this.lane[q]) > .3 && Math.abs(this.D[k] - this.lane[q]) < 5) || this.houses.some(o => this.into(o, p.x, p.z) < 1) || this.solids.some(o => Math.hypot(o.x - p.x, o.z - p.z) < 3)) continue; this.lamps.push({ x: p.x, z: p.z, y: this.land(p.x, p.z), a: p.a - e * Math.PI / 2 }); this.solids.push({ x: p.x, z: p.z, r: .16, y: this.land(p.x, p.z) + 6, tree: true }); }
  }
  around(x, z, f) { const seen = this.seen = (this.seen || 0) + 1; const a = Math.floor(x) >> 4, b = Math.floor(z) >> 4; for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) { const l = this.hard.get(i + ',' + j); if (l) for (const o of l) { if (o.box) { if (o.seen === seen) continue; o.seen = seen; } f(o); } } }

  /* ---- pictures of the land for the graphics card ---- */
  bake() {
    const { H, NX, NY, NZ, D, W, M } = this, A = this.texA = new Uint8Array(N * N * 4), B = this.texB = new Uint8Array(N * N * 4), sun = SUN, u8 = v => clamp(Math.round(v * 255), 0, 255);
    const over = Float32Array.from(H); // houses throw shadows too
    for (const o of this.houses) { const R = Math.hypot(o.hw, o.hd); for (let x = o.x - R; x <= o.x + R; x += CELL) for (let z = o.z - R; z <= o.z + R; z += CELL) if (this.into(o, x, z) < .5) { const k = this.cell(x, z); over[k] = Math.max(over[k], o.y); } }
    const shade = new Float32Array(N * N).fill(1), leaf = new Float32Array(N * N), run = Math.hypot(sun[0], sun[2]), sx = sun[0] / run, sz = sun[2] / run, up = sun[1] / run;
    // mountains throw long shadows into the valleys
    for (let b = 0; b < N; b += 2) for (let a = 0; a < N; a += 2) {
      const h = H[b * N + a] + .8; let v = 1;
      for (let d = 6; d < 320; d += 4 + d * .05) { const i = Math.round(a + sx * d / CELL), j = Math.round(b + sz * d / CELL); if (i < 0 || j < 0 || i >= N || j >= N) break; const up2 = over[j * N + i] - h - up * d; if (up2 > 0) { v = Math.min(v, 1 - clamp(up2 / (1 + d * .03), 0, 1)); if (v <= 0) break; } }
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (a + i < N && b + j < N) shade[(b + j) * N + a + i] = v;
    }
    const soft = new Float32Array(N * N); for (let b = 1; b < N - 1; b++) for (let a = 1; a < N - 1; a++) { let v = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) v += shade[(b + j) * N + a + i]; soft[b * N + a] = v / 9; }
    // fallen leaves and shade under the trees
    const far = new Float32Array(N * N);
    for (const t of this.trees) { if (t.k === 3) continue; const R = 3.4 * t.s, c = (x, z, r, arr, amt) => { const ca = Math.round((x + HALF) / CELL), cb = Math.round((z + HALF) / CELL), q = Math.ceil(r / CELL); for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const k = (cb + j) * N + ca + i; if (k >= 0 && k < N * N) arr[k] = Math.max(arr[k], amt * (1 - smooth(.3, 1, Math.hypot(i, j) * CELL / r))); } };
      if (t.k < 2 && MAP.id === 'autumn') c(t.x, t.z, R * 1.5, leaf, t.k ? 1 : .55); for (let q = 2; q < 14; q += 3) c(t.x - sx * q, t.z - sz * q, R, far, .8); }
    // How far each place is from any road, without a side. It hides the false road that would show where the land of two roads meets.
    const C = this.texC = new Uint8Array(N * N); for (let k = 0; k < N * N; k++) C[k] = this.S[k] < 0 ? 255 : Math.min(255, Math.round(Math.abs(D[k]) / 16 * 255));
    // which side of the road the land far away from it lies on. Without this, a thin false road shows where the two meet.
    for (let b = 0; b < N; b++) { let s = -99; for (let a = 0; a < N; a++) { const k = b * N + a; if (this.S[k] < 0) D[k] = s; else s = D[k] < 0 ? -99 : 99; } }
    for (let k = 0; k < N * N; k++) {
      A[k * 4] = u8(NX[k] * .5 + .5); A[k * 4 + 1] = u8(NZ[k] * .5 + .5); const way = this.lane[this.S[k]] || 0, sg = Math.sign(way), off = way * sg > 4 && D[k] * sg > 5 ? sg * Math.min(D[k] * sg, Math.abs(D[k] - way) + 3.2) : D[k]; A[k * 4 + 2] = u8(off / 32 + .5); // wheels have worn a track around the tree
      A[k * 4 + 3] = u8(soft[k]);
      B[k * 4] = u8(Math.max(1 - smooth(.62, .84, NY[k]), M[k] * .25)); B[k * 4 + 1] = u8(W[k] > -90 ? (1 - smooth(-.2, 1.6, H[k] - W[k])) * (this.lava[k] ? .5 : 1) : 0); B[k * 4 + 2] = u8(MAP.town ? this.S[k] >= this.L ? smooth(1.2, 1.6, this.rough[this.S[k]]) : 0 : leaf[k]); // in town this marks dirt streets
      B[k * 4 + 3] = u8(1 - far[k]);
    }
  }
}
// a low afternoon sun
export const SUN = (() => { const v = [.62, .52, -.55], n = Math.hypot(...v); return v.map(q => q / n); })();
