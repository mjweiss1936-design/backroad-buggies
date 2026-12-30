// Draws the land and the water.
import * as THREE from 'three';
import { N, CELL, SIZE, HALF, SUN } from './world.js';
import { detail, uT } from './look.js';

export const tex = (data, o = {}) => { const t = new THREE.DataTexture(data, N, N, o.format || THREE.RGBAFormat, o.type || THREE.UnsignedByteType); t.magFilter = o.near ? THREE.NearestFilter : THREE.LinearFilter; t.minFilter = o.near ? THREE.NearestFilter : THREE.LinearMipmapLinearFilter; t.generateMipmaps = !o.near; if (!o.near) t.anisotropy = 4; t.needsUpdate = true; return t; };
const patch = (m, f) => { m.onBeforeCompile = f; return m; };

export function maps(w) { return w.maps ||= { A: tex(w.texA), B: tex(w.texB), H: tex(w.H, { format: THREE.RedFormat, type: THREE.FloatType, near: true }) }; }

function ground(w) {
  const { A, B } = maps(w);
  return patch(new THREE.MeshLambertMaterial(), s => {
    Object.assign(s.uniforms, { tA: { value: A }, tB: { value: B }, tN: { value: detail() } });
    s.vertexShader = 'varying vec3 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position; vP = position;');
    s.fragmentShader = 'uniform sampler2D tA, tB, tN; varying vec3 vP; float gSun, gWet; vec3 gR;\n' + s.fragmentShader
      .replace('#include <normal_fragment_begin>', `
  vec3 normal = normalize((viewMatrix * vec4(gN, 0.)).xyz), nonPerturbedNormal = normal; float faceDirection = 1.;`)
      .replace('#include <map_fragment>', `
  vec2 uv = (vP.xz + ${HALF.toFixed(1)} + ${(CELL / 2).toFixed(1)}) / ${(N * CELL).toFixed(1)}; vec4 a = texture2D(tA, uv), b = texture2D(tB, uv);
  vec3 gN; gN.xz = a.rg * 2. - 1.; gN.y = sqrt(max(.02, 1. - dot(gN.xz, gN.xz)));
  float dist = length(vAir), nearby = 1. - smoothstep(25., 90., dist);
  vec4 big = texture2D(tN, vP.xz * .0061), mid = texture2D(tN, vP.xz * .043), fine = texture2D(tN, vP.xz * .31);
  float lat = (a.b - .5) * 32. + (mid.r - .5) * 1.5, side = abs(lat), hN = (fine.g - .5);
  // grass and fallen leaves
  vec3 grass = mix(vec3(.205, .185, .062), vec3(.36, .265, .085), smoothstep(.3, .72, big.r * .55 + mid.r * .5)); grass = mix(grass, vec3(.13, .16, .05), smoothstep(.55, .8, big.g * .5 + mid.g * .4 + b.g * .5) * .7); grass *= .72 + .56 * mix(.5, fine.g, nearby * .8 + .2);
  float litter = b.b * smoothstep(.62 - b.b * .45, .75, fine.r * .5 + mid.g * .5 + .12); grass = mix(grass, mix(vec3(.42, .17, .035), vec3(.55, .34, .06), fine.b), litter * .75);
  // rock: streaks lie level, and the sides are drawn from the side
  vec3 an = abs(gN); vec2 sp = an.x > an.z ? vP.zy : vP.xy; float wz = smoothstep(-.12, .12, an.x - an.z); vec2 wa = (big.rg - .5) * 9. + (mid.rg - .5) * 2.; vec4 r0 = mix(texture2D(tN, (vP.xy + wa) * .0125), texture2D(tN, (vP.zy + wa) * .0125), wz), r1 = mix(texture2D(tN, (vP.xy + wa) * vec2(.05, .03)), texture2D(tN, (vP.zy + wa) * vec2(.05, .03)), wz), r2 = mix(texture2D(tN, (vP.xy + wa * .3) * .12), texture2D(tN, (vP.zy + wa * .3) * .12), wz);
  float band = .5 + .5 * sin(vP.y * .42 + wa.x * .9 + r0.r * 7.), crack = smoothstep(.0, .055, abs(r1.r - .5)) * smoothstep(0., .04, abs(r0.g - .5) + .012), strata = r0.r * .35 + r1.r * .3 + r2.g * .22 + band * .17 + r1.a * .1; vec3 rock = mix(vec3(.125, .115, .11), vec3(.40, .35, .295), smoothstep(.36, .78, strata)); rock = mix(rock, vec3(.40, .245, .14), smoothstep(.5, .72, r0.b * .3 + r0.r * .6 + band * .15) * .5); rock *= (.55 + .45 * crack) * (.82 + .3 * r2.r); rock = mix(rock, vec3(.15, .165, .07), smoothstep(.55, .8, gN.y) * smoothstep(.4, .6, mid.r) * .7);
  float rk = smoothstep(.30, .62, b.r + (mid.r - .5) * .45 + (r2.g - .5) * .2);
  vec3 c = mix(grass, rock, rk);
  // the road: packed tracks, loose stones between them, a ragged grassy edge
  float edge = 5.9 + (fine.r - .5) * 1.5 + (mid.g - .5) * 1.4, onr = 1. - smoothstep(edge - .8, edge + .7, side), ruts = exp(-pow((side - 1.55 - (big.g - .5) * .8) / .62, 2.));
  vec3 dirt = mix(vec3(.335, .215, .118), vec3(.445, .315, .185), mid.r * .7 + big.g * .3); dirt *= .78 + .44 * mix(.5, fine.g, .35 + nearby * .65); dirt = mix(dirt, vec3(.47, .40, .32) * (.7 + fine.g * .6), smoothstep(.35, .7, fine.b) * (1. - ruts) * .55 * nearby); dirt *= 1. - ruts * .27; dirt = mix(dirt, grass * 1.05, (1. - smoothstep(.15, .75, side + (fine.r - .5) * .9)) * smoothstep(.42, .6, mid.r) * .55);
  float pud = onr * smoothstep(.53, .62, big.b * .35 + big.r * .5 + mid.r * .22 + ruts * .13 - .06) * smoothstep(.2, .7, ruts + .15) * smoothstep(.985, .998, gN.y + .012); dirt *= 1. - pud * .55; c = mix(c, dirt, onr); c = mix(c, dirt * .9, (1. - smoothstep(6.5, 9.5, side)) * .4 * (1. - onr) * (1. - rk));
  float wet = b.g; c = mix(c, c * vec3(.42, .40, .38), smoothstep(.15, .7, wet)); c = mix(c, vec3(.20, .185, .15) * (.6 + fine.b * .9), smoothstep(.75, 1., wet) * .6); gWet = max(pud, smoothstep(.25, .7, wet) * .45);
  // little bumps
  vec3 bump = vec3(texture2D(tN, vP.xz * .31 + vec2(.004, 0.)).g - fine.g, 0., texture2D(tN, vP.xz * .31 + vec2(0., .004)).g - fine.g); gN = normalize(gN - bump * (1.2 + rk * 1.5) * nearby * (1. - gWet) + (r2.rgb - .5) * rk * vec3(.7, .3, .7)); gR = reflect(normalize(vAir), gN);
  float farShade = mix(1., b.a, smoothstep(50., 85., dist) * .75); gSun = a.a * farShade; diffuseColor.rgb = c * mix(.72, 1., b.a);`)
      .replace('#include <opaque_fragment>', `float fr = gWet * (.05 + .95 * pow(1. - max(dot(-normalize(vAir), gN), 0.), 4.)); vec3 skyR = mix(vec3(.62, .66, .70), vec3(.10, .24, .52), pow(max(gR.y, 0.), .5)); outgoingLight = mix(outgoingLight, skyR, clamp(fr, 0., 1.)) + vec3(1., .8, .5) * pow(max(dot(gR, vec3(${SUN.map(v => v.toFixed(4)).join(',')})), 0.), 120.) * gWet * gSun * 4.;\n#include <opaque_fragment>`)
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
      const m = new THREE.Mesh(geos[3], mat); m.receiveShadow = true; m.matrixAutoUpdate = false; m.geos = geos; m.c = c; this.group.add(m); this.tiles.push(m);
    }
  }
  update(p) { for (const m of this.tiles) { const d = Math.max(0, Math.hypot(m.c.x - p.x, m.c.z - p.z) - 45); m.geometry = m.geos[d < 55 ? 0 : d < 150 ? 1 : d < 340 ? 2 : 3]; } }
}
// far peaks behind the outer wall
export function peaks(scene) {
  for (const [R, H, seed, tint] of [[1080, 190, 3, '#6f6a62'], [1500, 330, 8, '#8b8f97']]) {
    const n = 220, p = [], c = [], i = [], a = new THREE.Color(tint), snow = new THREE.Color('#f3efe8'), q = new THREE.Color(); const h = k => { let v = 0, f = 5, m = .5; for (let o = 0; o < 5; o++) { v += Math.abs(Math.sin(k / n * Math.PI * f + seed * (o + 1.7))) * m; f = f * 2 + 1; m *= .52; } return H * (.35 + v * .8); };
    for (let k = 0; k <= n; k++) { const t = k / n * Math.PI * 2, y = h(k % n); for (let j = 0; j < 4; j++) { const f = j / 3, r = R + (1 - f) * -160 + Math.sin(k * 2.7 + j * 5) * 26 * (f < 1 ? 1 : 0); p.push(Math.cos(t) * r, y * f - 10, Math.sin(t) * r); q.copy(a).lerp(snow, THREE.MathUtils.smoothstep(y * f, H * .62, H * .85)); c.push(q.r, q.g, q.b); } }
    for (let k = 0; k < n; k++) for (let j = 0; j < 3; j++) { const o = k * 4 + j; i.push(o, o + 1, o + 4, o + 1, o + 5, o + 4); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); g.setIndex(i); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true })); m.matrixAutoUpdate = false; m.frustumCulled = false; scene.add(m);
  }
}

export function water(w, scene) {
  const p = [], fl = [], i = [], add = (x, y, z, u, v, e) => { p.push(x, y, z); fl.push(u, v, e); return p.length / 3 - 1; };
  for (const st of w.streams) { let last = null, run = 0; for (let k = 0; k < st.p.length - 5; k++) { const [x, z] = st.p[k], a = st.p[Math.max(0, k - 2)], b = st.p[k + 2]; let tx = b[0] - a[0], tz = b[1] - a[1]; const n = Math.hypot(tx, tz); tx /= n; tz /= n; run += 2; const row = []; for (const s of [-1, -.5, 0, .5, 1]) { const o = s * (st.w + 3.2); row.push(add(x - tz * o, st.level[k], z + tx * o, o, run, 1)); } if (last) for (let j = 0; j < 4; j++) i.push(last[j], row[j], last[j + 1], last[j + 1], row[j], row[j + 1]); last = row; } }
  for (const q of w.ponds) { const c = add(q.x, q.level - .01, q.z, 0, 0, 0), ring = []; for (let k = 0; k < 28; k++) { const t = k / 28 * Math.PI * 2, r = q.r + 6; ring.push(add(q.x + Math.cos(t) * r, q.level - .01, q.z + Math.sin(t) * r, Math.cos(t) * r, Math.sin(t) * r, 0)); } ring.forEach((a, k) => i.push(c, ring[(k + 1) % 28], a)); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('flow', new THREE.Float32BufferAttribute(fl, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, k) => k % 3 === 1 ? 1 : 0), 3)); g.setIndex(i);
  const { B } = maps(w), m = patch(new THREE.MeshStandardMaterial({ color: '#23413f', roughness: .07, metalness: 0, transparent: true, side: THREE.DoubleSide, envMapIntensity: 1.5, depthWrite: false }), s => {
    Object.assign(s.uniforms, { tN: { value: detail() }, tB: { value: B }, uT }); s.vertexShader = 'attribute vec3 flow; varying vec3 vF, vP;\n' + s.vertexShader.replace('#include <begin_vertex>', 'vec3 transformed = position; vF = flow; vP = position;');
    s.fragmentShader = 'uniform sampler2D tN, tB; uniform float uT; varying vec3 vF, vP;\n' + s.fragmentShader
      .replace('#include <normal_fragment_begin>', `vec2 q = vF.xy; float go = vF.z; vec2 d1 = vec2(0., -uT * 1.7) * go + uT * .12, n1 = texture2D(tN, (q * vec2(1., .6) + d1) * .11).rg - .5, n2 = texture2D(tN, (q.yx * vec2(.7, 1.) + d1.yx * 1.3) * .23 + .4).gr - .5; vec3 wn = normalize(vec3((n1.x + n2.x) * .42, 1., (n1.y + n2.y) * .42)); vec3 normal = normalize((viewMatrix * vec4(wn, 0.)).xyz), nonPerturbedNormal = normal; float faceDirection = 1.;`)
      .replace('#include <map_fragment>', `float bed = texture2D(tB, (vP.xz + ${(HALF + CELL / 2).toFixed(1)}) / ${(N * CELL).toFixed(1)}).g; float deep = smoothstep(.45, 1., bed); vec4 ff = texture2D(tN, (vF.xy * vec2(1., .45) + vec2(0., -uT * 1.9 * vF.z)) * .2); float foam = smoothstep(.62, .8, ff.g * .6 + ff.r * .45) * vF.z * .55 + smoothstep(.55, .75, ff.g) * (1. - smoothstep(.45, .8, bed)) * .5; diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .88, .86), foam); diffuseColor.a = clamp(.42 + deep * .42 + foam * .5, 0., 1.);`);
  });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; mesh.renderOrder = 1; scene.add(mesh); return mesh;
}
export { patch, SUN, SIZE };
