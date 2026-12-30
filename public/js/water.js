// Streams and ponds. The water knows how deep it is, bends the light, and mirrors the trees and mountains.
// The mirror is cheap: instead of drawing the world twice, each water pixel feels its way across a small
// map of how high and what colour everything is.
import * as THREE from 'three';
import { N, CELL, HALF, SIZE, SUN } from './world.js';
import { MAP } from './maps.js';
import { detail, uT, SKYCOL } from './look.js';
import { maps } from './land.js';
import { rng, clamp, lerp } from './util.js';

const S = `vec3(${SUN.map(n => n.toFixed(4)).join(',')})`, M = 512, LOW = -8, SPAN = 210;

// Waves that tile. Red, green: which way the surface leans. Blue: height. Alpha: a net of bright lines, for foam and for light on the bed.
let waves;
export function ripples() {
  if (waves) return waves; const n = 256, d = new Uint8Array(n * n * 4), R = rng(12), W = []; for (let i = 0; i < 26; i++) { const k = 2 + R() * R() * 22, a = R() * 6.283; W.push([Math.round(Math.cos(a) * k), Math.round(Math.sin(a) * k), R() * 6.283, 1 / (k + 3)]); }
  const c = 9, P = Array.from({ length: c * c }, () => [R(), R()]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let h = 0, sx = 0, sy = 0; for (const [a, b, p, m] of W) { const t = (a * x + b * y) / n * 6.283 + p, e = Math.exp(Math.sin(t) - 1) * m; h += e; const q = e * Math.cos(t); sx += q * a; sy += q * b; }
    const u = x / n * c, v = y / n * c, iu = u | 0, iv = v | 0; let f1 = 9, f2 = 9; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = P[((iv + j + c) % c) * c + (iu + i + c) % c], e = Math.hypot(iu + i + q[0] - u, iv + j + q[1] - v); if (e < f1) { f2 = f1; f1 = e; } else if (e < f2) f2 = e; }
    const k = (y * n + x) * 4; d[k] = clamp(128 + sx * 42, 0, 255); d[k + 1] = clamp(128 + sy * 42, 0, 255); d[k + 2] = clamp(h * 120, 0, 255); d[k + 3] = clamp((1 - (f2 - f1) * 1.9) * 255, 0, 255);
  }
  waves = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); Object.assign(waves, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 4, needsUpdate: true }); return waves;
}

/* ---- the mirror ---- */
export const mirrorMap = w => w.mirror ||= Object.assign(new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RGBAFormat), { needsUpdate: true });
// called when the trees stand: colour and height of whatever is on top, every 3 metres, with ever coarser copies
const GROUND = MAP.id === 'autumn' ? [[.67, .62], [.55, .57], [.31, .52]] : [0, 1, 2].map(c => ['g', 'r'].map(k => ((MAP.land[k + 1][c] + MAP.land[k + 2][c]) / 2) ** (1 / 2.2)));
export function fillMirror(w) {
  const d = new Uint8Array(M * M * 4), cell = SIZE / M, code = h => clamp(Math.round((h - LOW) / SPAN * 255), 0, 255);
  for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const x = (i + .5) * cell - HALF, z = (j + .5) * cell - HALF, k = w.cell(x, z) * 4, rock = clamp((w.texB[k] / 255 - .25) * 3, 0, 1), sun = w.texA[k + 3] / 255, lit = .5 + .5 * sun, o = (j * M + i) * 4; GROUND.forEach(([g, r], c) => { d[o + c] = lerp(g, r, rock) * lit * (c === 2 ? 1.08 - .08 * sun : 1) * 255; }); d[o + 3] = code(w.height(x, z)); }
  const c = new THREE.Color(); for (const t of w.trees) { if (t.k === 3) continue; const r = [1.9, 3, 2][t.k] * t.s, top = w.height(t.x, t.z) + [9.6, 8.2, 9.4][t.k] * t.s, q = Math.ceil(r / cell), a = Math.floor((t.x + HALF) / cell), b = Math.floor((t.z + HALF) / cell), sun = w.texA[w.cell(t.x, t.z) * 4 + 3] / 255; c.copy(t.c).convertLinearToSRGB(); for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) { if (a + i < 0 || b + j < 0 || a + i >= M || b + j >= M) continue; const e = Math.hypot((a + i + .5) * cell - HALF - t.x, (b + j + .5) * cell - HALF - t.z); if (e > r + .9) continue; const o = ((b + j) * M + a + i) * 4, h = code(top - e / r * 2.6 * t.s); if (h <= d[o + 3]) continue; const l = (.52 + .42 * sun) * 255; d[o] = c.r * l; d[o + 1] = c.g * l; d[o + 2] = c.b * l; d[o + 3] = h; } }
  for (const o of w.houses) { const R = Math.hypot(o.hw, o.hd), h = code(o.y), q = c.set(MAP.walls[Math.floor(o.t * 97) % MAP.walls.length]).convertLinearToSRGB(); for (let x = o.x - R; x <= o.x + R; x += cell) for (let z = o.z - R; z <= o.z + R; z += cell) { if (w.into(o, x, z) > .8) continue; const k = (Math.floor((z + HALF) / cell) * M + Math.floor((x + HALF) / cell)) * 4; d[k] = q.r * 215; d[k + 1] = q.g * 215; d[k + 2] = q.b * 215; d[k + 3] = h; } }
  const mips = [{ data: d, width: M, height: M }]; for (let n = M / 2; n >= 1; n /= 2) { const s = mips[mips.length - 1], p = s.data, m = s.width, o = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let hi = 0, sum = 0, wt = 0; const C = [0, 0, 0]; const four = [(j * 2 * m + i * 2) * 4, (j * 2 * m + i * 2 + 1) * 4, ((j * 2 + 1) * m + i * 2) * 4, ((j * 2 + 1) * m + i * 2 + 1) * 4], lo = Math.min(...four.map(k => p[k + 3])); for (const k of four) { const h = p[k + 3], q = Math.exp(Math.min(9, (h - lo) * .55)); hi = Math.max(hi, h); sum += h / 4; wt += q; for (let c = 0; c < 3; c++) C[c] += p[k + c] * q; } const k = (j * n + i) * 4; for (let c = 0; c < 3; c++) o[k + c] = C[c] / wt; o[k + 3] = lerp(sum, hi, .72); } mips.push({ data: o, width: n, height: n }); }
  const t = mirrorMap(w); t.dispose(); t.image = mips[0]; t.mipmaps = mips; t.generateMipmaps = false; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
}
// needs air() and SKYCOL. What you see from p along d.
export const MIRROR = `
uniform sampler2D tM;
vec3 mirror(vec3 p, vec3 d, int steps) {
  d.y = max(d.y, .015); d = normalize(d); vec3 sky = skyCol(d); if (d.y > .75) return sky; float t = 2.5, left = 1.; vec3 sum = vec3(0.);
  for (int i = 0; i < steps; i++) {
    vec3 q = p + d * t; float go = 1.8 + t * .15; vec4 m = textureLod(tM, (q.xz + ${HALF.toFixed(1)}) / ${SIZE.toFixed(1)}, max(0., log2(go / 3.))); float over = m.a * ${SPAN.toFixed(1)} + ${LOW.toFixed(1)} - q.y;
    float k = smoothstep(-.3, 1.5, over - 1.7 * (1. - smoothstep(6., 32., t))) * left; if (k > .004) { sum += air(m.rgb * (.86 + .14 * clamp(over * .3, 0., 1.)), d * t, p.y) * k; left -= k; if (left < .06) break; } t += go;
  }
  return sum + sky * left;
}`;

/* ---- rings where wheels go through ---- */
const RINGS = 8, ring = { value: Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, -99, 0)) }; let turn = 0;
export const splashRing = (x, z, s) => { ring.value[turn = (turn + 1) % RINGS].set(x, z, uT.value, s); };

// the flat shapes of streams and ponds
function sheets(w, add, i) {
  for (const st of w.streams) { let last = null, run = 0; for (let k = 0; k < st.p.length - 5; k++) { const [x, z] = st.p[k], a = st.p[Math.max(0, k - 2)], b = st.p[k + 2]; let tx = b[0] - a[0], tz = b[1] - a[1]; const n = Math.hypot(tx, tz); tx /= n; tz /= n; run += 2; const row = []; for (const s of [-1, -.5, 0, .5, 1]) { const o = s * (st.w + 3.2); row.push(add(x - tz * o, st.level[k], z + tx * o, o, run, 1)); } if (last) for (let j = 0; j < 4; j++) i.push(last[j], row[j], last[j + 1], last[j + 1], row[j], row[j + 1]); last = row; } }
  for (const q of w.ponds) { const c = add(q.x, q.level - .01, q.z, 0, 0, 0), ring = []; for (let k = 0; k < 28; k++) { const t = k / 28 * Math.PI * 2, r = q.r + 6; ring.push(add(q.x + Math.cos(t) * r, q.level - .01, q.z + Math.sin(t) * r, Math.cos(t) * r, Math.sin(t) * r, 0)); } ring.forEach((a, k) => i.push(c, ring[(k + 1) % 28], a)); }
}
// Rivers and pools of lava: a dark crust that drifts, with fire in the cracks.
function lava(w, scene) {
  const l = { streams: w.streams.filter(s => s.lava), ponds: w.ponds.filter(s => s.lava) }; if (!l.streams.length) return; const p = [], f = [], i = []; sheets(l, (x, y, z, u, v, e) => { p.push(x, y, z); f.push(u, v, e); return p.length / 3 - 1; }, i);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('flow', new THREE.Float32BufferAttribute(f, 3)); g.setIndex(i);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ fog: true, side: THREE.DoubleSide, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), tN: { value: detail() }, tW: { value: ripples() }, uT }, vertexShader: 'attribute vec3 flow; varying vec3 vF;\n#include <fog_pars_vertex>\nvoid main(){ vF = flow; vec4 mvPosition = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}', fragmentShader: `uniform sampler2D tN, tW; uniform float uT; varying vec3 vF;
#include <fog_pars_fragment>
void main(){ vec2 q = vF.xy + vec2(0., -uT * .8) * vF.z + (1. - vF.z) * vec2(sin(uT * .07), cos(uT * .09)) * 2.; vec4 n = texture2D(tN, q * .021), k = texture2D(tN, q * .075 + n.rg * .2); float crack = texture2D(tW, q * .035 + n.rg * .09).a, fine = texture2D(tW, q * .11 + k.rg * .06).a; float heat = smoothstep(.5, .95, crack) * .8 + smoothstep(.7, 1., fine) * .3 + smoothstep(.56, .74, n.r * .6 + k.r * .4) * .85; heat = clamp(heat * (.86 + .14 * sin(uT * 1.3 + n.r * 20.)), 0., 1.3);
  vec3 c = mix(vec3(.09, .05, .045) + k.g * .06, vec3(.78, .13, .02), smoothstep(.05, .45, heat)); c = mix(c, vec3(1., .47, .06), smoothstep(.4, .8, heat)); c = mix(c, vec3(1., .86, .42), smoothstep(.85, 1.25, heat)); gl_FragColor = vec4(c, 1.); vec3 lit = c;
#include <fog_fragment>
  gl_FragColor.rgb = max(gl_FragColor.rgb, lit * .55 * heat); }` })); m.matrixAutoUpdate = false; scene.add(m);
}
export function water(w, scene) { lava(w, scene);
  const p = [], fl = [], i = [], add = (x, y, z, u, v, e) => { p.push(x, y, z); fl.push(u, v, e); return p.length / 3 - 1; };
  sheets({ streams: w.streams.filter(s => !s.lava), ponds: w.ponds.filter(s => !s.lava) }, add, i);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('flow', new THREE.Float32BufferAttribute(fl, 3)); g.setIndex(i);
  // stones that stand in the water, so it can foam around them: 0 far away, 1 at the stone
  const { A, B, H } = maps(w), uniforms = { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), tA: { value: A }, tB: { value: B }, tH: { value: H }, tN: { value: detail() }, tW: { value: ripples() }, tM: { value: mirrorMap(w) }, uT, uRing: ring };
  const m = new THREE.ShaderMaterial({ fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendEquation: THREE.AddEquation,
    vertexShader: 'attribute vec3 flow; varying vec3 vF, vP;\n#include <fog_pars_vertex>\nvoid main(){ vF = flow; vP = position; vec4 mvPosition = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}',
    fragmentShader: `uniform sampler2D tA, tB, tN, tW; uniform highp sampler2D tH; uniform float uT; uniform vec4 uRing[${RINGS}]; varying vec3 vF, vP;
#include <fog_pars_fragment>
${SKYCOL}
${MIRROR}
float bed(vec2 p){ vec2 f = (p + ${HALF.toFixed(1)}) / ${CELL.toFixed(1)}; ivec2 i = ivec2(floor(f)); f = fract(f); float a = texelFetch(tH, i, 0).r, b = texelFetch(tH, i + ivec2(1, 0), 0).r, c = texelFetch(tH, i + ivec2(0, 1), 0).r, d = texelFetch(tH, i + ivec2(1, 1), 0).r; return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
void main() {
  float depth = vP.y - bed(vP.xz), dist = length(vAir), go = vF.z; vec3 eye = -vAir / dist; vec2 q = vF.xy;
  // two sheets of waves sliding over each other; streams run, ponds only shiver
  vec4 w1 = texture2D(tW, (q + vec2(sin(q.y * .3) * .25, -uT * 1.9) * go + uT * vec2(.12, .09) * (1. - go)) * vec2(.17, .12)), w2 = texture2D(tW, (q.yx + vec2(-uT * 1.35, 0.) * go - uT * vec2(.10, .16) * (1. - go)) * vec2(.29, .41) + .37);
  float calm = mix(.07, .23, go) * mix(1., .16, smoothstep(10., 110., dist)); vec2 tilt = (w1.rg + w2.gr - 1.) * calm;
  float churn = 0.; if (dist < 70.) for (int i = 0; i < ${RINGS}; i++) { vec4 r = uRing[i]; float age = uT - r.z; if (age > 2.6) continue; vec2 d = vP.xz - r.xy; float l = length(d) + .01, e = l - .3 - age * 2.4, k = r.w * exp(-age * 1.5) * exp(-e * e * 2.2); tilt += d / l * cos(e * 6.) * k * .55; churn += k * .5 * smoothstep(-.2, .5, cos(e * 6.)); }
  vec3 n = normalize(vec3(tilt.x, 1., tilt.y)); float c = max(dot(eye, n), .02), fr = .02 + .98 * pow(1. - c, 5.); fr *= smoothstep(0., .07, depth);
  vec2 uv = (vP.xz + ${(HALF + CELL / 2).toFixed(1)}) / ${(N * CELL).toFixed(1)}; float sun = texture2D(tA, uv).a * mix(.35, 1., texture2D(tB, uv).a);
  vec3 r = reflect(-eye, n), seen = mirror(vP, r, 22);
  // light is swallowed on its way down and back: reds first
  vec3 left = exp(-max(depth, 0.) / max(c, .3) * vec3(1.5, .82, .95)); float clear = dot(left, vec3(.34, .4, .26)); vec3 body = mix(vec3(.17, .19, .12), vec3(.07, .145, .13), smoothstep(.2, 1.4, depth)) * (.55 + .55 * sun);
  // foam: a thin moving hem along the shore, broken streaks where a stream runs quick, and behind wheels
  float lace = texture2D(tW, (q + vec2(0., -uT * 1.7) * go) * vec2(.55, .3) + tilt * .6).a, soft = texture2D(tN, (q + vec2(0., -uT * 1.8) * go) * vec2(.12, .05)).r;
  float hem = smoothstep(.17, .02, depth + (w1.b - .5) * .12) * smoothstep(-.02, .02, depth), foam = hem * (.25 + .5 * lace) + go * smoothstep(.56, .8, soft + lace * .12) * lace * (.08 + .92 * smoothstep(.15, .75, w2.a + w1.b * .5 - .2)) * .5 + churn * (.35 + lace); foam = clamp(foam, 0., .92) * smoothstep(0., .03, depth);
  float spark = pow(max(dot(r, ${S}), 0.), 420.) * 5. + pow(max(dot(r, ${S}), 0.), 60.) * .22;
  vec3 col = seen * fr + body * (1. - fr) * (1. - clear) + vec3(1., .88, .66) * spark * sun * smoothstep(0., .1, depth); float a = 1. - (1. - fr) * clear;
  col = mix(col, vec3(.80, .84, .84) * (.52 + .48 * sun), foam); a = mix(a, 1., foam); col = air(col / max(a, .001), vAir, cameraPosition.y) * a;
  gl_FragColor = vec4(col, a);
}` });
  const mesh = new THREE.Mesh(g, m); mesh.matrixAutoUpdate = false; mesh.renderOrder = 1; scene.add(mesh); collars(w, scene, uniforms); return mesh;
}
// foam collars around stones in the water, with a tail downstream
function collars(w, scene, u) {
  const p = [], c = [], ix = []; for (const o of w.rocks) { let best = 9, at = null; for (const s of w.streams) if (!s.lava) for (let k = 2; k < s.p.length - 6; k++) { const d = Math.hypot(s.p[k][0] - o.x, s.p[k][1] - o.z); if (d < best && d < s.w + 2) { best = d; const a = s.p[k - 2], b = s.p[k + 2], l = Math.hypot(b[0] - a[0], b[1] - a[1]); at = [s.level[k], (b[0] - a[0]) / l, (b[1] - a[1]) / l]; } } if (!at || w.height(o.x, o.z) + o.s * .7 < at[0]) continue;
    const [y, tx, tz] = at, r = o.s, b = p.length / 3; for (const [e, f] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const across = e * r * 1.75, along = f < 0 ? -r * 1.5 : r * 1.5 + 1.8; p.push(o.x - tz * across + tx * along, y + .015, o.z + tx * across + tz * along); c.push(across / r, along / r, o.t * 9); } ix.push(b, b + 2, b + 1, b, b + 3, b + 2); }
  if (!ix.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('at', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(ix);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ fog: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: u, vertexShader: 'attribute vec3 at; varying vec3 vK;\n#include <fog_pars_vertex>\nvoid main(){ vK = at; vec4 mvPosition = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}', fragmentShader: 'uniform sampler2D tW, tN; uniform float uT; varying vec3 vK;\n#include <fog_pars_fragment>\nvoid main(){ vec2 k = vK.xy; float l = length(vec2(k.x, k.y > 0. ? k.y * .55 : k.y)), n = texture2D(tN, vec2(k.x * .13 + vK.z, k.y * .1 - uT * .16)).r - .5, f = texture2D(tW, vec2(k.x * .22 + vK.z, k.y * .16 - uT * .3)).a; float a = smoothstep(1.45, 1., l + n * .5) * smoothstep(.55, .95, l + n * .3) * (.25 + .75 * f) * (k.y < 0. ? .85 : 1. - k.y * .22); if (a < .02) discard; gl_FragColor = vec4(.84, .88, .88, a * .8);\n#include <fog_fragment>\n}' })); m.renderOrder = 2; m.matrixAutoUpdate = false; scene.add(m);
}
