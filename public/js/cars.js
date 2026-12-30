// A car you can see: springs that work, mud that sticks, panels that crumple and fall off.
import * as THREE from 'three';
import { parts, wheel, rod, coil } from './shapes.js';
import { clamp, lerp, noise, rng } from './util.js';
import { detail } from './look.js';
import { G, WHEELS } from './car.js';

const V = () => new THREE.Vector3(), a = V(), b = V(), c = V(), m = new THREE.Matrix4(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), NONE = new THREE.Matrix4().makeScale(0, 0, 0);
let shared; const once = () => shared ||= { wheel: wheel(), rod: rod(), coil: coil() };

export function material(paint, o = {}) {
  // the driver's own car gets a layer of clear lacquer; the others do without
  const { hero, ...rest } = o, mat = new (hero ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ vertexColors: true, side: THREE.DoubleSide, envMapIntensity: 1.5, ...(hero ? { clearcoat: 1, clearcoatRoughness: .06 } : {}), ...rest }), u = mat.userData.u = { uPaint: { value: new THREE.Color(paint) }, uMud: { value: 0 }, tN: { value: detail() } };
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, u); s.vertexShader = 'attribute vec4 mat; varying vec4 vM; varying vec3 vO;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvM = mat; vO = position;');
    s.fragmentShader = 'uniform vec3 uPaint; uniform float uMud; uniform sampler2D tN; varying vec4 vM; varying vec3 vO; float gMud;\n' + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, uPaint, vM.z); vec4 mn = texture2D(tN, vO.zy * .37 + vO.x * .21); float high = clamp(.75 - vO.y * .75, .12, 1.); gMud = smoothstep(.62, .78, mn.r * .5 + mn.g * .3 + uMud * high * .62) * min(1., uMud * 2.5); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.23, .145, .075) * (.7 + mn.g * .6), gMud * .93 * (1. - vM.w)); diffuseColor.rgb *= mix(.55, 1., smoothstep(-.35, .25, vO.y));')
      .replace('#include <clearcoat_normal_fragment_begin>', '#include <clearcoat_normal_fragment_begin>').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat *= vM.z * (1. - gMud);\n#endif').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(vM.x, .95, gMud);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vM.y * (1. - gMud);').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += diffuseColor.rgb * vM.w * 1.6;');
  }; return mat;
}

// a new shape out of some of the triangles of another
function cut(g, idx) { const map = new Map(), I = new Uint16Array(idx.length), o = new THREE.BufferGeometry(); idx.forEach((v, i) => { let n = map.get(v); if (n === undefined) map.set(v, n = map.size); I[i] = n; }); for (const [name, A] of Object.entries(g.attributes)) { const s = A.itemSize, B = new Float32Array(map.size * s); for (const [v, n] of map) for (let j = 0; j < s; j++) B[n * s + j] = A.array[v * s + j]; o.setAttribute(name, new THREE.BufferAttribute(B, s)); } o.setIndex(new THREE.BufferAttribute(I, 1)); o.computeBoundingSphere(); return o; }

export class CarView {
  constructor(spec, paint, scene, debris, o = {}) {
    Object.assign(this, { spec, scene, debris, ghost: o.ghost }); const S = once(); this.P = parts(spec.id); this.g = new THREE.Group(); scene.add(this.g); this.mat = material(paint, o.ghost ? { transparent: true, opacity: .32, depthWrite: false } : { hero: o.hero });
    const shade = !o.ghost; this.whole = new THREE.Mesh(this.P.whole, this.mat); this.whole.castShadow = this.whole.receiveShadow = shade; this.g.add(this.whole); this.bits = null;
    const inst = (geo, n) => { const i = new THREE.InstancedMesh(geo, this.mat, n); i.castShadow = i.receiveShadow = shade; i.frustumCulled = false; this.g.add(i); return i; };
    this.w = inst(S.wheel, 4); this.r = inst(S.rod, spec.id === 'bigoaf' ? 14 : 12); this.c = inst(S.coil, 4); this.lens = [0, 0, 0, 0].map(() => spec.travel * .7); this.spin = [0, 0, 0, 0]; this.lost = new Set(); this.loose = new Set(); this.mud = 0; this.wob = 0;
  }
  paint(p) { this.mat.userData.u.uPaint.value.set(p); }
  get p() { return this.g.position; } get q() { return this.g.quaternion; }
  // lens: spring lengths. turn: steering angle of the front wheels.
  pose(p, q0, lens, spin, turn) { this.g.position.copy(p); this.g.quaternion.copy(q0); this.lens = lens; this.spin = spin; this.turn = turn; this.rig(); }
  // for cars driven on other phones: let their wheels find the ground here
  settle(world, dt, turn, speed) {
    const s = this.spec, up = a.set(0, 1, 0).applyQuaternion(this.q).clone(); WHEELS.forEach(([sx, rear], i) => { const R = rear ? s.rR : s.rF; b.set(sx * s.hub[0], s.hub[1] + s.travel, s.hub[2 + rear]).applyQuaternion(this.q).add(this.p); let t = this.lens[i] + R; for (let k = 0; k < 2; k++) t += (b.y - up.y * t - world.height(b.x - up.x * t, b.z - up.z * t)) * .9; this.lens[i] = lerp(this.lens[i], clamp(t - R, 0, s.travel), Math.min(1, dt * 25)); this.spin[i] += speed / R * dt; }); this.turn = turn; this.rig();
  }
  rig() {
    const s = this.spec, put = (I, i, A, B, r) => { c.copy(B).sub(A); const L = c.length() || .01; I.setMatrixAt(i, m.compose(A, q.setFromUnitVectors(Y, c.multiplyScalar(1 / L)), b.set(r, L, r))); }, big = s.id === 'bigoaf', A = V(), B = V(), H = [];
    WHEELS.forEach(([sx, rear], i) => { const y = s.hub[1] + s.travel - this.lens[i], z = s.hub[2 + rear], x = sx * s.hub[0]; H.push(V().set(x, y, z)); });
    WHEELS.forEach(([sx, rear], i) => {
      const h = H[i], gone = this.lost.has('wheel' + i), R = rear ? s.rR : s.rF, W = rear ? s.wR : s.wF, z = h.z, y0 = s.box[1];
      if (gone) this.w.setMatrixAt(i, NONE); else { q.setFromEuler(E.set(0, rear ? (big ? (this.turn || 0) * -.35 : 0) : this.turn || 0, 0)).multiply(Q.setFromAxisAngle(X, this.spin[i])); this.w.setMatrixAt(i, m.compose(h, q, b.set(W, R, R))); }
      const inx = sx * s.box[0] * .32, hubx = h.x - sx * W * .5;
      if (big) { const o = H[i ^ 1]; if (sx > 0) { put(this.r, i, A.set(hubx, h.y, z), B.set(-hubx, o.y, z), .1); } else put(this.r, i, A.set(-.16, (h.y + o.y) / 2, z), B.set(.16, (h.y + o.y) / 2, z), .24); }
      else put(this.r, i, A.set(inx, y0 + .02, z + .16), B.set(hubx, h.y - R * .16, z), .032);
      put(this.r, 4 + i, A.set(big ? sx * .4 : inx, y0 - .02, z + (rear ? .5 : -.5) * (big ? 2 : .8)), B.set(big ? sx * .5 : hubx, h.y - R * .1, z), big ? .05 : .035); put(this.r, 8 + i, A.set(inx, y0 + (big ? 0 : .26), z), B.set(hubx, h.y + R * .2, z), .028);
      const k = big ? .62 : .78, tx = sx * s.box[0] * (big ? .5 : .56); put(this.c, i, A.set(lerp(inx, hubx, k), h.y + .02, z - .02 + (rear ? .12 : -.12) * (big ? 2 : 1)), B.set(tx, y0 + (big ? .3 : .62), z + (rear ? .16 : -.16)), big ? .1 : .062);
    });
    if (big) for (const i of [12, 13]) this.r.setMatrixAt(i, NONE); this.w.instanceMatrix.needsUpdate = this.r.instanceMatrix.needsUpdate = this.c.instanceMatrix.needsUpdate = true;
  }
  /* ---- damage ---- */
  open() { if (this.bits) return; this.bits = {}; this.whole.visible = false; for (const [k, geo] of Object.entries(this.P.parts)) { if (this.lost.has(k)) continue; const M = this.bits[k] = new THREE.Mesh(geo.clone(), this.mat); M.castShadow = M.receiveShadow = true; this.g.add(M); } }
  // metal folds away from what hit it, with sharp creases
  dent(hit) {
    if (hit.v < 1.6 || this.ghost) return; this.open(); const p = a.fromArray(hit.p).clone(), d = b.fromArray(hit.d).clone(), deep = clamp(hit.v * .036, .04, .85), R = .45 + hit.v * .075, v = V(), box = this.spec.box;
    for (const [k, M] of Object.entries(this.bits)) {
      const g = M.geometry, P = g.attributes.position, solid = k === 'frame' ? .5 : 1; if (k === 'driver') continue; if (g.boundingSphere.center.distanceTo(p) > g.boundingSphere.radius + R) continue; let any = false;
      for (let i = 0; i < P.count; i++) { v.fromBufferAttribute(P, i); const e = v.distanceTo(p) / R; if (e >= 1) continue; any = true; const f = (1 - e * e) ** 1.4 * deep * solid, n1 = noise(v.x * 5.5 + 3, v.z * 5.5 + v.y * 4, 7), n2 = noise(v.x * 6 - v.y * 5, v.z * 6 + 9, 8), n3 = noise(v.z * 7 + v.y * 6, v.x * 5, 9), fold = (Math.abs(n1) * 2 - .5) * f * .75;
        v.addScaledVector(d, f * (.75 + n2 * .5) + fold * .4); v.x += n2 * f * .4; v.y += n1 * f * .45; v.z += n3 * f * .4; v.x = clamp(v.x, -box[0] * 1.5, box[0] * 1.5); P.setXYZ(i, v.x, v.y, v.z); }
      if (any) { P.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere(); }
    }
  }
  fling(geo, mtx, vel, power, dir, r, roll = false, own = true) {
    if (own) { geo.computeBoundingSphere(); const at = geo.boundingSphere.center.clone(); geo.translate(-at.x, -at.y, -at.z); mtx = new THREE.Matrix4().makeTranslation(at.x, at.y, at.z).premultiply(mtx); }
    const o = new THREE.Mesh(geo, this.mat); mtx.decompose(o.position, o.quaternion, o.scale); a.copy(o.position).sub(this.p).normalize(); const v = vel.clone().multiplyScalar(.55 + Math.random() * .35).addScaledVector(a, power * (.3 + Math.random() * .7)); if (dir) v.addScaledVector(dir, power * .4); v.x += (Math.random() - .5) * power * .5; v.z += (Math.random() - .5) * power * .5; v.y += 1.5 + Math.random() * power * .6; this.debris.add(o, v, r, roll, own);
  }
  // part k tears off, in one piece or several. vel: how the car was moving. seed: the same pieces on every phone.
  tear(k, vel, power = 6, dir = null, seed = 1) {
    if (this.lost.has(k) || this.ghost) return; this.lost.add(k); this.loose.delete(k); this.open(); this.g.updateMatrixWorld();
    if (k.startsWith('wheel')) { const i = +k[5]; this.w.getMatrixAt(i, m); this.fling(once().wheel, m.premultiply(this.g.matrixWorld).clone(), vel, power, dir, WHEELS[i][1] ? this.spec.rR : this.spec.rF, true, false); this.rig(); return; }
    const M = this.bits[k]; if (!M) return; delete this.bits[k]; this.g.remove(M); M.updateMatrix(); const R = rng(seed * 31 + k.length * 7 + k.charCodeAt(k.length - 1)), n = power < 7 ? 1 : 1 + Math.floor(R() * Math.min(4, power / 4)); for (const q of this.pieces(M.geometry, n, R)) this.fling(q, new THREE.Matrix4().multiplyMatrices(this.g.matrixWorld, M.matrix), vel, power, dir, .1);
  }
  // Splits a panel into random jagged pieces.
  pieces(geo, n, R) {
    let l = [geo]; for (let i = 1; i < n; i++) { const g = l.shift(), P = g.attributes.position, I = g.index.array; g.computeBoundingSphere(); const c0 = g.boundingSphere.center, nx = R() - .5, ny = R() - .5, nz = R() - .5, A = [], B = []; for (let t = 0; t < I.length; t += 3) { const x = (P.getX(I[t]) + P.getX(I[t + 1]) + P.getX(I[t + 2])) / 3 - c0.x, y = (P.getY(I[t]) + P.getY(I[t + 1]) + P.getY(I[t + 2])) / 3 - c0.y, z = (P.getZ(I[t]) + P.getZ(I[t + 1]) + P.getZ(I[t + 2])) / 3 - c0.z; (x * nx + y * ny + z * nz > 0 ? A : B).push(I[t], I[t + 1], I[t + 2]); } if (A.length < 9 || B.length < 9) { l.push(g); continue; } l.push(cut(g, A), cut(g, B)); g.dispose(); } return l;
  }
  // the frame itself breaks: the nose, the tail or both come off, and the driver's seat stays
  snap(vel, power, k) {
    const M = this.bits?.frame; if (!M || this.snapped) return; this.snapped = true; const R = rng(k + 5), L = this.spec.box[3], g = M.geometry, P = g.attributes.position, I = g.index.array, mid = [], end = [[], []], f = R() < .75, b = !f || R() < .6; for (let t = 0; t < I.length; t += 3) { const z = (P.getZ(I[t]) + P.getZ(I[t + 1]) + P.getZ(I[t + 2])) / 3; (z > L * .36 && f ? end[0] : z < -L * .36 && b ? end[1] : mid).push(I[t], I[t + 1], I[t + 2]); }
    this.g.updateMatrixWorld(); for (const e of end) if (e.length > 30) for (const q of this.pieces(cut(g, e), 2 + (R() * 2 | 0), R)) this.fling(q, this.g.matrixWorld, vel, power, null, .2); M.geometry = cut(g, mid); g.dispose();
  }
  loosen(k) { if (this.lost.has(k) || this.ghost) return; this.open(); this.loose.add(k); }
  // half torn off parts flap in the wind and rattle over bumps
  flap(dt, speed) {
    if (!this.loose.size) return; const w = clamp(Math.abs(speed) / 26, 0, 1); this.wob += dt * (7 + w * 24); let j = 0;
    for (const k of this.loose) { const M = this.bits?.[k]; if (!M) continue; const s = Math.sin(this.wob + ++j * 1.9), t = Math.abs(Math.sin(this.wob * .63 + j)), B = M.userData.box ||= (M.geometry.computeBoundingBox(), M.geometry.boundingBox.clone()), left = k.endsWith('L') ? 1 : -1, midx = (B.min.x + B.max.x) / 2;
      if (k === 'hood') { a.set(0, B.max.y, B.min.z); E.set(-(.12 + w * .75) * (.75 + .25 * s), 0, .04 * s); } else if (k === 'roof' || k === 'tail') { a.set(0, B.min.y, B.max.z); E.set(.05 + w * .25 * t, 0, .05 * s); } else if (k.startsWith('door')) { a.set(midx, 0, B.max.z); E.set(0, -left * (.2 + w * .3 + .22 * s * (.3 + w)), 0); } else if (k.startsWith('bumper')) { a.set(j % 2 ? B.max.x : B.min.x, B.max.y, 0); E.set(0, 0, (j % 2 ? 1 : -1) * (.22 + .07 * s * w)); } else { a.set(midx, B.max.y, (B.min.z + B.max.z) / 2); E.set(.1 * s * w, 0, left * (.18 + .16 * t * w)); }
      M.quaternion.setFromEuler(E); M.position.copy(a).sub(b.copy(a).applyQuaternion(M.quaternion)); }
  }
  fresh() { this.loose.clear(); this.snapped = false; for (const M of Object.values(this.bits || {})) { this.g.remove(M); M.geometry.dispose(); } this.bits = null; this.lost.clear(); this.whole.visible = true; this.setMud(0); }
  setMud(v) { this.mud = v; this.mat.userData.u.uMud.value = v; }
  show(v) { this.g.visible = v; }
  free() { this.fresh(); this.scene.remove(this.g); for (const i of [this.w, this.r, this.c]) i.dispose(); this.mat.dispose(); }
}
const E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), X = new THREE.Vector3(1, 0, 0);

// Panels and wheels bouncing over the land after a crash
export class Debris {
  constructor(world, scene, max = 130) { Object.assign(this, { world, scene, max, l: [] }); }
  add(o, v, r, roll, own) { o.castShadow = true; this.scene.add(o); this.l.push({ o, v, r, roll, own, w: V().set(Math.random() - .5, Math.random() - .5, Math.random() - .5).multiplyScalar(roll ? 9 : 16), t: 0, life: 11 + Math.random() * 5, s: o.scale.clone() }); while (this.l.length > this.max) this.drop(0); }
  drop(i) { const [d] = this.l.splice(i, 1); this.scene.remove(d.o); if (d.own) d.o.geometry.dispose(); }
  update(dt) {
    for (let i = this.l.length - 1; i >= 0; i--) { const d = this.l[i], p = d.o.position; d.t += dt; if (d.t > d.life) { this.drop(i); continue; } if (d.still && d.t < d.life - 1) continue; d.v.y -= G * dt; p.addScaledVector(d.v, dt); const w = d.w.length(); if (w > .01) d.o.quaternion.premultiply(q.setFromAxisAngle(a.copy(d.w).multiplyScalar(1 / w), w * dt));
      const h = this.world.height(p.x, p.z) + d.r; if (p.y < h) { p.y = h; this.world.normal(p.x, p.z, c); const vn = d.v.dot(c); if (vn < 0) { d.v.addScaledVector(c, -vn * (d.roll ? 1.5 : 1.28)); const k = d.roll ? .985 : .8; d.v.multiplyScalar(k); d.w.multiplyScalar(d.roll ? .97 : .7); if (d.roll && d.v.lengthSq() > 2) d.w.lerp(b.crossVectors(c, d.v).multiplyScalar(1 / d.r), .2); } if (d.v.lengthSq() < .3 && d.t > 1) d.still = true; }
      if (d.t > d.life - 1) d.o.scale.copy(d.s).multiplyScalar(Math.max(.01, d.life - d.t)); }
  }
}
