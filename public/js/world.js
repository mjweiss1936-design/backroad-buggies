// The land: heights, the dirt road, streams, trees and rocks. No drawing in here.
//
// The world is a ring of six valleys around a central mountain. Rocky ranges run from
// the middle to the outer wall, and the road's pass is the only way through each one.
// So everybody can roam inside a valley, but must come back to the road six times a lap.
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
  [218, 455], [228, 500], [238, 520], [248, 500], [256, 455], [263, 425], [270, 425],
  [277, 470], [283, 538], [291, 580], [300, 570], [305, 510], [301, 445], [303, 385], [311, 355], [320, 378],
];
// Streams start under the central mountain and end in a pond.
const STREAMS = [
  { w: 3.4, pts: [[50, 250], [54, 310], [52, 370], [57, 430], [55, 490], [58, 550], [60, 600], [59, 640]] },
  { w: 3.2, pts: [[112, 250], [116, 310], [113, 380], [118, 450], [115, 520], [119, 580], [118, 640]] },
  { w: 3.4, pts: [[166, 250], [164, 320], [169, 390], [166, 460], [171, 530], [169, 590], [171, 640]] },
  { w: 3.0, pts: [[240, 250], [236, 320], [241, 390], [237, 460], [240, 525], [237, 590], [239, 640]] },
  { w: 3.8, pts: [[314, 250], [312, 300], [312, 355], [309, 410], [305, 455], [298, 480], [292, 520], [290, 580], [292, 640]] },
];
const POND_R = 25;
// Rollers and crests: [angle, height]. Enough to get four wheels off the ground.
const CRESTS = [[223, 1.7], [232, 1.4], [251, 1.9], [102, 1.3], [160, 1.5], [286, 1.2], [46, 1.3]];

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
    this.makeStreams(); this.makeRoadHeights(); this.makeLand(); this.makeNormals(); this.plant(); this.bake();
  }
  sAt(deg) { let b = 9, s = 0; for (let i = 0; i < this.L; i++) { const [x, z] = this.P[i], d = Math.abs(wrapAngle(Math.atan2(z, x) - deg * DEG)); if (d < b) { b = d; s = i; } } return s; }

  makeStreams() {
    this.streams = STREAMS.map(({ w, pts }) => {
      const p = spline(pts.map(polar), false, 2), lv = blur(p.map(([x, z]) => floor(x, z)), 22, false);
      let v = lv[0] - 1.4; const level = Float32Array.from(p, (_, i) => v = Math.min(v - .012, lv[i] - 1.4));
      return { w, p, level: blur(level, 6, false) };
    });
    this.ponds = this.streams.map(s => { const e = s.p.length - 1; return { x: s.p[e][0], z: s.p[e][1], r: POND_R, level: s.level[e] }; });
    // where the road meets a stream
    this.fords = [];
    for (const st of this.streams) for (let i = 0; i < st.p.length - 1; i++) for (let k = 0; k < this.L; k += 1) {
      const a = st.p[i], b = st.p[i + 1], c = this.P[k], d = this.P[(k + 1) % this.L];
      if (Math.abs(a[0] - c[0]) > 4 || Math.abs(a[1] - c[1]) > 4) continue;
      const X = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
      if (X(a, b, c) * X(a, b, d) <= 0 && X(c, d, a) * X(c, d, b) <= 0 && !this.fords.some(f => Math.abs(f.s - k) < 6)) this.fords.push({ s: k, x: c[0], z: c[1], level: st.level[i], w: st.w });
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
    this.Y = y;
    // corners lean inward a little
    this.bank = blur(Float32Array.from(this.curve, c => clamp(c * 5, -.09, .09)), 8, true);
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
    for (const st of this.streams) st.p.forEach(([x, z], i) => {
      const cx = Math.round((x + HALF) / CELL), cz = Math.round((z + HALF) / CELL);
      for (let b = cz - 22; b <= cz + 22; b++) for (let a = cx - 22; a <= cx + 22; a++) { const k = b * N + a, d = Math.hypot(a * CELL - HALF - x, b * CELL - HALF - z) - st.w; if (d < F[k]) { F[k] = d; FL[k] = st.level[i]; } }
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
      const d = Math.abs(D[k]);
      if (d < 30) {
        const s = S[k], lane = this.Y[s] - clamp(D[k], -ROAD_W, ROAD_W) * this.bank[s] - .12 * smooth(3, 6.5, d) + .05 * noise(x / 5, z / 5, 61) + (1 - smooth(4.5, 7.5, d)) * (ROUGH.roll * noise(x / 8, z / 8, 62) + ROUGH.dip * noise(x / 4.2, z / 4.2, 63));
        h = lerp(lane, h, smooth(ROAD_W + .8, lerp(25, 13.5, m), d));
      }
      H[k] = h;
    }
  }
  makeNormals() {
    const { H } = this, X = this.NX = new Float32Array(N * N), Z = this.NZ = new Float32Array(N * N), Y = this.NY = new Float32Array(N * N);
    for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) {
      const k = b * N + a, dx = (H[b * N + Math.min(a + 1, N - 1)] - H[b * N + Math.max(a - 1, 0)]) / (2 * CELL), dz = (H[Math.min(b + 1, N - 1) * N + a] - H[Math.max(b - 1, 0) * N + a]) / (2 * CELL), n = 1 / Math.hypot(dx, 1, dz);
      X[k] = -dx * n; Y[k] = n; Z[k] = -dz * n;
    }
  }

  /* ---- questions the cars ask ---- */
  // the same two triangles per square that get drawn, so wheels touch what you see
  height(x, z) {
    const fx = clamp((x + HALF) / CELL, 0, N - 1.001), fz = clamp((z + HALF) / CELL, 0, N - 1.001), a = fx | 0, b = fz | 0, u = fx - a, v = fz - b, k = b * N + a, H = this.H;
    return u + v < 1 ? H[k] + u * (H[k + 1] - H[k]) + v * (H[k + N] - H[k]) : H[k + N + 1] + (1 - u) * (H[k + N] - H[k + N + 1]) + (1 - v) * (H[k + 1] - H[k + N + 1]);
  }
  // what a wheel rolls on: the land, plus the small bumps of a dirt road
  ground(x, z) { const d = Math.abs(this.D[this.cell(x, z)]); return this.height(x, z) + (d > 7.5 ? 0 : ROUGH.fine * (1 - smooth(5, 7.5, d)) * (Math.sin(x * 1.9 + Math.sin(z * 1.1) * 1.4) * Math.sin(z * 2.1 + Math.sin(x * .9) * 1.3) + .5 * Math.sin(x * 3.7 - z * 2.9))); }
  normal(x, z, out) {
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
    const G = 8.5;
    for (let gz = -HALF + 12; gz < HALF - 12; gz += G) for (let gx = -HALF + 12; gx < HALF - 12; gx += G) {
      const x = gx + (R() - .5) * G * .8, z = gz + (R() - .5) * G * .8, p = R(), q = R(), e = R(), r = Math.hypot(x, z); if (r > 745) continue;
      const k = this.cell(x, z), m = this.M[k], d = Math.abs(this.D[k]); this.normal(x, z, n);
      const v = Math.floor((((Math.atan2(z, x) / DEG) + 390) % 360) / 60), [dense, mix] = LOOK[v], wood = clamp(dense + .75 * fbm(x / 75, z / 75, 2, 71), .02, .8);
      if (m > .12) { if (n.y > .55 && p < .34 && d > 13 && this.sits(x, z)) trees.push({ x, z, k: e < .86 ? 2 : 0, s: .75 + q * .6, t: R() }); continue; }
      if (d < 11 || F(x, z) < 3) continue;
      // more room on the outside of a bend, where people slide wide
      if (d < 21) { const s = this.S[k], c = this.curve[s] * -Math.sign(this.D[k]); if (d < 11 + clamp(c * 520, 0, 8)) continue; }
      if (p < wood) { const k = e < mix[0] ? 0 : e < mix[0] + mix[1] ? 1 : 2; trees.push({ x, z, k, s: .75 + q * .65, t: R() }); }
      else if (p < wood + .1) trees.push({ x, z, k: 3, s: .7 + q * .7, t: R() });
    }
    // rocks: along the road's edge, in the streams, scattered on the land, and heaps in Boulder Bend
    const rock = (x, z, s) => { const k = this.cell(x, z); if (Math.abs(this.D[k]) < ROAD_W + 2.2 + s) return; if (rocks.some(o => Math.hypot(o.x - x, o.z - z) < (o.s + s) * .8)) return; rocks.push({ x, z, s, a: R() * TAU, k: R() * 3 | 0, t: R() }); };
    for (let s = 0; s < this.L; s += 9) { const pass = this.gates.slice(1).some(g => Math.abs(g.s - s) < 60); if (R() < (pass ? .75 : .3)) { const side = (R() < .5 ? -1 : 1) * (ROAD_W + 4 + R() * 6), p = this.spot(s, side); rock(p.x, p.z, .6 + R() * R() * 1.7); } }
    for (const st of this.streams) for (let i = 3; i < st.p.length; i += 5) if (R() < .7) rock(st.p[i][0] + (R() - .5) * st.w * 3, st.p[i][1] + (R() - .5) * st.w * 3, .5 + R() * .9);
    for (let i = 0; i < 620; i++) { const a = R() * TAU, r = 230 + R() * 450, x = Math.cos(a) * r, z = Math.sin(a) * r, v = Math.floor((a / DEG + 30) % 360 / 60); this.normal(x, z, n); if ((v === 3 || R() < .45) && n.y > .72 && this.sits(x, z)) rock(x, z, .6 + R() * R() * (v === 3 ? 3 : 1.8)); }
    // no tree grows out of a rock
    this.trees = trees.filter(t => !rocks.some(o => Math.abs(o.x - t.x) < 4 && Math.hypot(o.x - t.x, o.z - t.z) < o.s + 1));
    // what a car can hit, sorted into 16 m squares
    this.hard = new Map(); const add = o => { const k = (o.x >> 4) + ',' + (o.z >> 4); (this.hard.get(k) || this.hard.set(k, []).get(k)).push(o); };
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
    for (let k = 0; k < N * N; k++) {
      A[k * 4] = u8(NX[k] * .5 + .5); A[k * 4 + 1] = u8(NZ[k] * .5 + .5); A[k * 4 + 2] = u8(D[k] / 32 + .5); A[k * 4 + 3] = u8(soft[k]);
      B[k * 4] = u8(Math.max(1 - smooth(.62, .84, NY[k]), M[k] * .25)); B[k * 4 + 1] = u8(W[k] > -90 ? 1 - smooth(-.2, 1.6, H[k] - W[k]) : 0); B[k * 4 + 2] = u8(leaf[k]); B[k * 4 + 3] = u8(1 - far[k]);
    }
  }
}
// a low afternoon sun
export const SUN = (() => { const v = [.62, .52, -.55], n = Math.hypot(...v); return v.map(q => q / n); })();
