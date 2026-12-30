// Small maths used everywhere. Everything here gives the same answer on every phone,
// because each phone builds the same world for itself.
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;
export const wrapAngle = a => { a = (a + Math.PI) % TAU; return (a < 0 ? a + TAU : a) - Math.PI; };

export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const hash = (x, y, s) => {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
};
// smooth random hills, about -1..1
const GX = [1, .7071, 0, -.7071, -1, -.7071, 0, .7071, .9239, .3827, -.3827, -.9239, -.9239, -.3827, .3827, .9239], GY = [0, .7071, 1, .7071, 0, -.7071, -1, -.7071, .3827, .9239, .9239, .3827, -.3827, -.9239, -.9239, -.3827];
const grad = (x, y, s, dx, dy) => { const g = hash(x, y, s) * 16 | 0; return GX[g] * dx + GY[g] * dy; };
export function noise(x, y, s = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  const a = grad(ix, iy, s, fx, fy), b = grad(ix + 1, iy, s, fx - 1, fy), c = grad(ix, iy + 1, s, fx, fy - 1), d = grad(ix + 1, iy + 1, s, fx - 1, fy - 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.55;
}
export function fbm(x, y, oct, s = 0) {
  let a = .5, v = 0;
  for (let i = 0; i < oct; i++) { v += a * noise(x, y, s + i * 17); const t = x * 1.62 - y * 1.22 + 11.3; y = x * 1.22 + y * 1.62 - 7.7; x = t; a *= .5; }
  return v;
}
export const clock = ms => {
  if (ms == null) return '–';
  const t = Math.max(0, Math.round(ms / 10)), m = Math.floor(t / 6000), s = Math.floor(t / 100) % 60;
  return `${m}:${String(s).padStart(2, '0')}.${String(t % 100).padStart(2, '0')}`;
};
export const place = n => n + (n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th');
