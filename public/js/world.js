// The land: heights, the dirt road, streams, trees and rocks. No drawing in here.
//
// The world is a ring of six valleys around a central mountain. Rocky ranges run from
// the middle to the outer wall, and the road's pass is the only way through each one.
// So everybody can roam inside a valley, but must come back to the road six times.
// A canyon cuts the Golden Mile in two. The only way over is to jump.
// Every other valley has its own trouble on the road: see TROUBLE.
import { clamp, lerp, smooth, noise, fbm, rng, TAU, wrapAngle } from './util.js';

export const SIZE = 1536, CELL = 2, N = SIZE / CELL + 1, HALF = SIZE / 2;
export const ROAD_W = 5.6;               // half the width of the road
export const RANGES = [30, 90, 150, 210, 270, 330];
const DEG = Math.PI / 180, START = 4;    // the start line's angle
export const VALLEYS = ['Aspen Meadow', 'Maple Hills', 'The Pinewood', 'Boulder Bend', 'Golden Mile', 'Three Fords'];

// The road, as [angle, distance from the middle]. The angles in RANGES are the passes.
const ROAD = [
  [-30, 430], [-21, 455], [-11, 485], [0, 502], [10, 505], [18, 474], [24, 428], [30, 402],
  [36, 397], [43, 440], [48, 508], [55, 558], [63, 550], [68, 490], [69, 422], [74, 364], [82, 352], [90, 380],
  [97, 420], [103, 480], [110, 540], [118, 575], [127, 560], [131, 500], [127, 440], [129, 382], [137, 350], [144, 375], [150, 420],
  [156, 470], [162, 530], [170, 560], [178, 530], [181, 470], [178, 405], [183, 347], [192, 332], [200, 360], [210, 410],
  [218, 446], [224, 435], [231, 426], [238, 424], [245, 428], [252, 438], [259, 442], [270, 435],
  [277, 470], [283, 538], [291, 580], [300, 570], [305, 510], [301, 445], [303, 385], [311, 355], [320, 378],
];
// Streams start under the central mountain and end in a pond.
const STREAMS = [
  { w: 3.4, pts: [[50, 250], [54, 310], [52, 370], [57, 430], [55, 490], [58, 550], [60, 600], [59, 640]] },
  { w: 3.2, pts: [[112, 250], [116, 310], [113, 380], [118, 450], [115, 520], [119, 580], [118, 640]] },
  { w: 3.4, pts: [[166, 250], [164, 320], [169, 390], [166, 460], [171, 530], [169, 590], [171, 640]] },
  { w: 3.4, canyon: 15, pts: [[238, 205], [236, 290], [238, 370], [238, 480], [240, 560], [238, 640], [239, 712]] },
  { w: 3.8, pts: [[314, 250], [312, 300], [312, 355], [309, 410], [305, 455], [298, 480], [292, 520], [290, 580], [292, 640]] },
];
const POND_R = 25;
// Rollers and crests: [angle, height]. Enough to get four wheels off the ground.
const CRESTS = [[286, 1.2]];
// Wooden ramps: [angle, height, length]. The canyon has its own.
const RAMPS = [[98, 1.15, 14], [154, 1.2, 14], [351.6, 1.7, 15]];
const LEAP = { half: 10, rise: 2.7, run: 26, drop: 1.6 }; // the canyon: half its width, the ramp, and how much lower the far side is
export const DECK_W = 4.5;               // half the width of a ramp

// What is in the way, in metres of road. lane: the way around it, [metre, metres to the right], used by the helpers and for clearing trees.
export const TROUBLE = {
  oil: { s: 155, lane: [[95, 0], [138, 3.9], [176, 3.9], [215, 0]], pools: [[146, -2.6, 3.7], [156, -1.3, 3.4], [167, -3, 3.4], [136, -4, 1.5], [177, -.6, 1.6]], say: 'Oil! Keep right!' },
  tree: { s: 415, lane: [[345, 0], [402, 10.8], [428, 10.8], [485, 0]], pad: [396, 434, -9, 13], say: 'Tree down! Go right!' },
  fire: { s: 1155, lane: [[1056, 0], [1096, 3], [1104, 3], [1151, -3], [1159, -3], [1206, 3], [1214, 3], [1246, 0]], logs: [[1100, -1], [1155, 1], [1210, -1]], say: 'Forest fire! Weave through!' },
  rocks: { s: 2366, lane: [[2290, 0], [2326, 3.6], [2334, 3.6], [2364, 0], [2370, 0], [2399, -3.6], [2407, -3.6], [2445, 0]], stones: [[2330, -.4, 1.7], [2333, -3.4, 1.3], [2327, -5.6, 1.1], [2366, 4.3, 1.6], [2368, -4.4, 1.7], [2364, 6.5, 1.3], [2403, .5, 1.75], [2405, 3.6, 1.35], [2400, 6, 1.1]], say: 'Rockfall!' },
  truck: { s: 3040, lane: [[2975, 0], [3026, -4], [3054, -4], [3100, 0]], pad: [3028, 3054, -6, 17], say: 'Truck on fire! Keep left!' },
  // around it on the left, or straight through: machines to dodge, and cones that cost speed
  works: { s: 3736, lane: [[3650, 0], [3706, -10.8], [3762, -10.8], [3819, 0]], pad: [3674, 3796, -14.5, 7], digger: [3724, 2.7], roller: [3747, -2.7], heaps: [[3750, -5.6, 1.5], [3727, 6.3, 1.7]], cones: [...[-5, -3, -1, 1, 3, 5].map(d => [3713, d]), ...[-4, -2, 0, 2, 4].map(d => [3736, d]), ...[-5, -3, -1, 1, 3, 5].map(d => [3759, d]), [3719, .2], [3724, -.2], [3729, .2], [3743, .1], [3748, .3], [3753, .1]], say: 'Road work! Around or through?' },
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
const floor = (x, z) => 30 + (450 - Math.hypot(x, z)) * .03 + 17 * fbm(x / 250, z / 250, 2, 3) + 9 * fbm(x / 95, z / 95, 2, 9);
// 0 on the valley floor, 1 on a mountain
function mountain(x, z) {
  const r = Math.hypot(x, z), a = Math.atan2(z, x), warp = 11 * noise(x / 60, z / 60, 21) + 4 * noise(x / 22, z / 22, 22);
  let t = Math.max(1 - smooth(168, 232, r + warp), smooth(676, 736, r + warp));
  for (const g of RANGES) { const d = wrapAngle(a - g * DEG); if (Math.abs(d) < 1) t = Math.max(t, 1 - smooth(10, 44, Math.abs(r * Math.sin(d)) + warp)); }
  return t;
}

export class World {
  constructor() {
    const pts = spline(ROAD.map(polar), true, 1);
    let s0 = 0, best = 9; pts.forEach(([x, z], i) => { const d = Math.abs(wrapAngle(Math.atan2(z, x) - START * DEG)); if (d < best) { best = d; s0 = i; } });
    const P = this.P = pts.map((_, i) => pts[(i + s0) % pts.length]), L = this.L = P.length;
    this.T = P.map((_, i) => { const a = P[(i - 2 + L) % L], b = P[(i + 2) % L], x = b[0] - a[0], z = b[1] - a[1], n = Math.hypot(x, z); return [x / n, z / n]; });
    // how sharply the road turns, 1/metres; positive is a turn to the right
    this.curve = blur(this.T.map((t, i) => { const u = this.T[(i + 4) % L]; return Math.atan2(t[0] * u[1] - t[1] * u[0], t[0] * u[0] + t[1] * u[1]) / 4; }), 5, true);
    // gates: the start line, then the six passes. Each is crossed by angle, anywhere along it.
    this.gates = [START, ...RANGES].map(deg => ({ deg, a: deg * DEG, s: this.sAt(deg) }));
    this.gates[0].s = 0;
    this.makeStreams(); this.makeRoadHeights(); this.makeLanes(); this.makeLand(); this.makeDecks(); this.makeNormals(); this.makeTrouble(); this.plant(); this.bake();
  }
  sAt(deg) { let b = 9, s = 0; for (let i = 0; i < this.L; i++) { const [x, z] = this.P[i], d = Math.abs(wrapAngle(Math.atan2(z, x) - deg * DEG)); if (d < b) { b = d; s = i; } } return s; }

  makeStreams() {
    this.streams = STREAMS.map(({ w, pts, canyon }) => {
      const p = spline(pts.map(polar), false, 2), lv = blur(p.map(([x, z]) => floor(x, z)), 22, false);
      if (canyon) lv.forEach((_, i) => lv[i] -= canyon);
      let v = lv[0] - 1.4; const level = Float32Array.from(p, (_, i) => v = Math.min(v - .012, lv[i] - 1.4));
      return { w, p, canyon, level: blur(level, 6, false) };
    });
    this.ponds = this.streams.filter(s => !s.canyon).map(s => { const e = s.p.length - 1; return { x: s.p[e][0], z: s.p[e][1], r: POND_R, level: s.level[e] }; });
    // where the road meets a stream
    this.fords = []; this.canyon = null;
    for (const st of this.streams) for (let i = 0; i < st.p.length - 1; i++) for (let k = 0; k < this.L; k += 1) {
      const a = st.p[i], b = st.p[i + 1], c = this.P[k], d = this.P[(k + 1) % this.L];
      if (Math.abs(a[0] - c[0]) > 4 || Math.abs(a[1] - c[1]) > 4) continue;
      const X = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      if (X(a, b, c) * X(a, b, d) <= 0 && X(c, d, a) * X(c, d, b) <= 0 && st.canyon) this.canyon = { s: k, st, deep: st.canyon }; else if (X(a, b, c) * X(a, b, d) <= 0 && X(c, d, a) * X(c, d, b) <= 0 && !this.fords.some(f => Math.abs(f.s - k) < 6)) this.fords.push({ s: k, x: c[0], z: c[1], level: st.level[i], w: st.w });
    }
  }
  makeRoadHeights() {
    const L = this.L, h = blur(this.P.map(([x, z]) => floor(x, z)), 24, true), gap = (a, b) => { const d = Math.abs(a - b); return Math.min(d, L - d); };
    for (const g of this.gates.slice(1)) for (let i = 0; i < L; i++) h[i] += 13 * Math.exp(-((gap(i, g.s) / 62) ** 2));
    for (const f of this.fords) for (let i = 0; i < L; i++) { const d = gap(i, f.s), c = .13 * (Math.hypot(d, 20) - 20); h[i] = clamp(h[i], f.level - .65 - c, f.level - .65 + c); }
    let y = blur(h, 9, true);
    // no hill on the road is steeper than about 1 in 5
    for (let pass = 0; pass < 3; pass++) { for (let i = 1; i < 2 * L; i++) y[i % L] = clamp(y[i % L], y[(i - 1) % L] - .2, y[(i - 1) % L] + .2); for (let i = 2 * L; i > 0; i--) y[(i - 1) % L] = clamp(y[(i - 1) % L], y[i % L] - .2, y[i % L] + .2); }
    y = blur(y, 4, true);
    for (const [deg, up] of CRESTS) { const s = this.sAt(deg); if (this.fords.some(f => gap(f.s, s) < 40)) continue; for (let i = 0; i < L; i++) y[i] += up * Math.exp(-((gap(i, s) / 9) ** 2)); }
    // the canyon: level ground before it, a long ramp down behind it
    const C = this.canyon, lip = C.s - LEAP.half, far = C.s + LEAP.half, top = y[lip - LEAP.run]; C.top = top;
    for (let i = lip - LEAP.run - 40; i < far + 140; i++) { const flat = i < C.s ? top : top + LEAP.rise * .55 - LEAP.drop - .11 * clamp(i - far, 0, 72), k = i < C.s ? smooth(lip - LEAP.run - 40, lip - LEAP.run, i) : 1 - smooth(far + 72, far + 140, i); y[i] = lerp(y[i], flat, k); }
    // ramps. Each has a wooden deck with a clean edge; the earth under it ends a little earlier.
    this.calm = new Float32Array(L); this.jumps = [...RAMPS.map(([deg, rise, run]) => ({ s: this.sAt(deg), rise, run })), { s: lip, rise: LEAP.rise, run: LEAP.run, canyon: true }].sort((a, b) => a.s - b.s);
    for (const j of this.jumps) {
      const [x, z] = this.P[j.s], b = this.P[j.s - 6], n = Math.hypot(x - b[0], z - b[1]); j.x = x; j.z = z; j.tx = (x - b[0]) / n; j.tz = (z - b[1]) / n; j.y0 = y[j.s - j.run]; j.m = clamp((y[j.s] - j.y0) / j.run, -.08, .08); j.y1 = j.y0 + j.m * j.run + j.rise;
      for (let i = j.s - j.run; i <= j.s; i++) { const u = (i - j.s) / j.run + 1; y[i] = j.y0 + j.m * j.run * u + j.rise * u * u * (1 - smooth(-5, -1, i - j.s)) - .22 * smooth(0, .3, u); }
      for (let i = j.s - j.run - 14; i < j.s + 30; i++) this.calm[i] = Math.max(this.calm[i], smooth(j.s - j.run - 14, j.s - j.run - 2, i) * (1 - smooth(j.s + 4, j.s + 30, i)));
    }
    this.Y = y;
    // corners lean inward a little
    this.bank = blur(Float32Array.from(this.curve, (c, i) => clamp(c * 5, -.09, .09) * (1 - this.calm[i])), 4, true);
  }

  // the way around each trouble, and how sharply that bends
  makeLanes() {
    const L = this.L, l = new Float32Array(L); for (const { lane } of Object.values(TROUBLE)) for (let k = 1; k < lane.length; k++) for (let [a, u] = lane[k - 1], [b, v] = lane[k], i = a; i <= b; i++) l[i] = lerp(u, v, smooth(a, b, i));
    this.lane = blur(l, 3, true); this.bend = this.curve.map((c, i) => c + (this.lane[(i + 4) % L] - 2 * this.lane[i] + this.lane[(i - 4 + L) % L]) / 16);
  }
  makeLand() {
    const H = this.H = new Float32Array(N * N), D = this.D = new Float32Array(N * N).fill(99), S = this.S = new Int32Array(N * N).fill(-1);
    const F = new Float32Array(N * N).fill(99), FL = new Float32Array(N * N), W = this.W = new Float32Array(N * N).fill(-99), M = this.M = new Float32Array(N * N);
    // signed distance to the road (positive is to the right of travel), and which metre of road is nearest
    const R = 15;
    for (let i = 0; i < this.L; i++) {
      const [x, z] = this.P[i], [tx, tz] = this.T[i], cx = Math.round((x + HALF) / CELL), cz = Math.round((z + HALF) / CELL);
      for (let b = cz - R; b <= cz + R; b++) for (let a = cx - R; a <= cx + R; a++) {
        const k = b * N + a, dx = a * CELL - HALF - x, dz = b * CELL - HALF - z, along = dx * tx + dz * tz, side = dz * tx - dx * tz;
        const d = Math.hypot(side, Math.max(0, Math.abs(along) - .6));
        if (d < Math.abs(D[k])) { D[k] = side < 0 ? -d : d; S[k] = i; }
      }
    }
    const G = this.G = new Float32Array(N * N).fill(99), GL = new Float32Array(N * N); // distance to the middle of the canyon
    for (const st of this.streams) st.p.forEach(([x, z], i) => {
      const cx = Math.round((x + HALF) / CELL), cz = Math.round((z + HALF) / CELL);
      for (let b = cz - 22; b <= cz + 22; b++) for (let a = cx - 22; a <= cx + 22; a++) { const k = b * N + a, d = Math.hypot(a * CELL - HALF - x, b * CELL - HALF - z) - st.w; if (st.canyon) { if (d + st.w < G[k]) { G[k] = d + st.w; GL[k] = st.level[i]; } } else if (d < F[k]) { F[k] = d; FL[k] = st.level[i]; } }
    });
    for (const p of this.ponds) { const c = v => Math.round((v + HALF) / CELL), q = 34; for (let b = c(p.z) - q; b <= c(p.z) + q; b++) for (let a = c(p.x) - q; a <= c(p.x) + q; a++) { if (a < 0 || b < 0 || a >= N || b >= N) continue; const k = b * N + a, x = a * CELL - HALF, z = b * CELL - HALF, d = Math.hypot(x - p.x, z - p.z) - p.r + 3 * noise(x / 14, z / 14, 5); if (d < F[k]) { F[k] = d; FL[k] = p.level; } } }

    for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) {
      const k = b * N + a, x = a * CELL - HALF, z = b * CELL - HALF, m = M[k] = mountain(x, z);
      let h = floor(x, z) + .55 * noise(x / 9, z / 9, 31) + .3 * noise(x / 4.6, z / 4.6, 32);
      if (m > 0) h += m * (62 + 30 * noise(x / 120, z / 120, 41) + 34 * (1 - Math.abs(noise(x / 62 + .5 * noise(x / 40, z / 40, 45), z / 62, 42)) * 1.6) * m + 7 * noise(x / 13, z / 13, 43) + 3 * noise(x / 6, z / 6, 44));
      const f = F[k];
      if (f < 40) { // banks, then the bed
        const bank = FL[k] + .55 + .5 * noise(x / 7, z / 7, 51) * smooth(0, 6, f);
        h = lerp(bank, h, smooth(1, 38, f) * (m > .3 ? 1 : 1));
        if (f < 1.6) h = lerp(FL[k] - 1 - .25 * noise(x / 5, z / 5, 52), h, smooth(-2.4, 1.6, f));
        if (f < 4) W[k] = FL[k];
      }
      let d = Math.abs(D[k]);
      if (d < 30) {
        const s = S[k]; for (const { pad } of Object.values(TROUBLE)) if (pad && s > pad[0] - 9 && s < pad[1] + 9) d = lerp(d, Math.min(d, 6), smooth(pad[0] - 9, pad[0], s) * (1 - smooth(pad[1], pad[1] + 9, s)) * smooth(pad[2] - 9, pad[2], D[k]) * (1 - smooth(pad[3], pad[3] + 9, D[k]))); // room to go around
        const lane = this.Y[s] - clamp(D[k], -ROAD_W, ROAD_W) * this.bank[s] - .12 * smooth(3, 6.5, d) + .05 * noise(x / 5, z / 5, 61) + (1 - smooth(4.5, 7.5, d)) * (1 - this.calm[s]) * (ROUGH.roll * noise(x / 8, z / 8, 62) + ROUGH.dip * noise(x / 4.2, z / 4.2, 63));
        h = lerp(lane, h, smooth(ROAD_W + .8, lerp(25, 13.5, m), d));
      }
      // the canyon: straight walls, a rocky floor and the river. It closes where the mountains begin.
      const g = G[k] + (d > 9 ? 2.2 * noise(x / 11, z / 11, 81) * smooth(9, 16, d) : 0); if (g < LEAP.half + 2.6) {
        const w = this.canyon.st.w, low = lerp(GL[k] - 1, GL[k] + .7 + .8 * noise(x / 5, z / 5, 82), smooth(w - 1.5, w + 2.5, g)) + 5 * smooth(8.4, 11, g) * (.6 + .5 * noise(x / 6, z / 6, 83));
        h = lerp(lerp(low, h, smooth(LEAP.half - .4, LEAP.half + 2.6, g)), h, smooth(.25, .75, m)); if (g < w + 2 && m < .5) W[k] = GL[k];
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
  safeSpot(s, fell) { s = ((s % this.L) + this.L) % this.L; const c = this.canyon; if (fell || (s > c.s - LEAP.half - 1 && s < c.s + 40)) return c.s + 40; for (const j of this.jumps) { const back = j.canyon ? 95 : 50; if (s > j.s - back && s < j.s + 3) return j.s - back; } for (const b of this.blocks) if (s > b - 16 && s < b + 9) s = b + 9; return s; }
  makeNormals() {
    const { H } = this, X = this.NX = new Float32Array(N * N), Z = this.NZ = new Float32Array(N * N), Y = this.NY = new Float32Array(N * N);
    for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) {
      const k = b * N + a, dx = (H[b * N + Math.min(a + 1, N - 1)] - H[b * N + Math.max(a - 1, 0)]) / (2 * CELL), dz = (H[Math.min(b + 1, N - 1) * N + a] - H[Math.max(b - 1, 0) * N + a]) / (2 * CELL), n = 1 / Math.hypot(dx, 1, dz);
      X[k] = -dx * n; Y[k] = n; Z[k] = -dz * n;
    }
  }

  // Everything that lies in the way. solids: circles to crash into. fires: { x, y, z, w, h, hot, smoke }. A hot one burns a car that touches it.
  makeTrouble() {
    const T = TROUBLE, at = (s, d, up = 0) => { const p = this.spot(s, d); return { x: p.x, y: this.land(p.x, p.z) + up, z: p.z, a: p.a }; };
    this.solids = []; this.fires = []; this.logs = []; this.blocks = [];
    this.slicks = T.oil.pools.map(([s, d, r]) => ({ ...at(s, d), r }));
    this.drums = [[140, -7.4], [151, -7.9], [152.5, -7]].map(([s, d], i) => ({ ...at(s, d), turn: i * 1.9, lies: i < 2 })); for (const d of this.drums) this.solids.push({ x: d.x, z: d.z, r: .42, y: d.y + .8, tree: true });
    // a trunk from a to b
    const log = (a, b, kind, size, r, burn) => { this.logs.push({ a, b, kind, size, burn }); const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / (r * 1.1)); for (let i = 0; i <= n; i++) { const t = i / n; this.solids.push({ x: lerp(a.x, b.x, t), z: lerp(a.z, b.z, t), r: r * (1 - t * .45), y: lerp(a.y, b.y, t) + r, tree: true }); } };
    log(at(T.tree.s, 6.3, .55), at(T.tree.s + 2, -9, 1.2), 1, 2, .66, false); this.blocks.push(T.tree.s);
    for (const [s, e] of T.fire.logs) { const a = at(s - 2, e * 10.5, .3), b = at(s + 1, e * -.1, .35); log(a, b, 2, 1.25, .4, true); this.blocks.push(s); for (let i = 0; i < 6; i++) { const t = .12 + i * .165; this.fires.push({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t), w: 1.05 - i * .06, h: 2.9 - i * .24, hot: 1.3, smoke: i === 1 }); } }
    for (const [s] of T.rocks.stones) this.blocks.push(s);
    // the truck: the cab stands across the middle of the road, the trailer lies on its side beside it
    const s = T.truck.s, cab = at(s - 1, 1.9), [tx, tz] = this.T[s], c = Math.cos(.22), n = Math.sin(.22), fx = tx * c - tz * n, fz = tx * n + tz * c, h0 = at(s, 4.5), rx = -fz, rz = fx, end = this.land(h0.x + rx * 12, h0.z + rz * 12), o = { x: h0.x + rx * 6 - fx * 1.2, z: h0.z + rz * 6 - fz * 1.2, y: (h0.y + end) / 2 + 1.22 };
    this.truck = { cab: { ...cab, a: cab.a + Math.PI - .42 }, box: { ...o, f: [fx, 0, fz], r: [rx, (end - h0.y) / 12, rz] } }; this.blocks.push(s);
    for (let i = -5.4; i <= 5.5; i += .9) this.solids.push({ x: o.x + rx * i + fx * 2.5, z: o.z + rz * i + fz * 2.5, r: 1.42, y: o.y + 1.3, tree: true }); for (let i = 3; i < 5.6; i += .8) this.solids.push({ x: o.x + rx * i + fx * .7, z: o.z + rz * i + fz * .7, r: .7, y: o.y + 1, tree: true });
    const ca = this.truck.cab.a; for (let i = -2.4; i <= 2.5; i += .8) this.solids.push({ x: cab.x + Math.sin(ca) * i, z: cab.z + Math.cos(ca) * i, r: 1.15, y: cab.y + 2.8, tree: true });
    const flame = (x, z, y, w, h, hot, smoke) => this.fires.push({ x, z, y: this.land(x, z) + y, w, h, hot, smoke }); flame(cab.x + Math.sin(ca) * 1.9, cab.z + Math.cos(ca) * 1.9, 1.5, 1.15, 3.2, 2.1, true); flame(cab.x - Math.sin(ca) * .6, cab.z - Math.cos(ca) * .6, 2.6, 1.1, 2.8, 0, true); for (const [i, w] of [[-4.6, 1.3], [-2.2, 1.5], [.6, 1.35], [3.2, 1]]) flame(o.x + rx * i + fx * 2.4, o.z + rz * i + fz * 2.4, 2.1, w, w * 2.6, 0, i < 1);
    // the building site
    const Q = T.works, dig = this.digger = at(...Q.digger), rol = this.roller = at(...Q.roller); dig.a += .5; rol.a += Math.PI + .12; this.heaps = Q.heaps.map(([s, d, r]) => ({ ...at(s, d), r })); this.blocks.push(Q.digger[0], Q.roller[0]);
    for (const [m, r, l] of [[dig, 1.5, [-.7, 0, .7]], [rol, 1.05, [-1.6, -.8, 0, .8, 1.6]]]) for (const i of l) this.solids.push({ x: m.x + Math.sin(m.a) * i, z: m.z + Math.cos(m.a) * i, r, y: m.y + 2.6, tree: true }); for (const h of this.heaps) this.solids.push({ x: h.x, z: h.z, r: h.r * .8, y: h.y + 1.1, tree: false });
    this.cones = Q.cones.map(([s, d]) => { const c = at(s, d); return { x: c.x, y: c.y, z: c.z, home: [c.x, c.y, c.z], v: [0, 0, 0], tip: 0, axis: 0, down: 0 }; }); this.conesAt = at(Q.s, 0);
    this.oily = new Uint8Array(N * N); for (const q of this.slicks) for (let i = -q.r - 3; i <= q.r + 3; i++) for (let j = -q.r - 3; j <= q.r + 3; j++) this.oily[this.cell(q.x + i, q.z + j)] = 1;
  }
  // 0 to 1: how oily the ground is
  oil(x, z) { if (!this.oily[this.cell(x, z)]) return 0; let v = 0; for (const q of this.slicks) v = Math.max(v, 1 - smooth(q.r * .8, q.r, Math.hypot(x - q.x, z - q.z))); return v; }
  // A car at p, facing (fx, fz), half as wide as hw and as long as hl, moving with v. Sends the cones it touches flying and says how many.
  bowl(p, fx, fz, hw, hl, v) {
    if (Math.abs(p.x - this.conesAt.x) > 45 || Math.abs(p.z - this.conesAt.z) > 45) return 0; let n = 0;
    for (const c of this.cones) { if (c.down > 0) continue; const dx = c.x - p.x, dz = c.z - p.z, l = dx * fx + dz * fz, s = dx * fz - dz * fx; if (Math.abs(l) > hl + .2 || Math.abs(s) > hw + .2 || p.y - c.y > 1.9) continue; const k = .75 + Math.random() * .4, side = (Math.sign(s) || 1) * (1 + Math.random() * 3); c.down = 13; c.v = [v.x * k + fz * side, 1.5 + Math.hypot(v.x, v.z) * (.08 + Math.random() * .12), v.z * k - fx * side]; c.axis = Math.atan2(v.x, v.z); n++; }
    return n;
  }
  // knocked cones tumble, lie still, and stand up again for whoever comes next
  rollCones(dt) {
    for (const c of this.cones) { if (c.down <= 0) continue; c.down -= dt; if (c.down <= 0) { [c.x, c.y, c.z] = c.home; c.tip = 0; c.down = 0; continue; } const v = c.v; v[1] -= 10 * dt; c.x += v[0] * dt; c.y += v[1] * dt; c.z += v[2] * dt; const sp = Math.hypot(v[0], v[2]), h = this.land(c.x, c.z) + .14; if (sp > .6) c.tip += sp * dt * 1.6; else c.tip += (Math.round(c.tip / Math.PI - .5) * Math.PI + Math.PI / 2 - c.tip) * Math.min(1, dt * 8); if (c.y < h) { c.y = h; v[1] = Math.abs(v[1]) * .35; const k = Math.max(0, 1 - dt * 5) * .96; v[0] *= k; v[2] *= k; } }
  }
  // is this in the flames?
  burns(p) { return this.fires.some(f => f.hot && Math.abs(f.x - p.x) < 4 && Math.hypot(f.x - p.x, f.z - p.z) < f.hot + .7 && p.y < f.y + 2.5); }

  /* ---- questions the cars ask ---- */
  // the same two triangles per square that get drawn, so wheels touch what you see
  height(x, z, y) { return Math.max(this.land(x, z), this.deck(x, z, y)); }
  land(x, z) {
    const fx = clamp((x + HALF) / CELL, 0, N - 1.001), fz = clamp((z + HALF) / CELL, 0, N - 1.001), a = fx | 0, b = fz | 0, u = fx - a, v = fz - b, k = b * N + a, H = this.H;
    return u + v < 1 ? H[k] + u * (H[k + 1] - H[k]) + v * (H[k + N] - H[k]) : H[k + N + 1] + (1 - u) * (H[k + N] - H[k + N + 1]) + (1 - v) * (H[k + 1] - H[k + N + 1]);
  }
  // what a wheel rolls on: the land, plus the small bumps of a dirt road
  ground(x, z, y) { const c = this.cell(x, z), d = Math.abs(this.D[c]), h = this.land(x, z), k = this.deck(x, z, y); if (k > h) return k; return h + (d > 7.5 ? 0 : ROUGH.fine * (1 - this.calm[this.S[c]]) * (1 - smooth(5, 7.5, d)) * (Math.sin(x * 1.9 + Math.sin(z * 1.1) * 1.4) * Math.sin(z * 2.1 + Math.sin(x * .9) * 1.3) + .5 * Math.sin(x * 3.7 - z * 2.9))); }
  normal(x, z, out, y) {
    const e = this.deck(x, z, y); if (e > -1e8 && e >= this.land(x, z)) { const j = this.jumps[this.J[this.cell(x, z)] - 1], q = ((x - j.x) * j.tx + (z - j.z) * j.tz) / j.run + 1, g = j.m + 2 * j.rise * q / j.run; out.set(-j.tx * g, 1, -j.tz * g); return out.normalize(); }
    const fx = clamp((x + HALF) / CELL, 0, N - 1.001), fz = clamp((z + HALF) / CELL, 0, N - 1.001), a = fx | 0, b = fz | 0, u = fx - a, v = fz - b, k = b * N + a;
    const w = (A) => (A[k] * (1 - u) + A[k + 1] * u) * (1 - v) + (A[k + N] * (1 - u) + A[k + N + 1] * u) * v;
    out.set(w(this.NX), w(this.NY), w(this.NZ)); return out.normalize();
  }
  cell(x, z) { return clamp(Math.round((z + HALF) / CELL), 0, N - 1) * N + clamp(Math.round((x + HALF) / CELL), 0, N - 1); }
  onRoad(x, z) { return Math.abs(this.D[this.cell(x, z)]) < ROAD_W + .7; }
  water(x, z) { return this.W[this.cell(x, z)]; }
  // nearest metre of road between two gates; `near` keeps the search short
  nearest(x, z, from, to, near = -1) {
    const L = this.L; let best = 1e9, s = from; if (to <= from) to += L;
    const lo = near >= 0 ? Math.max(from, near - 40) : from, hi = near >= 0 ? Math.min(to, near + 60) : to, step = near >= 0 ? 1 : 4;
    for (let i = lo; i <= hi; i += step) { const p = this.P[i % L], d = (p[0] - x) ** 2 + (p[1] - z) ** 2; if (d < best) { best = d; s = i; } }
    return [s, Math.sqrt(best)];
  }
  grid(i) { const s = (this.L - 9 - Math.floor(i / 2) * 9 - (i % 2) * 3) % this.L, side = i % 2 ? 2.5 : -2.5; return this.spot(s, side); }
  spot(s, side = 0) { s = ((Math.round(s) % this.L) + this.L) % this.L; const [x, z] = this.P[s], [tx, tz] = this.T[s]; return { x: x - tz * side, z: z + tx * side, a: Math.atan2(tx, tz), s }; }

  // not on a sharp crest, where a tree or a stone seen from far away would seem to float
  sits(x, z) { const h = this.height(x, z); let a = 0; for (const [i, j] of [[12, 0], [-12, 0], [0, 12], [0, -12]]) a += this.height(x + i, z + j) / 4; return h - a < 1.6; }
  /* ---- trees and rocks ---- */
  plant() {
    const R = rng(20261229), trees = this.trees = [], rocks = this.rocks = [], n = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; }, normalize() { return this; } };
    // species: 0 aspen, 1 maple, 2 pine, 3 bush. For each valley: how many trees, and which.
    const LOOK = [[.2, [.75, .1, .15]], [.42, [.15, .7, .15]], [.68, [.08, .07, .85]], [.3, [.3, .2, .5]], [.16, [.6, .35, .05]], [.4, [.45, .3, .25]]];
    const F = (x, z) => { let d = 99; for (const s of this.streams) for (let i = 0; i < s.p.length; i += 2) d = Math.min(d, Math.hypot(s.p[i][0] - x, s.p[i][1] - z) - s.w); for (const p of this.ponds) d = Math.min(d, Math.hypot(p.x - x, p.z - z) - p.r - 3); return d; };
    // the way around a trouble stays clear
    const blocked = (x, z, k, r) => { const s = this.S[k]; return s >= 0 && Math.abs(this.lane[s]) > .3 && Math.abs(this.D[k] - this.lane[s]) < 3.5 + r || this.solids.some(o => Math.abs(o.x - x) < 9 && Math.hypot(o.x - x, o.z - z) < o.r + r); };
    for (const [s, d, r] of TROUBLE.rocks.stones) { const p = this.spot(s, d); rocks.push({ x: p.x, z: p.z, s: r, a: s, k: s % 3, t: .5 + d / 20 }); }
    const G = 8.5;
    for (let gz = -HALF + 12; gz < HALF - 12; gz += G) for (let gx = -HALF + 12; gx < HALF - 12; gx += G) {
      const x = gx + (R() - .5) * G * .8, z = gz + (R() - .5) * G * .8, p = R(), q = R(), e = R(), r = Math.hypot(x, z); if (r > 745) continue;
      const k = this.cell(x, z), m = this.M[k], d = Math.abs(this.D[k]); this.normal(x, z, n);
      const v = Math.floor((((Math.atan2(z, x) / DEG) + 390) % 360) / 60), [dense, mix] = LOOK[v], wood = clamp(dense + .75 * fbm(x / 75, z / 75, 2, 71), .02, .8);
      if (m > .12) { if (n.y > .55 && p < .34 && d > 13 && this.G[k] > LEAP.half + 5 && this.sits(x, z)) trees.push({ x, z, k: e < .86 ? 2 : 0, s: .75 + q * .6, t: R() }); continue; }
      if (d < 11 || F(x, z) < 3 || this.G[k] < LEAP.half + 5 || blocked(x, z, k, 4)) continue;
      // more room on the outside of a bend, where people slide wide
      if (d < 21) { const s = this.S[k], c = this.curve[s] * -Math.sign(this.D[k]); if (d < 11 + clamp(c * 520, 0, 8)) continue; }
      if (p < wood) { const k = e < mix[0] ? 0 : e < mix[0] + mix[1] ? 1 : 2; trees.push({ x, z, k, s: .75 + q * .65, t: R() }); }
      else if (p < wood + .1) trees.push({ x, z, k: 3, s: .7 + q * .7, t: R() });
    }
    // rocks: along the road's edge, in the streams, scattered on the land, and heaps in Boulder Bend
    const rock = (x, z, s) => { const k = this.cell(x, z); if (this.G[k] > 7 && this.G[k] < LEAP.half + 4 + s) return; if (Math.abs(this.D[k]) < ROAD_W + 2.2 + s || blocked(x, z, k, s + .5)) return; if (rocks.some(o => Math.hypot(o.x - x, o.z - z) < (o.s + s) * .8)) return; rocks.push({ x, z, s, a: R() * TAU, k: R() * 3 | 0, t: R() }); };
    for (let s = 0; s < this.L; s += 9) { const pass = this.gates.slice(1).some(g => Math.abs(g.s - s) < 60); if (R() < (pass ? .75 : .3)) { const side = (R() < .5 ? -1 : 1) * (ROAD_W + 4 + R() * 6), p = this.spot(s, side); rock(p.x, p.z, .6 + R() * R() * 1.7); } }
    for (const st of this.streams) for (let i = 3; i < st.p.length; i += 5) if (R() < .7) rock(st.p[i][0] + (R() - .5) * st.w * 3, st.p[i][1] + (R() - .5) * st.w * 3, .5 + R() * .9);
    for (let i = 0; i < 620; i++) { const a = R() * TAU, r = 230 + R() * 450, x = Math.cos(a) * r, z = Math.sin(a) * r, v = Math.floor((a / DEG + 30) % 360 / 60); this.normal(x, z, n); if ((v === 3 || R() < .45) && n.y > .72 && this.sits(x, z)) rock(x, z, .6 + R() * R() * (v === 3 ? 3 : 1.8)); }
    // no tree grows out of a rock
    this.trees = trees.filter(t => !rocks.some(o => Math.abs(o.x - t.x) < 4 && Math.hypot(o.x - t.x, o.z - t.z) < o.s + 1));
    // the burning forest
    let n0 = 0; for (const t of this.trees) { const k = this.cell(t.x, t.z), s = this.S[k], d = Math.abs(this.D[k]); if (s < 1070 || s > 1245 || d > 31) continue; t.burn = true; if (d < 26 && t.k !== 3 && n0 < 20) { n0++; const y = this.land(t.x, t.z); this.fires.push({ x: t.x, y: y + 1.8 * t.s, z: t.z, w: 1.9 * t.s, h: 8 * t.s, hot: 0, smoke: n0 % 2 === 0 }); } }
    // what a car can hit, sorted into 16 m squares
    this.hard = new Map(); const add = o => { const k = (o.x >> 4) + ',' + (o.z >> 4); (this.hard.get(k) || this.hard.set(k, []).get(k)).push(o); }; this.solids.forEach(add);
    for (const t of this.trees) if (t.k !== 3) add({ x: t.x, z: t.z, r: .34 * t.s, y: this.height(t.x, t.z) + 8, tree: true });
    for (const o of rocks) add({ x: o.x, z: o.z, r: o.s * .92, y: this.height(o.x, o.z) + o.s * .75, tree: false });
  }
  around(x, z, f) { const a = Math.floor(x) >> 4, b = Math.floor(z) >> 4; for (let i = a - 1; i <= a + 1; i++) for (let j = b - 1; j <= b + 1; j++) { const l = this.hard.get(i + ',' + j); if (l) for (const o of l) f(o); } }

  /* ---- pictures of the land for the graphics card ---- */
  bake() {
    const { H, NX, NY, NZ, D, W, M } = this, A = this.texA = new Uint8Array(N * N * 4), B = this.texB = new Uint8Array(N * N * 4), sun = SUN, u8 = v => clamp(Math.round(v * 255), 0, 255);
    const shade = new Float32Array(N * N).fill(1), leaf = new Float32Array(N * N), run = Math.hypot(sun[0], sun[2]), sx = sun[0] / run, sz = sun[2] / run, up = sun[1] / run;
    // mountains throw long shadows into the valleys
    for (let b = 0; b < N; b += 2) for (let a = 0; a < N; a += 2) {
      const h = H[b * N + a] + .8; let v = 1;
      for (let d = 6; d < 320; d += 4 + d * .05) { const i = Math.round(a + sx * d / CELL), j = Math.round(b + sz * d / CELL); if (i < 0 || j < 0 || i >= N || j >= N) break; const over = H[j * N + i] - h - up * d; if (over > 0) { v = Math.min(v, 1 - clamp(over / (1 + d * .03), 0, 1)); if (v <= 0) break; } }
      for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) if (a + i < N && b + j < N) shade[(b + j) * N + a + i] = v;
    }
    const soft = new Float32Array(N * N); for (let b = 1; b < N - 1; b++) for (let a = 1; a < N - 1; a++) { let v = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) v += shade[(b + j) * N + a + i]; soft[b * N + a] = v / 9; }
    // fallen leaves and shade under the trees
    const far = new Float32Array(N * N);
    for (const t of this.trees) { if (t.k === 3) continue; const R = 3.4 * t.s, c = (x, z, r, arr, amt) => { const ca = Math.round((x + HALF) / CELL), cb = Math.round((z + HALF) / CELL), q = Math.ceil(r / CELL); for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { const k = (cb + j) * N + ca + i; if (k >= 0 && k < N * N) arr[k] = Math.max(arr[k], amt * (1 - smooth(.3, 1, Math.hypot(i, j) * CELL / r))); } };
      if (t.k < 2) c(t.x, t.z, R * 1.5, leaf, t.k ? 1 : .55); for (let q = 2; q < 14; q += 3) c(t.x - sx * q, t.z - sz * q, R, far, .8); }
    // which side of the road the land far away from it lies on. Without this, a thin false road shows where the two meet.
    for (let b = 0; b < N; b++) { let s = -99; for (let a = 0; a < N; a++) { const k = b * N + a; if (this.S[k] < 0) D[k] = s; else s = D[k] < 0 ? -99 : 99; } }
    for (let k = 0; k < N * N; k++) {
      A[k * 4] = u8(NX[k] * .5 + .5); A[k * 4 + 1] = u8(NZ[k] * .5 + .5); const way = this.lane[this.S[k]] || 0, sg = Math.sign(way), off = way * sg > 4 && D[k] * sg > 5 ? sg * Math.min(D[k] * sg, Math.abs(D[k] - way) + 3.2) : D[k]; A[k * 4 + 2] = u8(off / 32 + .5); // wheels have worn a track around the tree
      A[k * 4 + 3] = u8(soft[k]);
      B[k * 4] = u8(Math.max(1 - smooth(.62, .84, NY[k]), M[k] * .25)); B[k * 4 + 1] = u8(W[k] > -90 ? 1 - smooth(-.2, 1.6, H[k] - W[k]) : 0); B[k * 4 + 2] = u8(leaf[k]); B[k * 4 + 3] = u8(1 - far[k]);
    }
  }
}
// a low afternoon sun
export const SUN = (() => { const v = [.62, .52, -.55], n = Math.hypot(...v); return v.map(q => q / n); })();
