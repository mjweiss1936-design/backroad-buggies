// Trees, bushes, rocks, grass and the things people put along the road.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { N, CELL, HALF, SUN, ROAD_W, DECK_W } from './world.js';
import { rng, noise, clamp, TAU } from './util.js';
import { MAP } from './maps.js';
import { detail, uT, v3, SUNLIGHT, UPLIGHT, DOWNLIGHT } from './look.js';
import { patch, maps } from './land.js';
import { fillMirror } from './water.js';

const S = `vec3(${SUN.map(n => n.toFixed(4)).join(',')})`;
const SORT = { aspen: 0, maple: 1, pine: 2, bush: 3, palm: 4, cactus: 5, dead: 6 }, SNOW = (MAP.snow || 0).toFixed(2);
/* ---- a painted sheet: bark on the left, leaves on the right ---- */
function sheet(kind) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'), R = rng(77 + kind);
  const bark = [['#cfc7b4', '#3b3530'], ['#5a4636', '#2b211a'], ['#4d3a2c', '#231912'], ['#5a4636', '#2b211a'], ['#8a7358', '#4d3b2a'], ['#5f8248', '#2c4524'], ['#6d5b4c', '#2c231d']][kind]; x.fillStyle = bark[0]; x.fillRect(0, 0, 250, 256); x.fillStyle = bark[1]; for (let i = 0; i < (kind ? 260 : 60); i++) { x.globalAlpha = .25 + R() * .5; kind ? x.fillRect(R() * 250, R() * 256, 1 + R() * 3, 10 + R() * 40) : x.fillRect(R() * 250, R() * 256, 8 + R() * 38, 1 + R() * 5); } x.globalAlpha = 1;
  if (kind === 5) for (let i = 0; i < 25; i++) { x.fillStyle = i % 2 ? 'rgba(30,52,24,.75)' : 'rgba(150,178,110,.4)'; x.fillRect(i * 10, 0, i % 2 ? 4 : 3, 256); x.fillStyle = '#e9e2c0'; for (let j = 0; j < 22; j++) x.fillRect(i * 10 + 5, j * 12 + (i % 2) * 5, 2, 2); }
  x.translate(384, 128); // leaves are pale here: each tree tints its own
  if (kind === 2) for (let i = 0; i < 34; i++) { const t = i / 33, L = 118 * (1 - t * .62), y = 108 - t * 214; for (const s of [-1, 1]) { x.strokeStyle = '#6b5a45'; x.lineWidth = 2; x.beginPath(); x.moveTo(0, y); x.lineTo(s * L * .9, y - 26); x.stroke(); for (let k = 0; k < 26; k++) { const u = k / 26, g = 130 + R() * 110 | 0; x.strokeStyle = `rgb(${g},${g},${g * .92 | 0})`; x.lineWidth = 2.6; x.beginPath(); const px = s * L * .9 * u, py = y - 26 * u; x.moveTo(px, py); x.lineTo(px + s * (5 + R() * 9), py + (R() < .6 ? 1 : -1) * (7 + R() * 10)); x.stroke(); } } }
  else if (kind === 4) { x.lineCap = 'round'; x.strokeStyle = '#b9b08a'; x.lineWidth = 5; x.beginPath(); x.moveTo(0, 124); x.lineTo(0, -118); x.stroke(); for (let i = 0; i < 74; i++) { const t = i / 73, y = 118 - t * 232, L = 100 * Math.sin(Math.PI * (.12 + t * .8)) ** .7; for (const e of [-1, 1]) { const g = 150 + R() * 100 | 0; x.strokeStyle = `rgb(${g},${g},${g * .8 | 0})`; x.lineWidth = 3.4; x.beginPath(); x.moveTo(0, y); x.quadraticCurveTo(e * L * .55, y - 14, e * L, y - 34 + R() * 12); x.stroke(); } } }
  else for (let i = 0; i < 520; i++) { const a = R() * TAU, d = Math.sqrt(R()) * 108 * (.8 + .2 * Math.sin(a * 5 + kind)), g = 120 + R() * 135 | 0, s = (kind ? 8 : 6.5) + R() * 5; x.save(); x.translate(Math.cos(a) * d, Math.sin(a) * d); x.rotate(R() * TAU); x.fillStyle = `rgb(${g},${g * (.93 + R() * .07) | 0},${g * .85 | 0})`; x.beginPath(); if (kind === 1) for (let k = 0; k < 10; k++) { const q = k / 10 * TAU, r = k % 2 ? s * .55 : s * 1.25; x.lineTo(Math.cos(q) * r, Math.sin(q) * r); } else x.ellipse(0, 0, s, s * .72, 0, 0, TAU); x.fill(); x.restore(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  // smaller copies keep their leaves instead of fading away
  return t;
}
const uvBox = (g, u0, u1) => { const a = g.attributes.uv; for (let i = 0; i < a.count; i++) a.setX(i, u0 + a.getX(i) * (u1 - u0)); return g; };
function card(w, h, pos, rot, mid) { const g = uvBox(new THREE.PlaneGeometry(w, h), .502, .998), m = new THREE.Matrix4().compose(pos, new THREE.Quaternion().setFromEuler(rot), new THREE.Vector3(1, 1, 1)); g.applyMatrix4(m); const p = g.attributes.position, n = g.attributes.normal, v = new THREE.Vector3(); for (let i = 0; i < 4; i++) { v.fromBufferAttribute(p, i).sub(mid).normalize(); v.y += .25; v.normalize(); n.setXYZ(i, v.x, v.y, v.z); } return g; }
function limb(a, b, r0, r1, seg = 6) { const d = b.clone().sub(a), g = uvBox(new THREE.CylinderGeometry(r1, r0, d.length(), seg, 1, true), .01, .47); g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()), new THREE.Vector3(1, 1, 1))); return g; }
const P = (x, y, z) => new THREE.Vector3(x, y, z);
function tree(kind, v = 0) {
  const R = rng(5 + kind * 13), g = [], cards = [];
  if (kind === 2) { g.push(limb(P(0, -.6, 0), P(0, 9.6, 0), .3, .04)); for (let i = 0; i < 11; i++) { const y = 1.5 + i * .84, w = (5.6 * (1 - i / 11.6) ** .85 + .7) * (.84 + R() * .3); for (let k = 0; k < 3; k++) { const a = (k / 3 + i * .13) * Math.PI; const q = card(w * (.86 + R() * .28), w * .62, P((R() - .5) * .25, y + .3 + (R() - .5) * .3, (R() - .5) * .25), new THREE.Euler(-.12 + (R() - .5) * .16, a, (R() - .5) * .14), P(0, y - 1.2, 0)); cards.push(q); } } }
  else if (kind === 4) { // a palm: a leaning trunk and long leaves that hang
    let a = P(0, -.6, 0), top; for (let i = 0; i < 5; i++) { const t = (i + 1) / 5, b = P(t * t * 1.1, t * 7.2, t * .3); g.push(limb(a, b, .3 - i * .03, .27 - i * .03, 7)); a = top = b; }
    for (let i = 0; i < 13; i++) { const L = 3.5 + R() * .8, q = uvBox(new THREE.PlaneGeometry(1.75, L, 2, 4), .502, .998), p = q.attributes.position, n = q.attributes.normal, up = i < 4 ? 1.05 : i < 9 ? .55 : .05, A = i * 2.399963, c = Math.cos(A), d = Math.sin(A); for (let j = 0; j < p.count; j++) { const x = p.getX(j), t = p.getY(j) / L + .5, out = t * L * (.94 - .3 * t * (1 - up * .4)), y = up * t * 1.9 - t * t * 2.5 - Math.abs(x) * .42; p.setXYZ(j, top.x + c * out - d * x, top.y + y, top.z + d * out + c * x); const m = P(c * (.3 + t * .5), .85, d * (.3 + t * .5)).normalize(); n.setXYZ(j, m.x, m.y, m.z); } cards.push(q); } }
  else if (kind === 5) { // a giant cactus
    const knob = (p, r) => { const q = uvBox(new THREE.SphereGeometry(r, 10, 5, 0, TAU, 0, Math.PI / 2), .01, .47); q.translate(p.x, p.y, p.z); g.push(q); }, H = 5.4 + v * 1.1; g.push(limb(P(0, -.6, 0), P(0, H, 0), .4, .36, 12)); knob(P(0, H, 0), .36);
    for (const [a, y, up] of v ? [[.4, 2.1, 2.3], [3.3, 2.9, 1.6], [1.9, 3.6, 1.2]] : [[.2, 2.4, 1.9], [3.5, 1.8, 2.3]]) { const e = P(Math.cos(a) * 1.15, y + .25, Math.sin(a) * 1.15), t = P(e.x * 1.06, y + up, e.z * 1.06); g.push(limb(P(0, y, 0), e, .25, .26, 9), limb(P(e.x, e.y - .18, e.z), t, .27, .24, 9)); knob(t, .24); } }
  else if (kind === 6) { // a dead tree
    const grow = (a, d, L, r, n) => { const b = a.clone().addScaledVector(d, L); g.push(limb(a, b, r, r * .62, n > 1 ? 6 : 4)); if (n > 0) for (let i = 0; i < (n > 2 ? 4 : 3); i++) { const t = R() * TAU, k = .5 + R() * .5; grow(b.clone().addScaledVector(d, -L * R() * .3), d.clone().add(P(Math.cos(t) * k, .12 + R() * .3, Math.sin(t) * k)).normalize(), L * (.55 + R() * .2), r * .55, n - 1); } }; grow(P(0, -.6, 0), P(.05, 1, .03).normalize(), 3.6, .3, 3); }
  else if (kind === 3) for (let i = 0; i < 9; i++) { const a = R() * TAU; cards.push(card(1.5 + R() * .7, 1.2 + R() * .5, P(Math.cos(a) * .45, .5 + R() * .35, Math.sin(a) * .45), new THREE.Euler((R() - .5) * .6, R() * TAU, 0), P(0, -.1, 0))); }
  else {
    const tall = kind ? 3 : 4.6, mid = P(0, kind ? 5.7 : 6.8, 0), rx = kind ? 3.1 : 1.85, ry = kind ? 2.7 : 3.1; g.push(limb(P(0, -.6, 0), P(.1, tall, .05), kind ? .34 : .2, kind ? .22 : .14, 7)); g.push(limb(P(.1, tall, .05), P(0, mid.y + ry * .6, 0), kind ? .22 : .14, .03, 5));
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + R(); g.push(limb(P(.05, tall - .5 + i * .45, 0), P(Math.cos(a) * rx * .7, mid.y + (R() - .4) * ry * .7, Math.sin(a) * rx * .7), .1, .02, 4)); }
    // the crown is a heap of clumps, not one ball: each clump catches its own light
    const clumps = kind ? [[0, .42, 0, .6], [.62, .05, .1, .6], [-.5, .12, .42, .58], [-.2, -.12, -.62, .56], [.25, -.3, .55, .46], [-.62, -.32, -.18, .44]] : [[0, .72, 0, .42], [.3, .25, .15, .55], [-.35, .1, .2, .5], [.05, -.1, -.4, .52], [.15, -.55, .25, .46], [-.2, -.72, -.1, .36]];
    for (const [cx, cy, cz, cr] of clumps) { const m = P(cx * rx * .85, mid.y + cy * ry, cz * rx * .85), n = 8; for (let i = 0; i < n; i++) { const u = 1 - 2 * (i + .5) / n, a = i * 2.399963 + cx * 9, q = Math.sqrt(1 - u * u), k = cr * (.5 + R() * .4), w = (kind ? 2.35 : 1.6) * (.75 + R() * .5) * (.6 + cr * .75); cards.push(card(w, w * (.8 + R() * .3), P(m.x + Math.cos(a) * q * rx * k, m.y + u * ry * k * .85, m.z + Math.sin(a) * q * rx * k), new THREE.Euler((R() - .5) * 1.4, R() * TAU, (R() - .5) * 1.2), m.clone().multiplyScalar(.75).add(P(0, mid.y * .25 - .7, 0)))); } }
  }
  const all = [...g, ...cards], out = mergeGeometries(all), leafy = new Float32Array(out.attributes.position.count); let o = 0; all.forEach((q, i) => { leafy.fill(i >= g.length ? 1 : 0, o, o + q.attributes.position.count); o += q.attributes.position.count; }); out.setAttribute('leafy', new THREE.BufferAttribute(leafy, 1)); return out;
}
// leaves move in the wind, take the tint, and glow when the sun is behind them
const leaves = m => patch(m, s => {
  s.uniforms.uT = uT; s.vertexShader = 'uniform float uT; attribute float leafy; varying float vLeaf, vUp; varying vec3 vTint;\n' + s.vertexShader.replace('#include <begin_vertex>', `vec3 transformed = position; vLeaf = leafy; vUp = normal.y;
#ifdef USE_INSTANCING
  vec3 at = instanceMatrix[3].xyz; float g = sin(uT * 1.3 + at.x * .07 + at.z * .05) * .5 + .5; transformed.x += (sin(uT * 2.1 + at.x + position.y * .6) * .03 + g * .035) * position.y * leafy; transformed.y += sin(uT * 4.7 + position.x * 3. + at.z) * .035 * leafy;
#endif`).replace('#include <color_vertex>', `vTint = vec3(1.);
#ifdef USE_INSTANCING_COLOR
  vTint = mix(vec3(1.), instanceColor, leafy);
#endif`);
  s.fragmentShader = 'varying float vLeaf, vUp; varying vec3 vTint;\n' + s.fragmentShader.replace('#include <color_fragment>', 'float pale = diffuseColor.g; diffuseColor.rgb *= vTint;' + (MAP.snow ? `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.80, .86, .95) * (.75 + pale * .4), ${SNOW} * vLeaf * smoothstep(.05, .75, vUp + (pale - .45) * 1.3));` : '')).replace('#include <alphatest_fragment>', 'float fw = max(fwidth(diffuseColor.a), .0001); if (vLeaf > .5 && (diffuseColor.a - .42) / fw + .5 < .5) discard; diffuseColor.a = 1.;')
    .replace('#include <normal_fragment_begin>', 'vec3 normal = normalize(vNormal), nonPerturbedNormal = normal; float faceDirection = 1.;')
    .replace('#include <opaque_fragment>', `vec3 sv = (viewMatrix * vec4(${S}, 0.)).xyz; float back = pow(max(dot(normalize(vViewPosition), -sv), 0.), 3.); outgoingLight += diffuseColor.rgb * vec3(1., .8, .45) * (back * 1.7 + .13) * vLeaf;\n#include <opaque_fragment>`).replace('uniform vec3 diffuse;', 'uniform vec3 diffuse;\n#ifndef FLAT_SHADED\n#endif');
});
const TINTS = MAP.tints.map(l => l.map(c => new THREE.Color(c)));

const CHAR = new THREE.Color('#4a2a14');
export class Wood {
  constructor(w, scene, r, o = {}) {
    this.w = w; this.near = o.near || 95; this.at = P(1e9, 0, 0); this.kinds = [0, 1, 2, 3].map(k => {
      const list = w.trees.filter(t => t.k === k), sort = SORT[MAP.trees[k]], geo = tree(sort, k), map = sheet(sort), mat = leaves(new THREE.MeshLambertMaterial({ map, side: THREE.DoubleSide, alphaTest: .42 })), max = k === 3 ? 260 : 420, mesh = new THREE.InstancedMesh(geo, mat, max);
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(max * 3), 3); mesh.castShadow = k !== 3; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.count = 0; mesh.customDepthMaterial = patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: .42 }), s => { s.vertexShader = 'attribute float leafy; varying float vLeaf;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = leafy;'); s.fragmentShader = 'varying float vLeaf;\n' + s.fragmentShader.replace('#include <alphatest_fragment>', 'if (vLeaf > .5 && diffuseColor.a < .42) discard;'); }); scene.add(mesh);
      for (const t of list) { t.y = w.height(t.x, t.z); t.m = new THREE.Matrix4().compose(P(t.x, t.y, t.z), new THREE.Quaternion().setFromEuler(new THREE.Euler((t.t - .5) * .1, t.t * 40, 0)), P(t.s, t.s * (.9 + (t.t * 7 % 1) * .25), t.s)); t.c = t.burn ? CHAR : TINTS[k][Math.floor(t.t * 97) % TINTS[k].length]; }
      const far = k === 3 ? null : this.flat(list, geo, mat, sort, r, scene); return { list, mesh, max, far, geo, mat };
    });
    this.stones(w, scene); fillMirror(w); if (o.grass !== 0) this.grass(w, scene, o.grass || 9000);
  }
  // far trees are flat pictures of the near ones
  flat(list, geo, mat, k, r, scene) {
    const T = new THREE.WebGLRenderTarget(192, 256, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 }), s = new THREE.Scene(), b = geo.boundingBox || (geo.computeBoundingBox(), geo.boundingBox), hw = Math.max(b.max.x, b.max.z) * 1.02, top = b.max.y * 1.02, cam = new THREE.OrthographicCamera(-hw, hw, top, 0, .1, 60); cam.position.set(0, 0, 30);
    s.add(new THREE.Mesh(geo, patch(new THREE.MeshBasicMaterial({ map: mat.map, side: THREE.DoubleSide, alphaTest: .4 }), q => { q.vertexShader = 'attribute float leafy; varying float vL; varying vec3 vNn;\n' + q.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvL = leafy; vNn = normal;'); q.fragmentShader = 'varying float vL; varying vec3 vNn;\n' + q.fragmentShader.replace('#include <alphatest_fragment>', 'if (vL > .5 && diffuseColor.a < .4) discard;').replace('#include <opaque_fragment>', 'gl_FragColor = vec4(vec3(dot(diffuseColor.rgb, vec3(.33))) , 1.); gl_FragColor.gb = vec2(vL, vNn.y * .5 + .5);').replace('#include <tonemapping_fragment>', '').replace('#include <colorspace_fragment>', ''); })));
    const old = r.getRenderTarget(), cc = r.getClearColor(new THREE.Color()), ca = r.getClearAlpha(); r.setRenderTarget(T); r.setClearColor(0x808000, 0); r.clear(); r.render(s, cam); r.setRenderTarget(old); r.setClearColor(cc, ca);
    const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const I = new Float32Array(list.length * 4), J = new Float32Array(list.length * 4); list.forEach((t, i) => { I.set([t.x, t.y, t.z, t.s], i * 4); J.set([t.c.r, t.c.g, t.c.b, this.w.texA[this.w.cell(t.x, t.z) * 4 + 3] / 255], i * 4); }); g.setAttribute('aP', new THREE.InstancedBufferAttribute(I, 4)); g.setAttribute('aC', new THREE.InstancedBufferAttribute(J, 4)); g.instanceCount = list.length;
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ fog: true, defines: { BARK: ['vec3(.75, .7, .6)', 0, 0, 0, 'vec3(.9, .72, .52)', 'vec3(.78, 1.5, .52)', 'vec3(.95, .78, .64)'][k] || 'vec3(.3, .24, .19)' }, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), tM: { value: T.texture }, uN: this.uN ||= { value: P(0, 0, 0) } }, vertexShader: `attribute vec4 aP, aC; varying vec2 vUv; varying vec4 vC; varying float vSide; uniform vec3 uN; #include <fog_pars_vertex>
void main(){ vC = aC; float d = distance(aP.xz, uN.xy); vec3 toC = cameraPosition - aP.xyz; vec2 f = normalize(toC.xz + .0001); vec3 rt = vec3(f.y, 0., -f.x); vUv = vec2(position.x * .5 + .5, position.y); vSide = dot(rt, ${S}); vec3 wp = aP.xyz + (rt * position.x * ${hw.toFixed(2)} + vec3(0., position.y * ${top.toFixed(2)}, 0.)) * aP.w; vec4 mvPosition = viewMatrix * vec4(wp, 1.); gl_Position = d < uN.z ? vec4(2., 2., 2., 1.) : projectionMatrix * mvPosition;
#include <fog_vertex>
}`.replace(/ #include/g, '\n#include'), fragmentShader: `uniform sampler2D tM; varying vec2 vUv; varying vec4 vC; varying float vSide;\n#include <fog_pars_fragment>
void main(){ vec4 t = texture2D(tM, vUv); if (t.a < .45) discard; t.rgb /= t.a; float side = (vUv.x * 2. - 1.) * vSide, l = clamp(.5 + side * .6 + (t.b - .5) * .7, .12, 1.2) * vC.a, back = pow(max(dot(normalize(vAir), ${S}), 0.), 3.); vec3 base = t.r * mix(BARK, vC.rgb, t.g); ${MAP.snow ? `base = mix(base, vec3(.80, .86, .95) * (.55 + t.r * .6), ${SNOW} * t.g * smoothstep(.5, .85, t.b + (t.r - .45) * .6));` : ''} vec3 c = base * (mix(${v3(DOWNLIGHT)}, ${v3(UPLIGHT)}, .3 + t.b * .5) + ${v3(SUNLIGHT)} * l + vec3(1., .8, .45) * (back * 1.5 * vC.a + .13) * t.g); gl_FragColor = vec4(c, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}` })); m.frustumCulled = false; scene.add(m); return m;
  }
  stones(w, scene) {
    this.rocks = [0, 1, 2].map(k => {
      const g0 = new THREE.IcosahedronGeometry(1, 3); g0.deleteAttribute('uv'); g0.deleteAttribute('normal'); const g = mergeVertices(g0, 1e-3), p = g.attributes.position, v = P(0, 0, 0), cuts = [], R = rng(31 + k); for (let i = 0; i < 9; i++) cuts.push([P(R() - .5, R() - .35, R() - .5).normalize(), .62 + R() * .25]);
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); for (const [n, d] of cuts) { const o = v.dot(n) - d; if (o > 0) v.addScaledVector(n, -o * .92); } v.multiplyScalar(1.14 + .07 * noise(v.x * 3 + k * 9, v.y * 3 + v.z * 2)); v.y *= .82; p.setXYZ(i, v.x, v.y, v.z); } g.computeVertexNormals();
      const l = w.rocks.filter(o => o.k === k), m = new THREE.InstancedMesh(g, this.stoneMat ||= patch(new THREE.MeshLambertMaterial({ color: MAP.stone }), s => { s.uniforms.tN = { value: detail() }; s.vertexShader = 'varying vec3 vO, vNo;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvO = (instanceMatrix * vec4(position, 1.)).xyz; vNo = normalize(mat3(instanceMatrix) * normal);'); s.fragmentShader = 'uniform sampler2D tN; varying vec3 vO, vNo;\n' + s.fragmentShader.replace('#include <map_fragment>', 'vec3 an = abs(vNo); vec4 t = an.y > .6 ? texture2D(tN, vO.xz * .35) : an.x > an.z ? texture2D(tN, vO.zy * .35) : texture2D(tN, vO.xy * .35); vec4 t2 = texture2D(tN, (vO.xz + vO.yy) * .09); diffuseColor.rgb *= .55 + .55 * t.r + .35 * (t.g - .5) + .2 * t.b; diffuseColor.rgb = mix(diffuseColor.rgb, ' + v3(MAP.stoneTop) + ', ' + (MAP.land.cap ? 'smoothstep(.3, .62, vNo.y + (t.r - .5) * .5) * .95' : 'smoothstep(.35, .8, vNo.y) * smoothstep(.45, .65, t2.r) * .75') + ');'); }), l.length);
      l.forEach((o, i) => { m.setMatrixAt(i, new THREE.Matrix4().compose(P(o.x, w.height(o.x, o.z) + o.s * .12, o.z), new THREE.Quaternion().setFromEuler(new THREE.Euler((o.t - .5) * .5, o.a, 0)), P(o.s, o.s * (.75 + o.t * .4), o.s))); }); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); m.frustumCulled = false; scene.add(m); return m;
    });
  }
  // grass grows around the camera only, always in the same places
  grass(w, scene, count) {
    const { A, B, C, H } = maps(w), g = new THREE.InstancedBufferGeometry(), p = [], q = [], R = rng(9); for (let b = 0; b < 6; b++) { const a = b / 6 * TAU + R(), x = Math.cos(a) * .13 * R() * 2, z = Math.sin(a) * .13 * R() * 2, dx = Math.cos(a + 1.6) * .035, dz = Math.sin(a + 1.6) * .035, h = .32 + R() * .3, lx = Math.cos(a) * .2, lz = Math.sin(a) * .2; p.push(x - dx, 0, z - dz, x + dx, 0, z + dz, x + lx, h, z + lz); q.push(0, 0, 1); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('tip', new THREE.Float32BufferAttribute(q, 1)); const D = 88, off = new Float32Array(count * 3), O = rng(4); for (let i = 0; i < count; i++) off.set([O() * D, O() * D, O()], i * 3); g.setAttribute('aO', new THREE.InstancedBufferAttribute(off, 3)); g.instanceCount = count;
    const m = this.grassMat = new THREE.ShaderMaterial({ fog: true, side: THREE.DoubleSide, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), tA: { value: A }, tB: { value: B }, tC: { value: C }, tH: { value: H }, tN: { value: detail() }, uT, uC: { value: new THREE.Vector2() } }, vertexShader: `attribute vec3 aO; attribute float tip; uniform sampler2D tA, tB, tC, tN; uniform highp sampler2D tH; uniform float uT; uniform vec2 uC; varying vec3 vCol;
#include <fog_pars_vertex>
float H(vec2 p){ vec2 f = (p + ${HALF.toFixed(1)}) / ${CELL.toFixed(1)}; ivec2 i = ivec2(floor(f)); f = fract(f); float a = texelFetch(tH, i, 0).r, b = texelFetch(tH, i + ivec2(1, 0), 0).r, c = texelFetch(tH, i + ivec2(0, 1), 0).r, d = texelFetch(tH, i + ivec2(1, 1), 0).r; return f.x + f.y < 1. ? a + f.x * (b - a) + f.y * (c - a) : d + (1. - f.x) * (c - d) + (1. - f.y) * (b - d); }
void main(){ vec2 at = uC + mod(aO.xy - uC, ${D.toFixed(1)}) - ${(D / 2).toFixed(1)}; at = aO.xy + floor((uC - aO.xy) / ${D.toFixed(1)} + .5) * ${D.toFixed(1)}; vec2 uv = (at + ${(HALF + CELL / 2).toFixed(1)}) / ${(N * CELL).toFixed(1)}; vec4 a = textureLod(tA, uv, 0.), b = textureLod(tB, uv, 0.); vec4 n = textureLod(tN, at * .043, 0.), big = textureLod(tN, at * .0061, 0.);
  float side = max(abs(a.b - .5) * 32., textureLod(tC, uv, 0.).r * 16. - 1.2), d = distance(at, uC), k = smoothstep(${MAP.town ? '10., 11.5' : '6., 8.5'}, side + (n.r - .5) * 3.) * (1. - smoothstep(.2, .42, b.r)) * (1. - smoothstep(.35, .6, b.g)) * (1. - smoothstep(${(D * .3).toFixed(1)}, ${(D * .49).toFixed(1)}, d)); float s = k * (.45 + aO.z * .85 + smoothstep(.5, .8, n.r) * .6); float ang = aO.z * 50.; vec3 p = position * vec3(1.5, 1.35, 1.5) * s; p.xz = mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * p.xz; p.x += tip * (sin(uT * 2.3 + at.x * .4 + at.y * .3) * .07 + .05) * s; vec3 wp = vec3(at.x, H(at) - .03, at.y) + p; vec4 mvPosition = viewMatrix * vec4(wp, 1.); gl_Position = s < .06 ? vec4(2., 2., 2., 1.) : projectionMatrix * mvPosition;
  vec3 c = mix(${v3(MAP.blades[0])}, ${v3(MAP.blades[1])}, clamp(smoothstep(.3, .72, big.r * .55 + n.r * .5) + aO.z * .4 - .1, 0., 1.)); float l = a.a * mix(.55, 1., b.a); vCol = c * (tip * .75 + .42) * (${v3([.42 * UPLIGHT[0] / .17, .46 * UPLIGHT[1] / .237, .52 * UPLIGHT[2] / .354])} + ${v3([1.5 * SUNLIGHT[0] / 1.305, 1.2 * SUNLIGHT[1] / .877, .78 * SUNLIGHT[2] / .459])} * l); vCol = pow(vCol / (vCol * .42 + .72), vec3(1. / 2.2));
#include <fog_vertex>
}`, fragmentShader: 'varying vec3 vCol;\n#include <fog_pars_fragment>\nvoid main(){ gl_FragColor = vec4(vCol, 1.);\n#include <fog_fragment>\n}' });
    const mesh = this.grassMesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; scene.add(mesh);
  }
  update(cam, fwd) {
    const c = this.at, x = cam.x + fwd.x * 28, z = cam.z + fwd.z * 28; if (this.grassMat) this.grassMat.uniforms.uC.value.set(cam.x + fwd.x * 34, cam.z + fwd.z * 34);
    if (Math.hypot(c.x - x, c.z - z) < 7) return; c.set(x, 0, z); const R = this.near, R2 = R * R;
    for (const { list, mesh, max } of this.kinds) { let n = 0; for (const t of list) { const d = (t.x - x) ** 2 + (t.z - z) ** 2; if (d < R2 && n < max) { mesh.setMatrixAt(n, t.m); mesh.setColorAt(n, t.c); n++; } } mesh.count = n; mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor.needsUpdate = true; }
    this.uN.value.set(x, z, R);
  }
}

/* ---- signs, fences and the start line ---- */
export function board(text, bg, fg, w = 512, h = 128) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = bg; x.fillRect(0, 0, w, h); for (let i = 0; i < 90; i++) { x.fillStyle = `rgba(40,20,0,${Math.random() * .09})`; x.fillRect(0, Math.random() * h, w, 1 + Math.random() * 3); } x.fillStyle = fg; x.font = `900 ${h * .62}px system-ui, sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, w / 2, h * .54, w * .92); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
export function props(w, scene) {
  const wood = new THREE.MeshLambertMaterial({ color: '#7a5a3a' }), post = [], M = new THREE.Matrix4(), add = (g, x, y, z, a) => post.push(g.applyMatrix4(M.makeRotationY(a).setPosition(x, y, z)));
  // sharp corners get arrow boards on the outside
  const arrows = []; const free = (p, d) => Math.abs(w.D[w.cell(p.x, p.z)]) > ROAD_W + d && !w.houses.some(o => w.into(o, p.x, p.z) < 1);
  for (let s = 0; s < w.E; s += 1) { const k = w.curve[s]; if (Math.abs(k) > .0145 && s % 13 === 0) { const side = -Math.sign(k) * (ROAD_W + 3.4), p = w.at(s, side), y = w.height(p.x, p.z); if (w.water(p.x, p.z) > -90 || !free(p, 2)) continue; arrows.push([p.x, y, p.z, p.a + Math.PI + Math.sign(k) * .5, k > 0]); add(new THREE.BoxGeometry(.12, 1.3, .12), p.x, y + .5, p.z, p.a); } }
  const geo = new THREE.PlaneGeometry(1.7, .75), mk = dir => new THREE.InstancedMesh(geo, new THREE.MeshLambertMaterial({ map: board(dir ? '❯ ❯ ❯' : '❮ ❮ ❮', '#e8b321', '#1d160c', 512, 220), side: THREE.DoubleSide }), arrows.length); for (const dir of [true, false]) { const l = arrows.filter(a => a[4] === dir), m = mk(dir); l.forEach((a, i) => m.setMatrixAt(i, M.makeRotationY(a[3]).setPosition(a[0] + Math.sin(a[3]) * .08, a[1] + 1.15, a[2] + Math.cos(a[3]) * .08))); m.count = l.length; m.castShadow = true; m.frustumCulled = false; scene.add(m); }
  // log gates at the passes, a banner at the start
  const arch = (s, text, bg, fg, tall) => { const q = w.spot(s), hw = ROAD_W + 1.9, y = w.height(q.x, q.z), rx = -Math.cos(q.a), rz = Math.sin(q.a); for (const e of [-1, 1]) { const x = q.x + rx * hw * e, z = q.z + rz * hw * e, b = w.height(x, z); add(new THREE.CylinderGeometry(.2, .26, tall + 1.6 + y - b, 8).translate(0, (tall + 1.6 + y - b) / 2 - .8, 0), x, b, z, 0); } add(new THREE.CylinderGeometry(.16, .18, hw * 2 + 1.4, 8).rotateZ(Math.PI / 2), q.x, y + tall + .2, q.z, q.a); add(new THREE.CylinderGeometry(.13, .14, hw * 2 + .6, 8).rotateZ(Math.PI / 2), q.x, y + tall - 1.35, q.z, q.a); for (const f of [0, Math.PI]) { const m = new THREE.Mesh(new THREE.PlaneGeometry(hw * 1.55, 1.3), new THREE.MeshLambertMaterial({ map: board(text, bg, fg, 1024, 128) })); m.position.set(q.x + Math.sin(q.a + f) * .2, y + tall - .58, q.z + Math.cos(q.a + f) * .2); m.rotation.y = q.a + f; m.castShadow = true; scene.add(m); } return [q, y]; };
  arch(0, 'START  ·  FINISH', '#b8321d', '#fff4dd', 5.6); w.gates.slice(1).forEach((g, i) => arch(g.s, MAP.valleys[(i + 1) % 6].toUpperCase(), '#5b4029', '#f4dfb4', 5.2));
  arch(w.canyon.s - 98, MAP.leapText, '#c2571a', '#fff4dd', 5.4);
  // where the road splits: a big board on each side, and a signpost between the two roads
  const fence = [[w.L - 130, w.L - 14], [14, 120], [w.sAt(222), w.sAt(256)]], names = (x, y, z, a, wide, text, bg) => { for (const e of [-1, 1]) add(new THREE.CylinderGeometry(.1, .12, 4, 7), x + Math.cos(a) * wide * .42 * e, y + 1.2, z - Math.sin(a) * wide * .42 * e, 0); const m = new THREE.Mesh(new THREE.BoxGeometry(wide, wide * .24, .1), new THREE.MeshLambertMaterial({ map: board(text, bg, '#fff4dd', 1024, 246) })); m.position.set(x + Math.sin(a) * .19, y + 2.6, z + Math.cos(a) * .19); m.rotation.y = a; m.castShadow = true; scene.add(m); };
  for (const f of w.forks) {
    const [main, side] = f.names.map(n => n.toUpperCase()), texts = f.side > 0 ? [['❮ ' + main, '#2f6a3c'], [side + ' ❯', '#a8431a']] : [['❮ ' + side, '#a8431a'], [main + ' ❯', '#2f6a3c']];
    [-1, 1].forEach((e, i) => { const p = w.spot(f.a - 26, e * (ROAD_W + 4.6)), y = w.height(p.x, p.z); if (w.water(p.x, p.z) < -90) names(p.x, y, p.z, p.a + Math.PI, 4.6, ...texts[i]); });
    const j = f.sep.findIndex(d => d > 19); if (j > 0) { const p = w.at(f.base + j, -f.side * f.sep[j] / 2), y = w.height(p.x, p.z); names(p.x, y, p.z, p.a + Math.PI, 5.4, texts.map(t => t[0]).join('   '), '#5b4029'); }
  }
  // the ramps: planks on beams, held up by posts, with a painted edge
  const planks = [], red = [], beam = (g, l, j, u, v, y, a) => l.push(g.applyMatrix4(M.makeRotationFromEuler(new THREE.Euler(-a, Math.atan2(j.tx, j.tz), 0, 'YXZ')).setPosition(j.x + j.tx * u - j.tz * v, y, j.z + j.tz * u + j.tx * v)));
  for (const j of w.jumps) {
    const at = u => { const q = u / j.run + 1; return [j.y0 + j.m * j.run * q + j.rise * q * q, Math.atan(j.m + 2 * j.rise * q / j.run)]; };
    for (let u = -j.run + .2, i = 0; u < 0; u += .46, i++) { const [y, a] = at(u); beam(new THREE.BoxGeometry(DECK_W * 2 + noise(i * 1.7, j.s) * .3, .09, .41), planks, j, u, noise(i * 2.3, j.s + 9) * .1, y - .045, a); }
    for (const v of [-DECK_W + .5, 0, DECK_W - .5]) for (let u = -j.run * (j.bridge ? 1 : .6); u < -.8; u += 1.5) { const [y, a] = at(u + .7); beam(new THREE.BoxGeometry(.18, .26, 1.7), post, j, u + .7, v, y - .22, a); }
    for (const u of [-.4, -3.2, -6]) for (const v of [-DECK_W + .5, 0, DECK_W - .5]) { const y = at(u)[0], b = w.land(j.x + j.tx * u - j.tz * v, j.z + j.tz * u + j.tx * v), h = Math.min(y - b, 5) + .6; if (h > .75) beam(new THREE.CylinderGeometry(.13, .15, h, 7), post, j, u, v, y - .15 - h / 2, 0); }
    if (j.bridge) { // a bridge: rails, and beams that cross
      for (const v of [-DECK_W - .1, DECK_W + .1]) for (let u = -j.run + .3, i = 0; u < 0; u += 2.4, i++) { const y = at(u)[0], n = at(Math.min(0, u + 1.2)); beam(new THREE.BoxGeometry(.2, 2.6, .2), post, j, u, v, y + .7, 0); if (u + 2.4 > .2) continue; for (const h of [.55, 1.1, 1.9]) beam(new THREE.BoxGeometry(.1, .2, 2.5), post, j, u + 1.2, v, n[0] + h, n[1]); beam(new THREE.BoxGeometry(.09, .16, 2.9), post, j, u + 1.2, v, n[0] + 1, i % 2 ? .55 : -.55); beam(new THREE.BoxGeometry(.16, .26, 3.6), post, j, u + 1.2, v * .98, n[0] - 1.1, i % 2 ? .85 : -.85); }
      continue; }
    // a red and white edge says: this is where it ends
    for (let v = -DECK_W + .45, i = 0; v < DECK_W; v += .9, i++) { const [y, a] = at(-.25); beam(new THREE.BoxGeometry(.88, .1, .5), i % 2 ? red : planks, j, -.25, v, y - .035, a); }
    for (const v of [-DECK_W - .15, DECK_W + .15]) for (const u of [-j.run + 1, -j.run / 2, -.8]) { const y = at(u)[0]; beam(new THREE.BoxGeometry(.16, 1.5, .16), red, j, u, v, y + .45, 0); }
  }
  for (const [l, color] of [[planks, '#a88a62'], [red, '#b8321d']]) { const g = mergeGeometries(l.map(q => q.toNonIndexed())), n = g.attributes.position.count, c = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.fill(.78 + .3 * ((Math.sin(Math.floor(i / 36) * 91.7) * 43758.5) % 1 + 1) % 1 * .6, i * 3, i * 3 + 3); g.setAttribute('color', new THREE.BufferAttribute(c, 3)); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color, vertexColors: true })); m.castShadow = m.receiveShadow = true; scene.add(m); }
  // chequered line, following the ground
  const c = document.createElement('canvas'); c.width = 64; c.height = 16; const x = c.getContext('2d'); for (let j = 0; j < 4; j++) for (let i = 0; i < 16; i++) { x.fillStyle = (i + j) % 2 ? '#efe9dc' : '#221c16'; x.fillRect(i * 4, j * 4, 4, 4); } const t = new THREE.CanvasTexture(c); t.magFilter = THREE.NearestFilter; t.colorSpace = THREE.SRGBColorSpace;
  const lg = new THREE.PlaneGeometry(ROAD_W * 2, 2, 12, 2).rotateX(-Math.PI / 2), q = w.spot(0); lg.applyMatrix4(M.makeRotationY(q.a).setPosition(q.x, 0, q.z)); const pa = lg.attributes.position; for (let i = 0; i < pa.count; i++) pa.setY(i, w.height(pa.getX(i), pa.getZ(i)) + .03); const line = new THREE.Mesh(lg, new THREE.MeshLambertMaterial({ map: t, transparent: true, opacity: .8, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); line.receiveShadow = true; scene.add(line);
  // a rail fence along the start meadow and the Golden Mile
  if (!MAP.town && MAP.id !== 'volcano') for (const [a, b] of MAP.id === 'autumn' ? fence : fence.slice(0, 2)) for (let s = a; s < b; s += 4) for (const e of [-1, 1]) { const p = w.spot(s, e * (ROAD_W + 4.4)), n = w.spot(s + 4, e * (ROAD_W + 4.4)), y0 = w.height(p.x, p.z), y1 = w.height(n.x, n.z); if (Math.abs(y1 - y0) > 1.6 || w.G[w.cell(p.x, p.z)] < 16 || w.G[w.cell(n.x, n.z)] < 16 || w.water(p.x, p.z) > -90 || w.water(n.x, n.z) > -90 || !free(p, 3.4) || !free(n, 3.4)) continue; add(new THREE.BoxGeometry(.13, 1.5, .13), p.x, y0 + .35, p.z, p.a); const L = Math.hypot(n.x - p.x, n.z - p.z), tilt = Math.atan2(y1 - y0, L), dir = Math.atan2(n.x - p.x, n.z - p.z); for (const h of [.5, .92]) post.push(new THREE.BoxGeometry(.06, .13, L + .1).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-tilt, dir, 0, 'YXZ')).setPosition((p.x + n.x) / 2, (y0 + y1) / 2 + h, (p.z + n.z) / 2))); }
  const all = new THREE.Mesh(mergeGeometries(post.map(g => { g = g.index ? g.toNonIndexed() : g; return g; })), wood); all.castShadow = all.receiveShadow = true; scene.add(all);
  void clamp;
}
