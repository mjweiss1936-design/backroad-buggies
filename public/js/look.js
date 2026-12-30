// Light and air: the sky, the low sun, and a haze that glows toward the sun.
import * as THREE from 'three';
import { noise, clamp, rng } from './util.js';
import { SUN } from './world.js';
import { MAP } from './maps.js';

export const v3 = a => `vec3(${a.map(n => n.toFixed(4)).join(',')})`, S = v3(SUN);
export const uT = { value: 0 };
const { top: TOP, low: LOWSKY, haze: HAZE, glow: GLOW, c1: CLOUD1, c2: CLOUD2, cover: COVER } = MAP.sky;

// Every three.js material gets this haze instead of the flat grey one. It lies thicker in the valleys.
const C = THREE.ShaderChunk;
C.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vAir;\n#endif';
C.fog_vertex = '#ifdef USE_FOG\nvAir = transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif';
// Banks of mist drift low over the far ground. The clock comes in as the fog's 'near' number, because every material already gets that.
// Fog banks: soft balls of thick fog lying on the road. How much of one a look passes through can be worked out exactly, so it costs very little.
export const AIR = `
uniform float fogNear, fogFar;
FOGBANKS
vec3 air(vec3 c, vec3 ray, float eye) {
  float d = length(ray); vec3 v = ray / max(d, .001);
  float y = eye - 22., low = exp(-max(y, -8.) * .03), k = v.y * .03 * d, thick = d * low * (abs(k) > .001 ? (1. - exp(-k)) / k : 1.);
  float f = 1. - exp(-max(0., d - 25.) * ${(.0009 * MAP.fog).toFixed(6)} - thick * ${(.0019 * MAP.fog).toFixed(6)});
  vec2 at = cameraPosition.xz + ray.xz; float bank = sin(at.x * .0113 + fogNear * .031 + 1.7 * sin(at.y * .0071 - fogNear * .017)) * sin(at.y * .0127 - fogNear * .023 + 1.3 * sin(at.x * .0059));
  f = 1. - (1. - f) * (1. - .46 * smoothstep(110., 480., d) * smoothstep(-.35, .75, bank) * exp(-max(eye + ray.y - 30., 0.) * .032));
  float g = pow(max(dot(v, ${S}), 0.), 5.);
  return banks(mix(c, mix(${v3(HAZE)}, ${v3(GLOW)}, g * .85), clamp(f, 0., .97)), ray, d, g);
}`;
const PARS = `#ifdef USE_FOG\nvarying vec3 vAir;${AIR}\n#endif`; C.fog_pars_fragment = PARS.replace('FOGBANKS', 'vec3 banks(vec3 c, vec3 ray, float d, float g) { return c; }');
// where this map's fog banks lie. Has to be called before anything is drawn.
// Only the bank you are near gets worked out: the others lie behind mountains. Which one, and how strongly, comes in as the fog's 'far' number: 1.99 is the first one in full, 0 is none.
export const uBank = { value: 0 }; let mist = [];
export function nearBank(p) { let v = 0; mist.forEach((m, i) => { const k = clamp((330 - Math.hypot(p.x - m.x, p.z - m.z)) / 90, 0, 1); if (k > v % 1) v = i + 1 + k * .99; }); return uBank.value = v; }
export function fogBanks(w) {
  mist = w.mist; const pick = f => mist.reduceRight((o, m, i) => o ? `fogFar < ${i + 2}. ? ${f(m)} : ${o}` : f(m), '');
  GLSL = `vec3 banks(vec3 c0, vec3 ray, float d, float g) {
  if (fogFar < 1.) return c0; float t = 0.; vec3 k = ${pick(m => v3([1 / m.r, 1 / m.h, 1 / m.r]))}, o = (cameraPosition - (${pick(m => v3([m.x, m.y + 1, m.z]))})) * k, v = ray * k; float n = length(v); v /= n; float b = dot(v, o), c = dot(o, o) - 1., h = b * b - c;
  if (h > 0.) { h = sqrt(h); float p = max(-b - h, 0.), q = min(h - b, n); if (q > p) { vec3 e = cameraPosition + ray * (q / n); float curl = sin(e.x * .21 + fogNear * .5 + sin(e.z * .17 - fogNear * .3) * 1.6) * sin(e.z * .19 + e.y * .5 - fogNear * .4); t = (p * (c + p * (b + p / 3.)) - q * (c + q * (b + q / 3.))) * d / n * (1. + .3 * curl) * fract(fogFar); } }
  return t > .002 ? mix(c0, mix(${v3(MAP.mistCol)}, ${v3(GLOW)}, g * .4), 1. - exp(-t * .085)) : c0; }`; C.fog_pars_fragment = PARS.replace('FOGBANKS', mist.length ? GLSL : NONE);
}
const NONE = 'vec3 banks(vec3 c, vec3 ray, float d, float g) { return c; }';
let GLSL = 'vec3 banks(vec3 c, vec3 ray, float d, float g) { return c; }';
C.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb = air(gl_FragColor.rgb, vAir, cameraPosition.y);\n#endif';

// Random patterns that tile: soft clouds, fine grain, pebbles, streaks.
let grain;
export function detail() {
  if (grain) return grain;
  const n = 256, d = new Uint8Array(n * n * 4), tile = (x, y, f, s) => { const u = x / n * f, v = y / n * f, a = x / n, b = y / n; return (noise(u, v, s) * (1 - a) + noise(u - f, v, s) * a) * (1 - b) + (noise(u, v - f, s) * (1 - a) + noise(u - f, v - f, s) * a) * b; };
  const cells = 26, pts = []; for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) pts.push([noise(i * 7.3 + .5, j * 3.1 + .5, 3) * .45 + .5, noise(i * 2.7 + .5, j * 9.1 + .5, 4) * .45 + .5, .5 + .5 * noise(i * 5.1 + .3, j * 4.3 + .7, 5)]);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const k = (y * n + x) * 4; let a = 0, b = 0, amp = 1; for (let o = 0; o < 4; o++) { a += tile(x, y, 4 << o, 10 + o) * amp; amp *= .55; } amp = 1; for (let o = 0; o < 3; o++) { b += tile(x, y, 32 << o, 20 + o) * amp; amp *= .7; }
    const u = x / n * cells, v = y / n * cells, iu = u | 0, iv = v | 0; let m = 9, id = 0; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = pts[((iv + j + cells) % cells) * cells + (iu + i + cells) % cells], e = Math.hypot(iu + i + q[0] - u, iv + j + q[1] - v) / (.35 + q[2] * .5); if (e < m) { m = e; id = q[2]; } }
    d[k] = clamp(128 + a * 95, 0, 255); d[k + 1] = clamp(128 + b * 105, 0, 255); d[k + 2] = clamp((1 - m) * 255 * (.45 + id * .6), 0, 255); d[k + 3] = clamp(128 + (tile(x, y * 6, 5, 40) + tile(x, y * 5, 14, 41) * .6) * 105, 0, 255);
  }
  grain = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); grain.wrapS = grain.wrapT = THREE.RepeatWrapping; grain.magFilter = THREE.LinearFilter; grain.minFilter = THREE.LinearMipmapLinearFilter; grain.generateMipmaps = true; grain.anisotropy = 4; grain.needsUpdate = true; return grain;
}

// the sky for mirrors: no sun disc, one layer of cloud. Needs tN.
export const SKYCOL = `
vec3 skyCol(vec3 d) { float y = max(d.y, 0.), g = max(dot(d, ${S}), 0.); vec3 c = mix(${v3(LOWSKY)}, ${v3(TOP)}, pow(y, .55)); c = mix(c, mix(${v3(HAZE)}, ${v3(GLOW)}, pow(g, 5.) * .85), exp(-y * 7.5)) + vec3(1., .78, .45) * pow(g, 10.) * .22;
  float a = textureLod(tN, d.xz / (d.y + .13) * .045, 1.).r; return mix(c, ${v3(CLOUD2.map((v, i) => v * .72 + CLOUD1[i] * .28))}, smoothstep(${(.55 - COVER).toFixed(3)}, ${(.8 - COVER).toFixed(3)}, a) * .6 * smoothstep(.015, .16, d.y)); }`;

// Gravel that tiles. Red, green: which way the surface leans. Blue: light and dark. Alpha: how much of a stone it is.
let gravel;
export function grit() {
  if (gravel) return gravel; const n = 512, h = new Float32Array(n * n), al = new Float32Array(n * n), st = new Float32Array(n * n), d = new Uint8Array(n * n * 4), R = rng(41);
  for (const [cells, big, chance, up] of [[13, .5, .16, 1], [34, .5, .5, .5], [74, .55, .8, .3]]) { const P = Array.from({ length: cells * cells }, () => [R(), R(), R() < chance ? .45 + R() * .55 : 0, R(), R() * 3.14, .6 + R() * .4]); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n * cells, v = y / n * cells, iu = u | 0, iv = v | 0, o = y * n + x; for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = P[((iv + j + cells) % cells) * cells + (iu + i + cells) % cells]; if (!q[2]) continue; const dx = iu + i + .2 + q[0] * .6 - u, dy = iv + j + .2 + q[1] * .6 - v, c = Math.cos(q[4]), s = Math.sin(q[4]), ex = Math.abs(dx * c + dy * s), ey = Math.abs(dy * c - dx * s) / q[5], e = (Math.hypot(ex, ey) * .55 + Math.max(ex, ey, (ex + ey) * .74) * .52) / (big * q[2]); if (e < 1) { const t = Math.sqrt(1 - e * e) * up * q[2]; if (t > h[o]) { h[o] = t; al[o] = q[3]; st[o] = Math.min(1, (1 - e) * 4); } } } } }
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const o = y * n + x, w = (a, b) => { const k = ((b + n) % n) * n + (a + n) % n; return h[k]; }, k = o * 4, f = R() - .5, lean = (w(x - 1, y) - w(x + 1, y)) * 150, lean2 = (w(x, y - 1) - w(x, y + 1)) * 150, pit = Math.min(1, h[o] * 3); d[k] = clamp(128 + lean + f * 26, 0, 255); d[k + 1] = clamp(128 + lean2 + (R() - .5) * 26, 0, 255); d[k + 2] = clamp(st[o] ? 78 + al[o] * 95 + pit * 20 : 112 + f * 50, 0, 255); d[k + 3] = st[o] * 255; }
  gravel = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); Object.assign(gravel, { wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping, magFilter: THREE.LinearFilter, minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: true, anisotropy: 8, needsUpdate: true }); return gravel;
}

const SKY = () => `
uniform sampler2D tN; uniform float uT, uLin, fogNear, fogFar; varying vec3 vD;
${GLSL}
void main() {
  vec3 d = normalize(vD); float y = max(d.y, 0.), g = max(dot(d, ${S}), 0.);
  vec3 c = mix(${v3(LOWSKY)}, ${v3(TOP)}, pow(y, .55));
  vec3 haze = mix(${v3(HAZE)}, ${v3(GLOW)}, pow(g, 5.) * .85);
  c = mix(c, haze, exp(-y * 7.5)); c += vec3(1., .78, .45) * pow(g, 10.) * .22;
  if (d.y > .015) {
    vec2 p = d.xz / (d.y + .13); float a = texture2D(tN, p * .045 + uT * .0004).r, b = texture2D(tN, p * vec2(.13, .19) + a * .25 - uT * .0009).r, w = texture2D(tN, p * .42 + b * .3).g;
    float m = smoothstep(${(.50 - COVER).toFixed(3)}, ${(.78 - COVER).toFixed(3)}, a * .62 + b * .42 + (w - .5) * .1), lit = clamp(.6 + (a - texture2D(tN, (p + ${S}.xz * .55) * .045 + uT * .0004).r) * 2.6 + pow(g, 6.) * .5, 0., 1.2);
    c = mix(c, mix(${v3(CLOUD1)}, ${v3(CLOUD2)}, lit), m * .86 * smoothstep(.015, .16, d.y));
  }
  c += vec3(1., .93, .75) * (smoothstep(.99925, .9997, g) + pow(g, 380.) * .7);
  if (uLin < .5) c = banks(c, d * 600., 600., pow(g, 5.));
  gl_FragColor = vec4(mix(c, pow(c, vec3(2.2)) * (1. + 9. * smoothstep(.993, .9995, g)), uLin), 1.);
}`;
export function sky(scene, r) {
  const u = { tN: { value: detail() }, uT, uLin: { value: 0 }, fogNear: uT, fogFar: uBank }, m = new THREE.ShaderMaterial({ uniforms: u, side: THREE.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.); gl_Position = p.xyww; }', fragmentShader: SKY() });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(500, 32, 20), m); dome.renderOrder = 9; /* last, so it only paints what is still empty */ dome.frustumCulled = false;
  // the same sky, as light on paint and glass
  const box = new THREE.Scene(); u.uLin.value = 1; box.add(dome); const ground = new THREE.Mesh(new THREE.CircleGeometry(400, 24).rotateX(-Math.PI / 2).translate(0, -30, 0), new THREE.MeshBasicMaterial({ color: MAP.sky.ground, fog: false })); box.add(ground);
  const g = new THREE.PMREMGenerator(r); scene.environment = g.fromScene(box, 0, 1, 1200).texture; g.dispose(); scene.environmentIntensity = .75; u.uLin.value = 0; scene.add(dome);
  scene.fog = new THREE.Fog('#b9c2cc', 1, 900); return dome;
}
export function light(scene, size = 1536) {
  const sun = new THREE.DirectionalLight(MAP.light.sun, MAP.light.power), R = 62; sun.castShadow = true; const s = sun.shadow; s.mapSize.set(size, size); Object.assign(s.camera, { left: -R, right: R, top: R, bottom: -R, near: 10, far: 330 }); s.bias = -.0006; s.normalBias = .06; s.radius = 2.2;
  scene.add(sun, sun.target); scene.add(new THREE.HemisphereLight(MAP.light.up, MAP.light.down, MAP.light.fill));
  // the shadow box moves in whole pixels, so shadows don't shimmer
  const px = 2 * R / size, a = new THREE.Vector3(...SUN), x = new THREE.Vector3(0, 1, 0).cross(a).normalize(), y = a.clone().cross(x);
  sun.follow = (p, ahead) => { const c = p.clone().addScaledVector(ahead, 34), i = Math.round(c.dot(x) / px) * px, j = Math.round(c.dot(y) / px) * px, k = c.dot(a); c.set(0, 0, 0).addScaledVector(x, i).addScaledVector(y, j).addScaledVector(a, k); sun.target.position.copy(c); sun.position.copy(c).addScaledVector(a, 170); };
  return sun;
}

// This map's light as plain numbers, for shaders that do their own lighting.
const lin = (c, k) => { const q = new THREE.Color(c); return [q.r * k, q.g * k, q.b * k]; };
export const SUNLIGHT = lin(MAP.light.sun, MAP.light.power / Math.PI), UPLIGHT = lin(MAP.light.up, MAP.light.fill / Math.PI), DOWNLIGHT = lin(MAP.light.down, MAP.light.fill / Math.PI);
