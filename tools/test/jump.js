// For drive.html: jumps() sends every car over every ramp at several speeds and says how it went, without drawing.
import * as THREE from 'three';
import { Car, STEP, assist } from '/js/car.js';
import { CARS } from '/js/specs.js';
const up = new THREE.Vector3(), f = new THREE.Vector3();
// one jump. steer: a thumb held a little to one side in the air
window.leap = (ci, n, kmh, o = {}) => {
  const W = window.W, j = W.jumps[n], c = new Car(W, CARS[ci]), s0 = j.s - j.run - 12, v0 = kmh / 3.6; c.help = o.help || 0; c.shellHarm = [1, .4][c.help]; c.put(W.spot(s0, o.off || 0)); c.forward(f); c.v.copy(f).multiplyScalar(v0);
  let air = 0, best = 0, from = null, len = 0, tilt = 0, fell = false, t = 0, hit = 0, lost = 0, vy = 0, off = 0;
  for (; t < 5; t += STEP) {
    const [s] = W.nearest(c.p.x, c.p.z, s0 - 20, s0 + 260), q = W.spot(s + 14), e0 = Math.atan2(q.x - c.p.x, q.z - c.p.z) - Math.atan2(c.forward(f).x, f.z), e = Math.atan2(Math.sin(e0), Math.cos(e0)), before = c.speed;
    c.step(STEP, assist(c, { steer: Math.max(-1, Math.min(1, -e * 3)), gas: c.speed < v0 ? 1 : .2, brake: 0 }, c.help, s, {})); if (s < j.s - 2 && !c.help) { const k = v0 / Math.max(1, Math.hypot(c.v.x, c.v.z)); c.v.x *= k; c.v.z *= k; }
    if (!c.on) { if (!from) { from = c.p.clone(); vy = c.v.y; } air += STEP; if (air > best) { best = air; len = Math.hypot(c.p.x - from.x, c.p.z - from.z); } up.set(0, 1, 0).applyQuaternion(c.q); if (air > .15) tilt = Math.max(tilt, Math.acos(up.y) * 57.3); } else { air = 0; from = null; }
    if (W.fell(c.p)) { fell = true; break; } if (c.broken) return 'broken'; for (const h of c.hits.splice(0)) hit = Math.max(hit, h.v); off = Math.max(off, W.nearest(c.p.x, c.p.z, s, s + 2)[1]);
  }
  up.set(0, 1, 0).applyQuaternion(c.q); return { car: CARS[ci].name, n, kmh, air: +best.toFixed(2), len: Math.round(len), tilt: Math.round(tilt), hit: +hit.toFixed(1), dmg: +c.shell.dmg.toFixed(2), off: +off.toFixed(1), fell, over: up.y < .4, wreck: c.shell.wreck, end: Math.round(c.speed * 3.6) };
};
window.jumps = (speeds = [50, 60, 70, 85, 100, 120], help = 0) => { const out = []; for (let n = 0; n < W.jumps.length; n++) if (!W.jumps[n].bridge) for (let ci = 0; ci < 4; ci++) out.push(`${W.jumps[n].canyon ? 'CANYON' : 'ramp ' + n} ${CARS[ci].name}: ` + speeds.map(v => { const r = leap(ci, n, v, { help }); return `${v}: ${r.fell ? 'FELL' : `${r.len}m ${r.air}s tilt${r.tilt} hit${r.hit} off${r.off}${r.over ? ' OVER' : ''}${r.wreck ? ' WRECK' : ''}`}`; }).join(' | ')); return out.join('\n'); };
