// What the troubles on the road look like: flames and smoke, the oil, the fallen trees, the burning truck, and signs that warn.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ROAD_W } from './world.js';
import { MAP } from './maps.js';
import { rng, TAU, lerp } from './util.js';
import { uT, detail } from './look.js';
import { board } from './wood.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), fog = o => ({ ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uT, ...o });

/* ---- fire. The graphics card moves every flame by itself, so it costs the phone's processor nothing. ---- */
function blaze(list, scene) {
  const R = rng(41), rows = [];
  // smoke first, so flames are always drawn over it
  for (const f of list) if (f.smoke) for (let i = 0; i < 9; i++) rows.push([f.x, f.y + f.h * .5, f.z, f.w, i / 9 + R() * .08, R(), 13 + f.h * 2.4, 1]);
  for (const f of list) if (!f.plume) for (let i = 0; i < 9; i++) rows.push([f.x, f.y - .25, f.z, f.w, i / 9 + R() * .1, R(), f.h, 0]);
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aP', new THREE.InstancedBufferAttribute(new Float32Array(rows.flatMap(r => r.slice(0, 4))), 4)); g.setAttribute('aQ', new THREE.InstancedBufferAttribute(new Float32Array(rows.flatMap(r => r.slice(4))), 4)); g.instanceCount = rows.length;
  const mid = V(0, 0, 0); for (const f of list) mid.add(V(f.x, f.y, f.z)); mid.multiplyScalar(1 / list.length); g.boundingSphere = new THREE.Sphere(mid, Math.max(...list.map(f => mid.distanceTo(V(f.x, f.y, f.z)))) + (list[0].plume ? 330 : 34));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ fog: true, transparent: true, depthWrite: false, uniforms: { ...fog(), tN: { value: detail() } }, vertexShader: `attribute vec4 aP, aQ; uniform float uT; varying vec2 vQ; varying vec4 vF;
#include <fog_pars_vertex>
void main(){ float smoke = aQ.w, t = fract(uT * mix(.75 + aQ.y * .5, .1 + aQ.y * .04, smoke) + aQ.x), a = aQ.y * 40. + floor(uT * .6 + aQ.x) * 2.4; vec3 p = aP.xyz; vec2 dir = vec2(cos(a), sin(a)); float size, k;
  if (smoke > .5) { p.y += t * aQ.z; p.xz += dir * aP.w * (.4 + t * 1.6) + vec2(.8, .35) * t * t * 9.; size = aP.w * (1. + t * 3.4); k = smoothstep(0., .14, t) * (1. - smoothstep(.35, 1., t)); }
  else { p.y += t * aQ.z * (.65 + aQ.y * .5); p.xz += dir * aP.w * .62 * (1. - t * .75) + vec2(sin(uT * 5. + aQ.x * 30.), cos(uT * 4.3 + aQ.y * 30.)) * .16 * t * aP.w; size = aP.w * mix(.8, .3, t) * (.85 + .3 * aQ.y); k = smoothstep(0., .1, t) * (1. - smoothstep(.6, 1., t)); }
  vQ = position.xy; vF = vec4(t, k, smoke, aQ.y * 17. + aQ.x * 5.); vec4 mvPosition = viewMatrix * vec4(p, 1.); float far = length(mvPosition.xyz); mvPosition.xyz *= 1. - min(aP.w * 1.9, far * .5) / far; /* in front of what is burning */ mvPosition.xy += position.xy * size * (smoke > .5 ? vec2(1.) : vec2(.8, 1.45)); gl_Position = projectionMatrix * mvPosition;
#include <fog_vertex>
}`, fragmentShader: `uniform float uT; uniform sampler2D tN; varying vec2 vQ; varying vec4 vF;
#include <fog_pars_fragment>
void main(){ vec2 q = vQ; float puff = texture2D(tN, q * .11 + vF.w * vec2(.37, .61) - vec2(0., uT * .013)).r - .5, lick = texture2D(tN, q * vec2(.2, .1) + vF.w * vec2(.53, .29) - vec2(0., uT * .22)).r - .5; float n = sin(q.x * 5. + vF.w + sin(q.y * 4. - uT * 6. + vF.w) * 1.3) * sin(q.y * 4.5 - uT * 5. + vF.w * 2.);
  if (vF.z > .5) { float d = length(q) + puff * 1.5 * (1. - smoothstep(.8, 1., length(q)) * step(puff, 0.)), a = smoothstep(1., .1, d) * smoothstep(1., .75, length(q)) * vF.y * .5; if (a < .01) discard; vec3 c = mix(vec3(.13, .115, .11), vec3(.36, .34, .34), vF.x) * (1. + .22 * q.y); c = mix(c, vec3(.75, .3, .08), (1. - smoothstep(0., .22, vF.x)) * .6); gl_FragColor = vec4(c, a); }
  else { q.x *= 1. + max(q.y, -.2) * .95; q.x += n * .16 * (q.y + 1.); float d = length(q) + max(lick * 1.3, -.25), a = smoothstep(.95, .4, d) * smoothstep(1., .8, max(abs(vQ.x), abs(vQ.y))) * vF.y; if (a < .01) discard; float hot = clamp(1.25 - d * 1.1 - vF.x * .85, 0., 1.); vec3 c = mix(vec3(.72, .13, .02), vec3(1., .5, .06), smoothstep(.0, .45, hot)); c = mix(c, vec3(1., .93, .55), smoothstep(.45, .95, hot)); gl_FragColor = vec4(c, a * .92); }
#include <fog_fragment>
}` })); m.renderOrder = 3; scene.add(m); return m;
}

/* ---- something spilled on the ground: a sheet that follows it ---- */
function spill(w, x, z, r, seed, burnt) {
  const n = Math.ceil(r * 1.15 / .55), p = [], u = [], ix = []; for (let j = -n; j <= n; j++) for (let i = -n; i <= n; i++) { const a = i / n, b = j / n, px = x + a * r * 1.15, pz = z + b * r * 1.15; p.push(px, w.land(px, pz) + (burnt ? .03 : .045), pz); u.push(a * 1.15, b * 1.15, seed); } const m = n * 2 + 1; for (let j = 0; j < m - 1; j++) for (let i = 0; i < m - 1; i++) { const k = j * m + i; ix.push(k, k + m, k + 1, k + 1, k + m, k + m + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('at', new THREE.Float32BufferAttribute(u, 3)); g.setIndex(ix); return g;
}
const sheet = (geos, kind, burnt = kind === 'burnt') => new THREE.Mesh(mergeGeometries(geos), new THREE.ShaderMaterial({ fog: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8, uniforms: fog(), vertexShader: 'attribute vec3 at; varying vec3 vA, vP;\n#include <fog_pars_vertex>\nvoid main(){ vA = at; vP = position; vec4 mvPosition = viewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}', fragmentShader: `varying vec3 vA, vP;
#include <fog_pars_fragment>
void main(){ float an = atan(vA.y, vA.x), s = vA.z, d = length(vA.xy) + .07 * sin(an * 3. + s) + .05 * sin(an * 7. + s * 2.) + .025 * sin(an * 13. + s * 5.); 
${kind === 'ice' ? `float a = smoothstep(1., .82, d); if (a < .01) discard; vec3 e = normalize(cameraPosition - vP); float f = pow(1. - max(e.y, 0.), 3.), v = sin(vP.x * 2.3 + sin(vP.z * 1.9) * 1.6) * sin(vP.z * 2.7 + sin(vP.x * 1.3) * 1.8), line = smoothstep(.06, .0, abs(v)) * .3; vec3 c = mix(vec3(.36, .58, .74), vec3(.80, .90, .97), f * .8 + line); vec3 h = normalize(e + normalize(vec3(.62, .52, -.55))); c += vec3(1., .9, .75) * pow(max(h.y, 0.), 220.) * .9; gl_FragColor = vec4(c, a * .9);` : burnt ? 'float a = smoothstep(1., .35, d) * .82; if (a < .01) discard; gl_FragColor = vec4(vec3(.055, .045, .04) + .03 * sin(vP.x * 9.) * sin(vP.z * 8.), a);' : `float a = smoothstep(1., .93, d); if (a < .01) discard; vec3 e = normalize(cameraPosition - vP); vec2 r = vec2(sin(vP.x * 1.7 + vP.z * .6), cos(vP.z * 1.9 - vP.x * .5)) * .035; vec3 nn = normalize(vec3(r.x, 1., r.y)); float f = pow(1. - max(dot(e, nn), 0.), 4.); float band = d * 9. + sin(vP.x * 1.3 + s) * 1.2 + sin(vP.z * 1.6) * 1.2 + f * 6.; vec3 rain = .5 + .5 * cos(band + vec3(0., 2.1, 4.2)); vec3 c = vec3(.014, .012, .013) + rain * (.07 + .16 * smoothstep(.3, .9, d)) * (.35 + .65 * f) + vec3(.42, .46, .52) * f * .3; vec3 h = normalize(e + normalize(vec3(.62, .52, -.55))); c += vec3(1., .85, .6) * pow(max(dot(nn, h), 0.), 180.); gl_FragColor = vec4(c, a * .96);`}
#include <fog_fragment>
}` }));

/* ---- the truck, from boxes and drums that carry their own colour ---- */
const parts = () => { const l = [], E = new THREE.Euler(), put = (g, x, y, z, c, r = [0, 0, 0]) => { g = g.index ? g.toNonIndexed() : g; g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(E.set(...r)).setPosition(x, y, z)); const n = g.attributes.position.count, k = new THREE.Color(c), a = new Float32Array(n * 3), p = g.attributes.position; for (let i = 0; i < n; i++) { const soot = .45 + .55 * Math.min(1, Math.abs(Math.sin(p.getX(i) * 2.1 + p.getZ(i) * 1.3 + p.getY(i))) + .15); a.set([k.r * soot, k.g * soot, k.b * soot], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); l.push(g); };
  return { box: (w, h, d, x, y, z, c, r) => put(new THREE.BoxGeometry(w, h, d, Math.ceil(w), Math.ceil(h), Math.ceil(d)), x, y, z, c, r), tube: (r0, h, x, y, z, c, r, r1 = r0, s = 14) => put(new THREE.CylinderGeometry(r1, r0, h, s), x, y, z, c, r), mesh: () => { const m = new THREE.Mesh(mergeGeometries(l), new THREE.MeshLambertMaterial({ vertexColors: true })); m.castShadow = m.receiveShadow = true; return m; } }; };
const wheel = (P, x, y, z) => { const s = Math.sign(x), r = [0, 0, Math.PI / 2]; P.tube(.52, .34, x, y, z, '#17161a', r, .52, 20); P.tube(.3, .36, x + s * .01, y, z, '#8a8a8c', r, .3, 12); P.tube(.12, .42, x + s * .02, y, z, '#4d4b4b', r); };
function cab() {
  const P = parts(), red = '#a8261b', dark = '#1c1b1d', chrome = '#b9bcc0';
  for (const x of [-.42, .42]) P.box(.14, .26, 6.6, x, .82, -.5, '#2b2a2c'); // the frame
  P.box(1.75, 1.05, 1.9, 0, 1.55, 2, red); P.box(1.6, .12, 1.8, 0, 2.12, 1.98, red, [.09, 0, 0]); P.box(1.3, .95, .1, 0, 1.52, 2.98, chrome); for (let i = -5; i <= 5; i++) P.box(.05, .85, .05, i * .115, 1.52, 3.05, dark); P.box(2.4, .38, .3, 0, .72, 3.05, chrome);
  for (const s of [-1, 1]) { P.box(.5, .1, 1.25, s * 1.02, 1.22, 2.05, red); P.box(.44, .3, .12, s * 1.02, 1.42, 2.72, '#e8e2c8'); P.tube(.34, 1.5, s * 1.02, .8, .1, chrome, [Math.PI / 2, 0, 0]); P.tube(.09, 2.7, s * 1.12, 2.7, -.75, chrome); P.box(.1, .5, .28, s * 1.42, 2.4, 1.05, dark); }
  P.box(2.3, 1.75, 1.75, 0, 2.05, .25, red); P.box(2.3, 2.3, 1.1, 0, 2.3, -1.15, '#8f2018'); P.box(2.1, .5, 1.5, 0, 3.12, .05, red, [-.22, 0, 0]);
  P.box(1.98, .72, .08, 0, 2.45, 1.14, '#0d1114', [-.12, 0, 0]); for (const s of [-1, 1]) { P.box(.06, .62, .95, s * 1.15, 2.42, .42, '#0d1114'); P.box(.05, .05, 1.5, s * 1.17, 1.75, .3, '#e6dcc2'); }
  P.box(2.38, .16, 3.3, 0, 1.5, .1, '#e6dcc2'); P.tube(.55, .14, 0, 1.05, -2.6, dark);
  for (const s of [-1, 1]) { wheel(P, s * 1.02, .52, 2.05); for (const z of [-2.1, -3.2]) { wheel(P, s * 1.05, .52, z); wheel(P, s * .7, .52, z); } P.box(.62, .06, 2.4, s * .92, 1.14, -2.65, dark); }
  return P.mesh();
}
function trailer() {
  const P = parts(); for (const x of [-.45, .45]) P.box(.12, .3, 11.6, x, 1, 0, '#3a3838'); for (let z = -5.5; z < 5.8; z += .9) P.box(2.3, .1, .08, 0, 1.1, z, '#4b4846'); for (const z of [3.3, 4.5]) { P.tube(.1, 2.1, 0, .52, z, '#2a292a', [0, 0, Math.PI / 2]); for (const s of [-1, 1]) { wheel(P, s * 1.05, .52, z); wheel(P, s * .7, .52, z); } } for (const s of [-1, 1]) P.box(.1, 1, .1, s * .7, .6, -3.4, '#6a6866'); for (let z = -5.9; z < 6; z += .98) for (const x of [-1.27, 1.27]) P.box(.05, 2.7, .07, x, 2.5, z, '#a9a59c'); P.box(2.6, .12, 12.1, 0, 3.9, 0, '#8f8b84'); const g = new THREE.Group(); g.add(P.mesh());
  const c = document.createElement('canvas'); c.width = 1024; c.height = 256; const x = c.getContext('2d'), R = rng(8); x.fillStyle = '#d9d4c6'; x.fillRect(0, 0, 1024, 256); x.fillStyle = '#b8321d'; x.fillRect(0, 168, 1024, 26); x.font = '900 120px system-ui, sans-serif'; x.textAlign = 'center'; x.fillStyle = '#2b4a63'; x.fillText('BIG HAUL', 512, 140); for (let i = 0; i < 90; i++) { const a = R() * 1024, b = R() * 256, r = 20 + R() * 90, q = x.createRadialGradient(a, b, 0, a, b, r); q.addColorStop(0, `rgba(18,12,8,${.12 + R() * .3})`); q.addColorStop(1, 'rgba(18,12,8,0)'); x.fillStyle = q; x.fillRect(0, 0, 1024, 256); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const b = new THREE.Mesh(new THREE.BoxGeometry(2.5, 2.75, 12), new THREE.MeshLambertMaterial({ map: t })); b.position.y = 2.5; b.castShadow = b.receiveShadow = true; g.add(b); return g;
}

// the machines on the building site
const YEL = '#e0a019', DRK = '#232225', GLS = '#10161a', STL = '#77777a';
function digger() {
  const P = parts(), q = Math.PI / 2; for (const s of [-1, 1]) { P.box(.55, .62, 3.1, s * 1.05, .42, 0, DRK); for (const z of [-1.5, 1.5]) P.tube(.36, .57, s * 1.05, .42, z, DRK, [0, 0, q], .36, 16); for (let z = -1.6; z < 1.7; z += .27) P.box(.62, .07, .12, s * 1.05, .76, z, '#3b3a3d'); for (let z = -1.1; z < 1.2; z += .55) P.tube(.17, .62, s * 1.05, .3, z, STL, [0, 0, q]); }
  P.box(1.5, .3, 1.7, 0, .62, 0, STL); P.tube(.7, .25, 0, .88, 0, DRK); P.box(2.3, .95, 1.9, 0, 1.5, -.75, YEL); P.box(2.2, .75, .7, 0, 1.45, -1.95, '#2e2c2c'); P.box(.95, 1.5, 1.45, .62, 1.85, .5, YEL); P.box(.99, .8, 1.15, .62, 2.08, .55, GLS); P.box(.8, .85, .06, .62, 2.05, 1.24, GLS); P.box(1, .1, 1.55, .62, 2.62, .5, YEL); P.tube(.08, .7, -.7, 2.2, -1.2, DRK);
  P.box(.38, .5, 2.7, -.35, 2.35, 1.45, YEL, [-.75, 0, 0]); P.box(.34, .42, 1.9, -.35, 3.15, 3.05, YEL, [.12, 0, 0]); P.box(.28, .36, 2.5, -.35, 2.15, 3.95, YEL, [1.3, 0, 0]); P.tube(.07, 1.7, -.35, 1.75, 1.5, '#c9ccd0', [.55, 0, 0]); P.tube(.06, 1.5, -.35, 3.5, 2.9, '#c9ccd0', [1.65, 0, 0]); P.box(1, .75, .12, -.35, .75, 4.25, STL, [.3, 0, 0]); P.box(1, .12, .8, -.35, .45, 3.9, STL, [.2, 0, 0]); for (const s of [-1, 1]) P.box(.06, .65, .75, -.35 + s * .48, .72, 3.95, STL, [.2, 0, 0]); for (let i = -2; i <= 2; i++) P.box(.1, .1, .3, -.35 + i * .22, .42, 3.45, '#a9a9ab'); return P.mesh();
}
function roller() {
  const P = parts(), q = Math.PI / 2; P.tube(.78, 2, 0, .78, 1.75, STL, [0, 0, q], .78, 26); P.tube(.3, 2.06, 0, .78, 1.75, DRK, [0, 0, q]); for (const s of [-1, 1]) { P.box(.14, .3, 2, s * 1.12, .85, 1.35, YEL); P.tube(.68, .5, s * .78, .68, -1.35, '#17161a', [0, 0, q], .68, 20); P.tube(.34, .53, s * .78, .68, -1.35, YEL, [0, 0, q]); for (const z of [-1, .3]) P.box(.08, 1.35, .08, s * .78, 2.05, z, DRK); }
  P.box(2.3, .3, .3, 0, .85, .55, YEL); P.box(1.7, .75, 2, 0, 1.25, -1.35, YEL); P.box(1.6, .5, .9, 0, 1.15, .1, YEL); P.box(.6, .5, .5, 0, 1.6, -.5, DRK); P.box(1.9, .1, 1.7, 0, 2.75, -.35, YEL); return P.mesh();
}
function cones(w, scene) {
  const P = parts(); P.box(.5, .05, .5, 0, .03, 0, '#e2551a'); P.tube(.19, .3, 0, .2, 0, '#f0611d', undefined, .145, 16); P.tube(.145, .16, 0, .43, 0, '#f4efe6', undefined, .115, 16); P.tube(.115, .14, 0, .58, 0, '#f0611d', undefined, .09, 16); P.tube(.09, .1, 0, .7, 0, '#f4efe6', undefined, .07, 16); P.tube(.07, .08, 0, .79, 0, '#f0611d', undefined, .055, 16);
  const s = P.mesh(), g = s.geometry.translate(0, -.14, 0), c = g.attributes.color; for (let i = 0; i < c.count; i++) { const k = Math.max(c.getX(i), .01), f = Math.max(1, .86 / k); c.setXYZ(i, Math.min(1, c.getX(i) * f), c.getY(i) * f, c.getZ(i) * f); } const m = new THREE.InstancedMesh(g, s.material, w.cones.length), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), O = V(0, 0, 0), one = V(1, 1, 1); m.castShadow = true; m.frustumCulled = false; scene.add(m); let busy = true;
  return () => { const now = w.cones.some(k => k.down > 0); if (!now && !busy) return; busy = now; w.cones.forEach((k, i) => m.setMatrixAt(i, M.compose(O.set(k.x, k.y + .14 * (k.down ? .4 : 1), k.z), Q.setFromEuler(E.set(k.tip, k.axis, 0)), one))); m.instanceMatrix.needsUpdate = true; };
}

export function trouble(w, scene, wood) {
  const R = rng(12); for (const g of new Set(w.fires.map(f => f.group))) blaze(w.fires.filter(f => f.group === g), scene);
  // the volcano itself smokes
  if (MAP.id === 'volcano') blaze([{ x: 0, z: 0, y: w.land(0, 0) - 22, w: 30, h: 62, smoke: true, plume: true }], scene);
  // oil or ice, and scorched ground
  const mark = (l, kind) => { if (!l.length) return; const m = sheet(l, kind); m.renderOrder = 1; scene.add(m); }; for (const ice of [false, true]) mark(w.slicks.filter(q => !!q.ice === ice).map((q, i) => spill(w, q.x, q.z, q.r, i * 2.7 + 1, false)), ice ? 'ice' : 'oil');
  mark([...w.fires.filter(f => f.hot || f.h > 4).map((f, i) => spill(w, f.x, f.z, f.hot ? 2.1 : 3.4, i, true)), ...w.trucks.map(t => spill(w, t.cab.x, t.cab.z, 5.5, 3, true))], 'burnt');
  for (const d of w.drums) { const P = parts(); P.tube(.3, .88, 0, 0, 0, '#2f5f86', undefined, .3, 18); for (const y of [-.42, -.14, .14, .42]) P.tube(.315, .035, 0, y, 0, '#24496a', undefined, .315, 18); const m = P.mesh(); m.position.set(d.x, d.y + (d.lies ? .28 : .42), d.z); if (d.lies) m.rotation.set(Math.PI / 2, 0, d.turn, 'YXZ'); scene.add(m); }
  // fallen trees are ordinary trees, laid down
  for (const kind of [1, 2]) { const l = w.logs.filter(q => q.kind === kind); if (!l.length) continue; const sort = kind === 1 && MAP.trees[0] === 'palm' ? 0 : kind, k = wood.kinds[sort], m = new THREE.InstancedMesh(k.geo, k.mat, l.length); l.forEach((q, i) => { const a = V(q.a.x, q.a.y, q.a.z), d = V(q.b.x, q.b.y, q.b.z).sub(a).normalize(); m.setMatrixAt(i, new THREE.Matrix4().compose(a, new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d), V(q.size, q.size, q.size))); m.setColorAt(i, new THREE.Color(q.burn ? '#4a2a14' : MAP.log)); }); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
  for (const q of w.logs) { if (q.burn) continue; const a = V(q.a.x, q.a.y, q.a.z), d = a.clone().sub(V(q.b.x, q.b.y, q.b.z)).normalize(), P = parts(); P.tube(1.35, .5, 0, .1, 0, '#4a3424', undefined, .75, 11); for (let i = 0; i < 15; i++) { const t = i / 15 * TAU, l = .8 + R() * .9; P.tube(.1, l, Math.cos(t) * (.9 + l * .3), -.1 + R() * .4, Math.sin(t) * (.9 + l * .3), '#3b2a1d', [Math.sin(t) * 1.3, 0, -Math.cos(t) * 1.3], .03, 5); } const m = P.mesh(); m.position.copy(a); m.quaternion.setFromUnitVectors(V(0, -1, 0), d); scene.add(m); }
  // the truck
  for (const { cab: C, box: B } of w.trucks) { const c = cab(), b = trailer(); c.position.set(C.x, C.y, C.z); c.rotation.set(0, C.a, .05); scene.add(c); const z = V(...B.r).normalize(), y = V(...B.f), x = V(0, 0, 0).crossVectors(y, z).normalize(); y.crossVectors(z, x); b.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z)); b.position.set(B.x, B.y, B.z); scene.add(b); }
  // the building site
  for (const T of w.sites) for (const [m, a] of [[digger(), T.digger], [roller(), T.roller]]) { m.position.set(a.x, a.y, a.z); m.rotation.y = a.a; scene.add(m); }
  for (const h of w.sites.flatMap(t => t.heaps)) { const g = new THREE.ConeGeometry(h.r * 1.25, h.r * .95, 18, 5), p = g.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), n = Math.sin(x * 5.1 + h.r) * Math.sin(z * 4.3) * .13 + Math.sin(y * 9 + x * 3) * .05; p.setXYZ(i, x * (1 + n), y > h.r * .4 ? y * .8 : y + n, z * (1 + n)); const k = .75 + n * 1.6; c.set([.36 * k, .22 * k, .12 * k], i * 3); } g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshLambertMaterial({ vertexColors: true })); m.position.set(h.x, h.y + h.r * .38, h.z); m.castShadow = m.receiveShadow = true; scene.add(m); }
  // signs. An arrow says which way around.
  const wood1 = parts(), sign = (s, d, text) => { const p = w.at(s, d), h = w.land(p.x, p.z); if (Math.abs(w.D[w.cell(p.x, p.z)]) < Math.min(Math.abs(d), ROAD_W + 1) - .6) return; wood1.box(.12, 2.3, .12, p.x - Math.cos(p.a) * .9, h + .9, p.z + Math.sin(p.a) * .9, '#6b4e33', [0, p.a, 0]); wood1.box(.12, 2.3, .12, p.x + Math.cos(p.a) * .9, h + .9, p.z - Math.sin(p.a) * .9, '#6b4e33', [0, p.a, 0]); const m = new THREE.Mesh(new THREE.PlaneGeometry(2.7, .95), new THREE.MeshLambertMaterial({ map: board(text, '#e8a31c', '#1d160c', 512, 180) })); wood1.box(2.7, .95, .05, p.x - Math.sin(p.a) * .055, h + 1.65, p.z - Math.cos(p.a) * .055, '#5d442d', [0, p.a, 0]); m.position.set(p.x - Math.sin(p.a) * .09, h + 1.65, p.z - Math.cos(p.a) * .09); m.rotation.y = p.a + Math.PI; m.castShadow = true; scene.add(m); };
  const side = ROAD_W + 2.6; for (const T of w.trouble) { const on = T.flip > 0 ? '❯ ❯ ❯' : '❮ ❮ ❮', s = T.lane[0][0]; for (const e of [-1, 1]) { sign(s - 10, e * side, T.board); if (T.kind === 'works') sign(T.s - 46, e * side, T.flip > 0 ? '❮ ❮ AROUND' : 'AROUND ❯ ❯'); } if (T.kind === 'tree') { sign(T.s - 3, -2.8 * T.flip, on); sign(T.s - 3, 1.6 * T.flip, on); } }
  scene.add(wood1.mesh()); void lerp; const update = w.cones.length ? cones(w, scene) : () => {}; update(); return { update };
}
