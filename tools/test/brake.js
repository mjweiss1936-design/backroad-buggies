// For drive.html: await stops() says how far each car needs to stop, straight and while swerving, without drawing.
import * as THREE from 'three';
import { Car, STEP, assist } from '/js/car.js';
import { CARS } from '/js/specs.js';
window.stops = (kmh = [60, 100], help = 0) => {
  const W = window.W, out = []; let best = [];
  // the straightest dry stretches
  for (let s = 40; s < W.L - 160; s += 20) { let m = 0, wet = false; for (let d = 0; d < 110; d += 5) { m = Math.max(m, Math.abs(W.curve[Math.round(s + d) % W.L])); const q = W.spot(s + d); if (W.water(q.x, q.z) > -90) wet = true; } if (!wet) best.push([m, s]); } best = best.sort((a, b) => a[0] - b[0]).slice(0, 8).map(q => q[1]);
  CARS.forEach((C, ci) => { for (const v0 of kmh) for (const steer of [0, .6]) { const D = [], T = [], S = [], over = [], turn = []; for (const s of best) { const c = new Car(W, C); c.help = help; c.put(W.spot(s)); const f = c.forward(new THREE.Vector3()); c.v.copy(f).multiplyScalar(v0 / 3.6); const go = (n, i) => { for (let k = 0; k < n; k++) c.step(STEP, i(k)); }; go(30, () => ({ steer: 0, gas: .4, brake: 0 })); const p0 = c.p.clone(), v = c.speed, side = new THREE.Vector3(f.z, 0, -f.x); let t = 0, slide = 0, sw = 0; while (c.speed > 1 && t < 9) { const b = Math.min(1, t * 7); c.step(STEP, { steer, gas: 0, brake: b }); t += STEP; slide = Math.max(slide, Math.abs(Math.atan2(c.v.dot(new THREE.Vector3(1, 0, 0).applyQuaternion(c.q)), Math.abs(c.v.dot(c.forward(new THREE.Vector3()))) + 2))); if (c.p.distanceTo(p0) < 20) sw = Math.abs(c.p.clone().sub(p0).dot(side)); } D.push(c.p.distanceTo(p0) * (v0 / 3.6 / v) ** 2); T.push(t); S.push(slide * 57); over.push(new THREE.Vector3(0, 1, 0).applyQuaternion(c.q).y < .4 ? 1 : 0); turn.push(sw); } const mid = l => +l.sort((a, b) => a - b)[l.length >> 1].toFixed(1); out.push(`${C.name} ${v0}km/h steer ${steer}: ${mid(D)} m, ${mid(T)} s, slide ${mid(S)} deg, moved aside ${mid(turn)} m in 20, flips ${over.reduce((a, b) => a + b)}/8`); } });
  return out.join('\n');
};
