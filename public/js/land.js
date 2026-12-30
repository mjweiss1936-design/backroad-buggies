// Draws the land and the water.
import * as THREE from 'three';
import { N, CELL, SIZE, HALF, SUN } from './world.js';
import { MAP } from './maps.js';
import { detail, grit, uT, SKYCOL, v3 } from './look.js';
import { MIRROR, mirrorMap, ripples } from './water.js';

export const tex = (data, o = {}) => { const t = new THREE.DataTexture(data, N, N, o.format || THREE.RGBAFormat, o.type || THREE.UnsignedByteType); t.magFilter = o.near ? THREE.NearestFilter : THREE.LinearFilter; t.minFilter = o.near ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter; t.generateMipmaps = !o.near; if (!o.near) t.anisotropy = 4; t.needsUpdate = true; return t; };
const patch = (m, f) => { m.onBeforeCompile = f; return m; };

export function maps(w) { return w.maps ||= { A: tex(w.texA), B: tex(w.texB), C: tex(w.texC, { format: THREE.RedFormat }), H: tex(w.H, { format: THREE.RedFormat, type: THREE.FloatType, near: true }) }; }

function ground(w) {
  const { A, B, C } = maps(w), G = Object.fromEntries(Object.entries(MAP.land).map(([k, v]) => [k, Array.isArray(v) ? v3(v) : v])), town = !!G.street;
  return patch(new THREE.MeshLambertMaterial(), s => {
    Object.assign(s.uniforms, { tA: { value: A }, tB: { value: B }, tC: { value: C }, tN: { value: detail() }, tG: { value: grit() }, tW: { value: ripples() }, tM: { value: mirrorMap(w) }, uT });
    s.vertexShader = 'varying vec3 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position; vP = position;');
    s.fragmentShader = 'uniform sampler2D tA, tB, tC, tN, tG, tW; uniform float uT; varying vec3 vP; float gSun, gWet, gHot = 0.; vec3 gR;\n' + s.fragmentShader
      .replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + SKYCOL + MIRROR)
      .replace('#include <normal_fragment_begin>', `
  vec3 normal = normalize((viewMatrix * vec4(gN, 0.)).xyz), nonPerturbedNormal = normal; float faceDirection = 1.;`)
      .replace('#include <map_fragment>', `
  vec2 uv = (vP.xz + ${HALF.toFixed(1)} + ${(CELL / 2).toFixed(1)}) / ${(N * CELL).toFixed(1)}; vec4 a = texture2D(tA, uv), b = texture2D(tB, uv);
  vec3 gN; gN.xz = a.rg * 2. - 1.; gN.y = sqrt(max(.02, 1. - dot(gN.xz, gN.xz)));
  float dist = length(vAir), nearby = 1. - smoothstep(25., 90., dist);
  vec4 big = texture2D(tN, vP.xz * .0061), mid = texture2D(tN, vP.xz * .043), fine = texture2D(tN, vP.xz * .31);
  float off = texture2D(tC, uv).r * 16. - 1.2, lat = (a.b - .5) * 32. + (mid.r - .5) * 1.5, side = max(abs(lat), off), hN = (fine.g - .5);
  // grass and fallen leaves
  vec3 grass = mix(${G.g1}, ${G.g2}, smoothstep(.3, .72, big.r * .55 + mid.r * .5)); grass = mix(grass, ${G.g3}, smoothstep(.55, .8, big.g * .5 + mid.g * .4 + b.g * .5) * .7); grass *= .72 + .56 * mix(.5, fine.g, nearby * .8 + .2);
  float litter = ${town ? '0.' : 'b.b'} * smoothstep(.62 - b.b * .45, .75, fine.r * .5 + mid.g * .5 + .12); grass = mix(grass, mix(${G.l1}, ${G.l2}, fine.b), litter * .75);
  float mud = 0., pud = 0., lodP = log2(length(fwidth(vP)) * .55 * 256. + .001); vec3 c = grass, dent = vec3(0.);
  // rock, drawn from the side it faces. Only where there is any: it costs nine looks at a picture.
  float rk = smoothstep(.30, .62, b.r + (mid.r - .5) * .45);
  if (rk > .004) {
    #define L(uv, s) textureLod(tN, (uv) * s, max(0., lodP + log2(s)))
    vec3 an = abs(gN); float wz = smoothstep(-.12, .12, an.x - an.z); vec2 wa = (big.rg - .5) * 9.;
    // seen from the side it faces; from both only where it turns the corner
    bool two = wz > .03 && wz < .97; vec2 sq = wz > .5 ? vP.zy : vP.xy; vec4 r0 = L(sq + wa, .0071), r1 = L(sq + wa, .041), r2 = L(sq + wa * .3, .17); if (two) { vec2 so = wz > .5 ? vP.xy : vP.zy; float k = wz > .5 ? 1. - wz : wz; r0 = mix(r0, L(so + wa, .0071), k); r1 = mix(r1, L(so + wa, .041), k); r2 = mix(r2, L(so + wa * .3, .17), k); }
    float bands = sin((vP.y + (r0.r - .5) * 34. + wa.x * .8) * .33) * .5 + .5, ledge = smoothstep(.2, .8, bands * .5 + r1.r * .35 + r2.r * .2), crack = 1. - .32 * smoothstep(.72, 1., textureLod(tW, sq * vec2(.021, .0085) + wa * .02 + (r1.rg - .5) * .05, max(0., lodP - 5.5)).a) * smoothstep(.42, .6, r0.g);
    float tone = r0.r * .66 + r1.r * .2 + r2.r * .08 + ledge * .14; vec3 rock = mix(${G.r1}, ${G.r2}, smoothstep(.3, .82, tone)); rock = mix(rock, ${G.r3}, smoothstep(.52, .72, r0.g * .6 + r1.b * .3 + .08) * .45); rock *= crack * (.86 + .28 * mix(.5, r2.g, .4 + nearby * .6)) * (nearby > .01 ? .84 + .32 * mix(.5, L(sq, .63).r, nearby) : 1.);
    rock = mix(rock, ${G.moss}, ${G.cap ? 'smoothstep(.42, .66, gN.y + (r1.r - .5) * .55) * .96' : 'smoothstep(.55, .8, gN.y) * smoothstep(.4, .6, mid.r) * .7'}); ${MAP.id === 'volcano' ? 'float r = length(vP.xz), core = smoothstep(480., 400., r), ang = atan(vP.z, vP.x) * 4.138 + (texture2D(tN, vP.xz * .004).r - .5) * 2.6 + (r2.g - .5) * .05, lane = floor(ang), wide = .35 + .65 * fract(sin(lane * 12.9898) * 43758.5), seam = abs(fract(ang) - .5) * r / 4.138 / (wide * 7.), glow = texture2D(tN, vec2(ang * 1.7, vP.y * .02 + uT * .012)).r; gHot = rk * core * (smoothstep(1., .55, seam) * (.35 + 1.1 * smoothstep(.3, .75, glow)) + .22 * smoothstep(2.4, .8, seam)); rock = mix(rock, vec3(.03, .02, .02), smoothstep(1.8, .9, seam) * core);' : ''} c = mix(c, rock, rk); dent += (vec3(r1.r - .5, (ledge - .5) * .7, r1.r - r0.g) * .8 + vec3(r2.r - .5, 0., r2.r - .5) * .55) * rk * (1. - smoothstep(150., 420., dist) * .7);
  }
  // the road: packed gravel, two worn tracks, loose stones pushed to the middle and the edges, puddles in the ruts
  float edge = 5.9 + (fine.r - .5) * 1.5 + (mid.g - .5) * 1.4, onr = 1. - smoothstep(edge - .8, edge + .7, side), wet = b.g, bank = smoothstep(.62, .82, wet + (fine.r - .5) * .16);
  vec4 g1 = texture2D(tG, vP.xz * .43), g2 = texture2D(tG, vP.xz * .083 + .3);
  if (side < 11.) {
    float ruts = exp(-pow((side - 1.55 - (big.g - .5) * .8) / .62, 2.)), loose = (1. - ruts) * (.35 + .65 * smoothstep(.35, .65, mid.g)); vec3 dirt = mix(${G.d1}, ${G.d2}, mid.r * .7 + big.g * .3);
    float stone = g1.a * mix(.18, 1., loose) * nearby; dirt *= .66 + .68 * mix(g2.b, g1.b, .25 + nearby * .5) * mix(1.25, 1., ruts); dirt = mix(dirt, mix(${G.s1}, ${G.s2}, g1.b), stone * .55); dirt *= 1. - ruts * .24;
    dirt = mix(dirt, grass * 1.05, (1. - smoothstep(.15, .75, side + (fine.r - .5) * .9)) * smoothstep(.42, .6, mid.r) * smoothstep(.4, .6, fine.g * .7 + g1.b * .3) * .6);
    float hole = big.b * .35 + big.r * .5 + mid.r * .22 + ruts * .13 - .06 + (fine.r - .5) * .05 - g1.a * .012 * nearby; pud = onr * smoothstep(.575, .60, hole) * smoothstep(.2, .7, ruts + .15) * smoothstep(.985, .998, gN.y + .012); mud = onr * smoothstep(.525, .59, hole) * smoothstep(.1, .6, ruts + .15); pud *= ${G.puddle.toFixed(1)}; mud *= ${G.puddle.toFixed(1)}; dirt *= 1. - mud * .34; dirt = mix(dirt, vec3(.075, .058, .04), pud * .8);
${town ? `
    // town: asphalt with worn paint, or cobbles; then a kerb and a pavement
    float line = max(abs((a.b - .5) * 32.), off), net = texture2D(tW, vP.xz * .33).a, wear = smoothstep(.28, .5, mid.g * .6 + fine.r * .4); vec3 tar = mix(${G.d1}, ${G.d2}, mid.r * .6 + big.g * .4) * (.8 + .4 * mix(.5, fine.g, nearby)); tar *= 1. - ruts * .16 - .35 * smoothstep(.9, 1., texture2D(tW, vP.xz * .06 + mid.rg * .05).a) * nearby;
    vec2 px = vec2(fwidth(line)); tar = mix(tar, vec3(.62, .43, .06), wear * .85 * (1. - smoothstep(.09, .09 + px.x + .02, abs(line - .22)))); tar = mix(tar, vec3(.55, .54, .5), wear * .8 * (1. - smoothstep(.08, .08 + px.x + .02, abs(line - 5.05))));
    vec3 cob = mix(vec3(.17, .145, .125), vec3(.31, .27, .235), texture2D(tN, floor(vP.xz * 3.) * .137).r) * (1. - .55 * smoothstep(.55, .85, net) * (.35 + .65 * nearby)); dirt = mix(tar, cob, b.b); dent.xz *= mix(.15, .6, b.b); onr = 1. - smoothstep(5.75, 5.9, line); pud *= .8;
    vec2 tile = abs(fract(vP.xz * .55) - .5); vec3 walk = vec3(.30, .285, .265) * (.82 + .36 * mid.g) * (1. - .3 * smoothstep(.47, .49, max(tile.x, tile.y)) * nearby); walk = mix(vec3(.40, .385, .36), walk, smoothstep(5.95, 6.15, line)); c = mix(c, walk, (1. - smoothstep(9.4, 9.8, line)) * (1. - rk) * (1. - smoothstep(.2, .5, wet)));` : ''}
    c = mix(c, dirt, onr); ${town ? '' : 'c = mix(c, dirt * .9,'} ${town ? '' : '(1. - smoothstep(6.5, 9.5, side)) * .4 * (1. - onr) * (1. - rk));'} dent.xz -= ${town ? '.25 * ' : ''}(g1.rg - .5) * vec2(1.15) * mix(.3, 1., loose) * nearby * onr * (1. - pud) + (g2.rg - .5) * .3 * onr * (1. - pud);
  }
  // the banks and the bed: round stones, dark where the water reaches, with light dancing on them
  if (wet > .15) {
    vec4 g3 = texture2D(tG, vP.xz * .19 + .5); vec3 cob = mix(vec3(.10, .092, .075), mix(vec3(.17, .155, .13), vec3(.345, .31, .26), g3.b), g3.a); cob = mix(cob, vec3(.23, .15, .09), smoothstep(.55, .7, mid.g) * .4); float soaked = smoothstep(.86, .955, wet);
    c = mix(c, c * vec3(.62, .58, .54), smoothstep(.2, .7, wet)); c = mix(c, cob, bank * mix(1., .55, onr)); c *= 1. - soaked * .42; dent.xz -= (g3.rg - .5) * 1.5 * bank * (.3 + .7 * nearby); mud = max(mud, soaked * .7);
    if (wet > .992 && dist < 60.) { float l1 = texture2D(tW, vP.xz * .16 + uT * vec2(.05, .03)).a, l2 = texture2D(tW, vP.zx * .21 - uT * vec2(.04, .06)).a; c *= .88 + 1.3 * pow(min(l1, l2), 2.5) * nearby; }
  }
  gWet = pud;
  // little bumps
  gN = normalize(gN + dent * (1. - pud) - vec3(texture2D(tN, vP.xz * .31 + vec2(.004, 0.)).g - fine.g, 0., texture2D(tN, vP.xz * .31 + vec2(0., .004)).g - fine.g) * nearby * (1. - pud) * 1.2 * (1. - onr)); if (pud > 0.) gN = normalize(mix(gN, vec3(0., 1., 0.) + vec3(texture2D(tW, vP.xz * .3 + uT * .05).rg - .5, 0.).xzy * .05, pud)); gR = reflect(normalize(vAir), gN);
  float farShade = mix(1., b.a, smoothstep(50., 85., dist) * .75); gSun = a.a * farShade; diffuseColor.rgb = c * mix(.72, 1., b.a);`)
      .replace('#include <opaque_fragment>', `outgoingLight += mix(vec3(1.1, .12, .01), vec3(1.6, .7, .12), min(1., gHot)) * gHot; outgoingLight += vec3(1., .8, .5) * pow(max(dot(gR, vec3(${SUN.map(v => v.toFixed(4)).join(',')})), 0.), 40.) * mud * (1. - pud) * gSun * .12;\n#include <opaque_fragment>`)
      .replace('#include <fog_fragment>', `if (pud > .01) { vec3 e = -normalize(vAir); float fr = .03 + .97 * pow(1. - max(dot(e, gN), 0.), 4.); vec3 m = dist < 80. ? mirror(vP, gR, 11) : skyCol(gR); gl_FragColor.rgb = mix(gl_FragColor.rgb, m, clamp(fr * pud, 0., 1.)) + vec3(1., .88, .66) * pow(max(dot(gR, vec3(${SUN.map(v => v.toFixed(4)).join(',')})), 0.), 300.) * pud * gSun; }\n#include <fog_fragment>`)
      .replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace('RE_Direct( directLight, geometryPosition', 'directLight.color *= gSun; RE_Direct( directLight, geometryPosition'));
  });
}
// Squares of land. Far ones use fewer triangles; a skirt hides the cracks between.
export class Land {
  constructor(w, scene) {
    this.group = new THREE.Group(); scene.add(this.group); const Q = 32, mat = ground(w), K = [1, 2, 4, 8], idx = K.map(st => {
      const i = [], W = Q + 1, at = (a, b) => b * W + a, base = W * W; for (let b = 0; b < Q; b += st) for (let a = 0; a < Q; a += st) i.push(at(a, b), at(a, b + st), at(a + st, b), at(a + st, b), at(a, b + st), at(a + st, b + st));
      const rim = []; for (let a = 0; a < Q; a++) rim.push(at(a, 0)); for (let b = 0; b < Q; b++) rim.push(at(Q, b)); for (let a = Q; a > 0; a--) rim.push(at(a, Q)); for (let b = Q; b > 0; b--) rim.push(at(0, b));
      for (let k = 0; k < rim.length; k += st) { const n = (k + st) % rim.length; i.push(rim[k], rim[n], base + k, rim[n], base + n, base + k); } return { i, rim };
    });
    const buf = idx.map(o => new THREE.BufferAttribute(new Uint16Array(o.i), 1)), rim = idx[0].rim; this.tiles = [];
    for (let tz = 0; tz < (N - 1) / Q; tz++) for (let tx = 0; tx < (N - 1) / Q; tx++) {
      const W = Q + 1, p = new Float32Array((W * W + rim.length) * 3); let lo = 1e9, hi = -1e9; for (let b = 0; b < W; b++) for (let a = 0; a < W; a++) { const k = (b * W + a) * 3, gx = tx * Q + a, gz = tz * Q + b, h = w.H[gz * N + gx]; p[k] = gx * CELL - HALF; p[k + 1] = h; p[k + 2] = gz * CELL - HALF; lo = Math.min(lo, h); hi = Math.max(hi, h); }
      rim.forEach((r, j) => { const k = (W * W + j) * 3; p[k] = p[r * 3]; p[k + 1] = p[r * 3 + 1] - 5; p[k + 2] = p[r * 3 + 2]; });
      const at = new THREE.BufferAttribute(p, 3), c = new THREE.Vector3((tx + .5) * Q * CELL - HALF, (lo + hi) / 2, (tz + .5) * Q * CELL - HALF), sph = new THREE.Sphere(c, Math.hypot(Q * CELL * .71, (hi - lo) / 2 + 5)); const geos = buf.map(i => { const g = new THREE.BufferGeometry(); g.setAttribute('position', at); g.setAttribute('normal', at); g.setIndex(i); g.boundingSphere = sph; return g; });
      const m = new THREE.Mesh(geos[3], mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.renderOrder = hi - lo > 34 ? -5 : 5; /* cliffs first, they hide what is behind; flat land after the trees that hide it */ m.geos = geos; m.c = c; this.group.add(m); this.tiles.push(m);
    }
  }
  update(p) { for (const m of this.tiles) { const d = Math.max(0, Math.hypot(m.c.x - p.x, m.c.z - p.z) - 45); m.geometry = m.geos[d < 55 ? 0 : d < 150 ? 1 : d < 340 ? 2 : 3]; } }
}
// far peaks behind the outer wall
export function peaks(scene) {
  for (const [R, H, seed, tint] of [[1080, 190 * (MAP.town ? .55 : 1), 3, MAP.peaks[0]], [1500, 330 * (MAP.town ? .6 : 1), 8, MAP.peaks[1]]]) {
    const n = 220, p = [], c = [], i = [], a = new THREE.Color(tint), snow = new THREE.Color(MAP.peaks[2]), q = new THREE.Color(); const h = k => { let v = 0, f = 5, m = .5; for (let o = 0; o < 5; o++) { v += Math.abs(Math.sin(k / n * Math.PI * f + seed * (o + 1.7))) * m; f = f * 2 + 1; m *= .52; } return H * (.35 + v * .8); };
    for (let k = 0; k <= n; k++) { const t = k / n * Math.PI * 2, y = h(k % n); for (let j = 0; j < 4; j++) { const f = j / 3, r = R + (1 - f) * -160 + Math.sin(k * 2.7 + j * 5) * 26 * (f < 1 ? 1 : 0); p.push(Math.cos(t) * r, y * f - 10, Math.sin(t) * r); q.copy(a).lerp(snow, THREE.MathUtils.smoothstep(y * f, H * .62, H * .85)); c.push(q.r, q.g, q.b); } }
    for (let k = 0; k < n; k++) for (let j = 0; j < 3; j++) { const o = k * 4 + j; i.push(o, o + 1, o + 4, o + 1, o + 5, o + 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(i); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true })); m.matrixAutoUpdate = false; m.frustumCulled = false; scene.add(m);
  }
}

export { patch, SUN, SIZE };
