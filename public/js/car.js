// One car's physics: a stiff body on four springs. Runs on the phone of whoever drives it, 120 times a second.
// The car's own axes: +z is forward, +y is up, +x is the driver's left.
import * as THREE from 'three';
import { clamp, lerp, smooth, rng } from './util.js';
import { PANELS } from './specs.js';
import { MAP } from './maps.js';

export const G = 10.4, STEP = 1 / 120;
// 1 is normal. Only the test drive changes these.
export const TUNE = { spring: 1, damp: 1, grip: 1, steer: 1, power: 1, gravity: 1, camera: 1, brake: 1 };
export const resetTune = () => { for (const k in TUNE) TUNE[k] = 1; };
const V = () => new THREE.Vector3(), n = V(), hp = V(), up = V(), fwd = V(), side = V(), r = V(), vp = V(), f = V(), t1 = V(), t2 = V(), t3 = V(), qi = new THREE.Quaternion(), dq = new THREE.Quaternion();
export const WHEELS = [[1, 0], [-1, 0], [1, 1], [-1, 1]]; // left/right, front/rear

// How a car's panels take a beating. The same hits give the same wreck on every phone.
export class Shell {
  constructor(spec) { this.spec = spec; this.fresh(); }
  fresh() { this.hp = {}; for (const p of PANELS) this.hp[p[0]] = p[4]; this.gone = new Set(); this.loose = new Set(); this.dmg = 0; this.wreck = false; }
  // hit: { p: [x,y,z] where, d: [x,y,z] the way it was pushed, v: how hard (m/s), h: damage 0..1, k: a random number }.
  // No two crashes break a car the same way, but k makes the pieces the same on every phone. Returns what falls off.
  take(hit) {
    const [w, lo, hi, l] = this.spec.box, off = [], R = rng(hit.k || 1), shred = hit.v * Math.sqrt(hit.h / Math.max(.01, harm(hit.v, 1)));
    this.dmg = Math.min(1, this.dmg + hit.h);
    for (const [name, x, y, z, max] of PANELS) {
      const luck = .45 + R() * 1.25; if (this.gone.has(name)) continue;
      const d = Math.hypot(hit.p[0] - x * w, (hit.p[1] - lerp(lo, hi, y)) * .8, hit.p[2] - z * l), near = 1 - smooth(.5, 2.1 + hit.h, d);
      this.hp[name] -= Math.min(hit.h, 1.1) * (near * 1.7 + .14) * luck;
      if (this.hp[name] <= 0) { this.gone.add(name); this.loose.delete(name); off.push(name); }
      else if (this.hp[name] < max * .6 && !name.startsWith('wheel')) this.loose.add(name);
    }
    if (this.dmg >= 1 || this.wheelsOff) this.wreck = true;
    // the faster the crash, the more gets ripped off, but how much is always a surprise
    if (this.wreck && shred > 17) { const keep = clamp((40 - shred) / 30, .08, .75) * (.45 + R() * 1.1); for (const [name] of PANELS) { const r = R(); if (!this.gone.has(name) && r > keep) { this.gone.add(name); this.loose.delete(name); off.push(name); } } }
    hit.shred = shred; return off;
  }
  drop(name) { this.gone.add(name); this.loose.delete(name); }
  get wheelsOff() { let n = 0; for (let i = 0; i < 4; i++) if (this.gone.has('wheel' + i)) n++; return n; }
  // one or two wheels short, the engine still pulls a little
  get dead() { return this.wreck && (this.dmg >= 1 || this.wheelsOff > 2); }
}
const GRIP = MAP.grip; // snow is slippery
const STOP = 8; // how much the brakes add, in m/s2
const CAR_HURT = 1.2; // hitting each other should show
export const harm = (v, tough) => v < 3.2 ? 0 : (v - 3.2) ** 2 * .0062 / tough;

export class Car {
  constructor(world, spec) {
    this.world = world; this.p = V(); this.v = V(); this.w = V(); this.q = new THREE.Quaternion(); this.set(spec);
  }
  set(spec) {
    this.spec = spec; this.shell = new Shell(spec); this.steer = 0; this.rpm = 0; this.gas = 0; this.hits = []; this.acc = null; this.pull = 0; this.help = 0; this.over = 0; this.slide = 0; this.wet = 0; this.air = 0; this.on = 0; this.halt = 0; this.soft = 1; this.oil = 0; this.heat = 0; this.bowled = 0; this.level = 0;
    const [w, lo, hi, l] = spec.box, m = spec.m, h = hi - lo;
    this.I = [m * (h * h + 4 * l * l) / 12 * 1.15, m * (4 * w * w + 4 * l * l) / 12 * 1.1, m * (h * h + 4 * w * w) / 12 * 1.5];
    this.k = m / 4 * (Math.PI * 2 * spec.freq) ** 2; this.c = 2 * spec.damp * Math.sqrt(this.k * m / 4);
    this.wheels = WHEELS.map(([sx, rear], i) => ({ i, rear, x: sx * spec.hub[0], y: spec.hub[1] + spec.travel, z: spec.hub[2 + rear], r: rear ? spec.rR : spec.rF, len: spec.travel, last: spec.travel, spin: 0, turn: 0, load: 0, on: false, road: false, slip: 0 }));
    this.corners = []; for (const x of [-w, w]) for (const y of [lo, hi]) for (const z of [-l, 0, l]) this.corners.push(new THREE.Vector3(x * (y === hi ? .8 : 1), y, z * (y === hi ? .55 : 1)));
  }
  // how high the body sits above flat ground when parked
  get ride() { const s = this.spec; return -s.hub[1] + Math.max(s.rF, s.rR) - G * s.m / 4 / this.k; }
  put({ x, z, a }) { this.world.normal(x, z, n); this.p.set(x, this.world.height(x, z) + this.ride + .05, z); this.v.set(0, 0, 0); this.w.set(0, 0, 0); this.q.setFromAxisAngle(t1.set(0, 1, 0), a); dq.setFromUnitVectors(t1.set(0, 1, 0), n); this.q.premultiply(dq); this.acc = null; this.over = 0; this.steer = 0; for (const w of this.wheels) w.len = w.last = w.rear ? this.spec.travel - .12 : this.spec.travel - .12; }
  fresh() { this.shell.fresh(); this.pull = 0; this.hits.length = 0; }
  forward(out) { return out.set(0, 0, 1).applyQuaternion(this.q); }
  get speed() { return this.v.length(); }

  // spin added by a push at r (world axes)
  twist(r, j, out) { out.crossVectors(r, j); qi.copy(this.q).conjugate(); out.applyQuaternion(qi); out.set(out.x / this.I[0], out.y / this.I[1], out.z / this.I[2]); return out.applyQuaternion(this.q); }
  push(r, j) { this.v.addScaledVector(j, 1 / this.spec.m); this.w.add(this.twist(r, j, t3)); }
  // The body touches something at r with surface direction n. Returns how hard it was, in m/s.
  touch(r, n, e, mu, other = null, im = 0) {
    vp.crossVectors(this.w, r).add(this.v); if (other) vp.sub(other);
    const vn = vp.dot(n); if (vn >= 0) return 0;
    const m = this.spec.m, kn = 1 / m + im + t1.copy(this.twist(r, n, t2)).cross(r).dot(n), j = -(1 + e) * vn / kn;
    f.copy(vp).addScaledVector(n, -vn); const vt = f.length(); if (vt > .01) f.multiplyScalar(-Math.min(mu * j, vt * m * .4) / vt);
    f.addScaledVector(n, j); this.push(r, f); this.bump(r, n, j / m * (other ? CAR_HURT : 1)); return j / m;
  }
  // gather one crash out of the many small touches it is made of
  bump(r, n, dv) {
    dv *= this.soft;
    if (dv < .25) return;
    if (!this.acc) this.acc = { t: 0, v: 0, p: V(), d: V() };
    const a = this.acc; a.v += dv; a.p.addScaledVector(r, dv); a.d.addScaledVector(n, dv);
  }
  settle(dt) {
    const a = this.acc; if (!a || (a.t += dt) < .07) return; this.acc = null;
    qi.copy(this.q).conjugate(); const p = a.p.multiplyScalar(1 / a.v).applyQuaternion(qi), v = a.d.length(), d = a.d.normalize().applyQuaternion(qi), h = harm(v, this.spec.tough) * (this.shellHarm ?? 1), R = q => Math.round(q * 100) / 100;
    const hit = { p: p.toArray().map(R), d: d.toArray().map(R), v: R(v), h: R(h), k: 1 + Math.floor(Math.random() * 1e6) };
    if (hit.h > 0 && !this.shell.wreck) { this.pull = clamp(this.pull + (hit.p[0] > 0 ? 1 : -1) * hit.h * .8, -1, 1); hit.off = this.shell.take(hit); hit.wreck = this.shell.wreck; }
    this.hits.push(hit);
  }

  step(dt, input) {
    const { spec: s, world: W, v, w, p, q } = this, m = s.m, dmg = this.shell.dmg, dead = this.shell.dead || input.off, limp = this.shell.wreck ? .4 : 1;
    up.set(0, 1, 0).applyQuaternion(q); fwd.set(0, 0, 1).applyQuaternion(q);
    const vf = v.dot(fwd), av = Math.abs(vf), boost = this.help ? 1.08 : 1, top = s.top * (this.help ? 1.04 : 1) * (1 - .12 * dmg);
    // steering: less lock at speed; a bent car pulls to one side
    const lock = lerp(s.turn, .085, smooth(3, 36, av) ** .62) * TUNE.steer, want = clamp(input.steer, -1, 1) * lock + this.pull * .045 * smooth(4, 20, av);
    this.steer += clamp(want - this.steer, -2.6 * dt, 2.6 * dt);
    const pw = m * s.pw * TUNE.power * boost * (1 - .35 * dmg) * limp; let drive = 0, brake = 0;
    if (!dead) { drive = input.gas * Math.min(m * 9 * TUNE.power, pw / Math.max(av, 1)); if (input.brake > 0) { if (vf > 1.2) { brake = input.brake; drive = 0; this.halt = .4; } else if ((this.halt -= dt) > 0) { brake = input.brake; drive = 0; } else drive = -input.brake * m * 5 * clamp(1 + vf / 9, 0, 1); } if (drive > 0 && vf < -1) brake = input.gas; }
    else brake = .25;
    this.gas = dead ? 0 : input.gas; this.rpm = clamp(av / top, 0, 1.1);
    f.copy(v).multiplyScalar(-m * s.pw / (top * top * top) * v.length() * .93); f.y -= m * G * TUNE.gravity; v.addScaledVector(f, dt / m);

    let on = 0, slide = 0, wet = 0, oil = 0; const lift = .62;
    for (const o of this.wheels) {
      if (this.shell.gone.has('wheel' + o.i)) { o.on = false; continue; }
      hp.set(o.x, o.y, o.z).applyQuaternion(q); const ox = p.x + hp.x, oy = p.y + hp.y, oz = p.z + hp.z;
      // how far down the spring's line is the ground?
      let t = o.len + o.r, un = 1; for (let i = 0; i < 2; i++) { const x = ox - up.x * t, z = oz - up.z * t; W.normal(x, z, n, oy); un = up.dot(n); t += (oy - up.y * t - W.ground(x, z, oy)) * n.y / Math.max(.25, un); }
      let len = clamp(t - o.r, 0, s.travel); const free = t - o.r > s.travel || un < .25; if (free) len = Math.min(s.travel, o.len + 4 * dt);
      const rate = (o.len - len) / dt; o.len = len; o.on = !free; o.load = 0;
      if (n.y < .6 || t - o.r < -.12) { // a wall or a very hard landing: the wheel itself hits
        r.copy(hp).addScaledVector(up, -len); const pen = o.r - (p.y + r.y - W.height(p.x + r.x, p.z + r.z, p.y)) * n.y; if (pen > 0) { r.addScaledVector(n, -o.r * .8); this.touch(r, n, .05, .4); p.addScaledVector(n, Math.min(pen, .3) * .25); }
        if (n.y < .6) { o.on = false; continue; }
      }
      if (free) { o.spin += vf / o.r * dt; continue; }
      const comp = s.travel - len, F = Math.max(0, this.k * TUNE.spring * comp + this.c * TUNE.damp * clamp(rate, -6, 6) * (rate < 0 ? 1.25 : 1) + this.k * 5 * Math.max(0, comp - s.travel * .82)); o.load = Math.min(F, m * 40); on++;
      r.copy(hp).addScaledVector(up, -t); const gx = p.x + r.x, gz = p.z + r.z;
      f.copy(up).lerp(n, .5).normalize().multiplyScalar(o.load * dt); this.push(r, f);
      // grip
      const c = W.cell(gx, gz), road = Math.abs(W.D[c]) < 6.3, deep = clamp(W.W[c] - W.height(gx, gz), 0, 1.2), steep = smooth(.66, .8, n.y); o.road = road; o.wet = deep; wet = Math.max(wet, deep);
      const slick = W.oil(gx, gz); oil += slick / 4;
      const mu = GRIP * (1 - slick * (this.help ? .45 : .85)) * (road ? s.road : s.wild) * lerp(.12, 1, steep) * (deep > .05 ? .82 : 1) * (this.help ? 1.14 : 1.02) * TUNE.grip, a = o.rear ? 0 : -this.steer, ca = Math.cos(a), sa = Math.sin(a);
      t1.set(sa, 0, ca).applyQuaternion(q); t1.addScaledVector(n, -t1.dot(n)).normalize(); side.crossVectors(n, t1);
      vp.crossVectors(w, r).add(v); const vl = vp.dot(t1), vs = vp.dot(side), cap = mu * o.load, slip = Math.atan2(vs, Math.abs(vl) + 1.4), peak = o.rear ? .17 : .15, u = Math.abs(slip) / peak;
      let fx = drive / 4 * (o.rear ? 1.25 : .75); if (brake) fx -= clamp(vl * m / 4 / dt * .4, -1, 1) * Math.min(brake * m / 4 * 9.5 * (o.rear ? .8 : 1.2), Math.abs(vl) * m / 4 / dt * .4);
      const roll = (road ? .012 : .03 * s.drag + .012) * o.load + deep * (road ? 260 : 420) * Math.min(av, 14) * (m / 1300) * .55; fx -= Math.sign(vl) * Math.min(roll, Math.abs(vl) * m / 4 / dt * .3);
      const fxu = clamp(fx / (cap + 1), -1, 1); o.slip = Math.max(u - .8, Math.abs(fx) > cap ? .5 : 0); fx = fxu * cap;
      let fy = cap * (u < 1 ? u * (1.5 - .5 * u * u) : Math.max(.84, 1 - .05 * (u - 1))) * Math.sqrt(Math.max(.3, 1 - fxu * fxu * .85)); fy = -Math.sign(vs) * Math.min(fy, Math.abs(vs) * m / 4 / dt * .55);
      slide = Math.max(slide, av > 3 || Math.abs(vs) > 2 ? Math.min(1, o.slip) : 0);
      f.copy(t1).multiplyScalar(fx * dt).addScaledVector(side, fy * dt); r.addScaledVector(up, (t + (-o.y)) * lift); this.push(r, f);
      o.turn = a; o.spin += (fxu * drive > 0 && Math.abs(fxu) > .95 ? Math.max(vl, 11) : brake && av > 4 ? vl * .45 : vl) / o.r * dt;
    }
    // The brakes are far better than real ones on dirt. The extra goes straight against the way the car moves, not through the tyres, so it can't tip the car and the tyres stay free to steer.
    if (brake && on && !dead) { const x = STOP * TUNE.brake * brake * on / 4 * (wet > .05 ? .7 : 1) * smooth(0, 4, av) * dt, sp = Math.hypot(v.x, v.z), keep = 1 - Math.min(x, sp) / Math.max(sp, .01); v.x *= keep; v.z *= keep; if (av > 7) slide = Math.max(slide, brake * .45); }
    this.on = on; this.slide = slide; this.wet = wet; this.oil = oil; this.air = on ? 0 : this.air + dt;
    // keeps the car pointing where it is steered, so a slide can be caught
    if (on > 1 && !dead) {
      const yaw = w.dot(up), limit = 9.6 / Math.max(av, 4), go = clamp(-vf * Math.tan(this.steer) / (s.hub[2] - s.hub[3]), -limit, limit); w.addScaledVector(up, (go - yaw) * Math.min(1, dt * (this.help ? 5.5 : 3.6)) * on / 4 * (1 - oil * (this.help ? .3 : .85)));
      side.set(1, 0, 0).applyQuaternion(q); const drift = Math.atan2(v.dot(side), Math.abs(vf) + 2); if (Math.abs(drift) > .5 && vf > 0) w.addScaledVector(up, (drift - Math.sign(drift) * .5) * dt * 7);
      // up on two wheels: lean back, so a crest in a bend doesn't roll the car
      if (on < 4 && up.y > .3) { t1.crossVectors(up, t2.set(0, 1, 0)); w.addScaledVector(t1, dt * 9); w.addScaledVector(fwd, -w.dot(fwd) * dt * 1.6); }
    } else if (!on && !dead) { t1.crossVectors(up, t2.set(0, 1, 0)); w.addScaledVector(t1, dt * 2.2); w.multiplyScalar(1 - dt * .9); }

    // the body against the ground
    for (const c of this.corners) { r.copy(c).applyQuaternion(q); const x = p.x + r.x, z = p.z + r.z, d = p.y + r.y - W.height(x, z, p.y); if (d < 0) { W.normal(x, z, n, p.y); this.soft = up.y > .75 && n.y > .75 ? .5 : 1; this.touch(r, n, .12, .45); this.soft = 1; p.addScaledVector(n, Math.min(-d * n.y, .4) * .12); } }
    this.solid();
    // every cone costs speed
    { const n = W.bowl(p, fwd.x, fwd.z, s.box[0], s.box[3], v); if (n) { const k = (this.help ? .95 : .88) ** n; v.x *= k; v.z *= k; this.bowled += n; } }
    // fire eats the car little by little
    if (!this.shell.wreck && W.burns(p)) { if ((this.heat += dt) > .4) { this.heat = 0; const hit = { p: [0, .3, s.box[3] * .7], d: [0, -1, 0], v: 2.6, h: .1 * (this.shellHarm ?? 1), k: 1 + Math.floor(Math.random() * 1e6) }; hit.off = this.shell.take(hit); hit.wreck = this.shell.wreck; this.hits.push(hit); } } else this.heat = Math.max(0, this.heat - dt);
    const wl = w.length(); if (wl > 9) w.multiplyScalar(9 / wl); w.multiplyScalar(1 - dt * .12);
    p.addScaledVector(v, dt); dq.set(w.x * dt / 2, w.y * dt / 2, w.z * dt / 2, 0).multiply(q); q.set(q.x + dq.x, q.y + dq.y, q.z + dq.z, q.w + dq.w).normalize();
    // lying on its roof or side and going nowhere?
    up.set(0, 1, 0).applyQuaternion(q); this.over = up.y < .35 && this.speed < 4 ? this.over + dt : 0;
    this.settle(dt);
    if (!Number.isFinite(p.x + v.x + w.x + q.w)) { this.broken = true; }
  }
  // trees and rocks
  solid() {
    const { p, q, spec: s } = this, [hw, lo, hi, hl] = s.box; qi.copy(q).conjugate();
    this.world.around(p.x, p.z, o => {
      if (o.box) { this.wall(o); return; }
      const dx = o.x - p.x, dz = o.z - p.z; if (dx * dx + dz * dz > (hl + 1 + o.r) ** 2 || p.y + lo > o.y) return;
      t1.set(dx, 0, dz).applyQuaternion(qi); const w = hw + (o.tree ? .1 : .18), cx = clamp(t1.x, -w, w), cz = clamp(t1.z, -hl, hl); let ex = cx - t1.x, ez = cz - t1.z, d = Math.hypot(ex, ez);
      if (d >= o.r) return;
      let pen = o.r - d, bx = cx, bz = cz; if (d < 1e-4) { const a = w - Math.abs(t1.x), b = hl - Math.abs(t1.z); if (a < b) { ex = -Math.sign(t1.x || 1); ez = 0; pen = a + o.r; } else { ex = 0; ez = -Math.sign(t1.z || 1); pen = b + o.r; } } else { ex /= d; ez /= d; }
      n.set(ex, 0, ez).applyQuaternion(q); n.y = o.tree ? 0 : Math.max(0, n.y) + .12; n.normalize(); r.set(bx, lerp(lo, hi, .3), bz).applyQuaternion(q);
      this.touch(r, n, .16, .35); p.addScaledVector(n, Math.min(pen, .5) * .35);
    });
  }
  // a house: the car's corners against its walls, and its corners against the car's sides
  wall(o) {
    const { p, q, spec: s } = this, [hw, lo, hi, hl] = s.box, W = this.world; if (p.y + lo > o.y || W.into(o, p.x, p.z) > hl + 1) return; const c = Math.cos(o.a), k = Math.sin(o.a);
    for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1]]) {
      r.set(i * hw, lerp(lo, hi, .3), j * hl).applyQuaternion(q); const dx = p.x + r.x - o.x, dz = p.z + r.z - o.z, u = dx * c - dz * k, v = dx * k + dz * c, a = o.hw - Math.abs(u), b = o.hd - Math.abs(v); if (a <= 0 || b <= 0) continue;
      const e = a < b ? Math.sign(u) : 0, f = a < b ? 0 : Math.sign(v); n.set(e * c + f * k, 0, -e * k + f * c); this.touch(r, n, .16, .35); p.addScaledVector(n, Math.min(a, b, .5) * .35);
    }
    qi.copy(q).conjugate(); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = o.x + i * o.hw * c + j * o.hd * k, z = o.z - i * o.hw * k + j * o.hd * c; if ((x - p.x) ** 2 + (z - p.z) ** 2 > (hl + hw) ** 2) continue; t1.set(x - p.x, 0, z - p.z).applyQuaternion(qi); const a = hw - Math.abs(t1.x), b = hl - Math.abs(t1.z); if (a <= 0 || b <= 0) continue;
      r.set(t1.x, lerp(lo, hi, .3), t1.z).applyQuaternion(q); n.set(a < b ? -Math.sign(t1.x) : 0, 0, a < b ? 0 : -Math.sign(t1.z)).applyQuaternion(q).setY(0).normalize(); this.touch(r, n, .16, .35); p.addScaledVector(n, Math.min(a, b, .5) * .35);
    }
  }
  // Another car, wherever this phone believes it to be. o: { p, v, q, spec }. Returns the push that car gets from mine, or null.
  clash(o) {
    const { p, q, spec: s } = this; if (p.distanceToSquared(o.p) > 50) return null;
    const S = [-1, -.33, .33, 1], ra = s.box[0], rb = o.spec.box[0], la = s.box[3] - ra, lb = o.spec.box[3] - rb, ya = (s.box[1] + s.box[2]) * .32, yb = (o.spec.box[1] + o.spec.box[2]) * .32; let best = 0, A = V(), B = V();
    for (const i of S) for (const j of S) { t1.set(0, ya, la * i).applyQuaternion(q).add(p); t2.set(0, yb, lb * j).applyQuaternion(o.q).add(o.p); const pen = (ra + rb) * 1.02 - t1.distanceTo(t2); if (pen > best) { best = pen; A.copy(t1); B.copy(t2); } }
    if (!best) return null;
    n.copy(A).sub(B); n.y *= .35; n.normalize(); r.copy(A).sub(p).addScaledVector(n, -ra); const before = V().copy(this.v), N = n.clone(), R = r.clone();
    const hard = this.touch(r, n, .22, .3, o.v, 1 / o.spec.m); p.addScaledVector(N, Math.min(best, .5) * .3);
    if (!hard) return null;
    const j = before.sub(this.v).multiplyScalar(s.m), at = R.add(p).sub(o.p);
    return { j: j.toArray().map(v => Math.round(v)), r: at.toArray().map(v => Math.round(v * 100) / 100), hard };
  }
  // the other phone felt the crash first
  shove(j, at) { const J = V().fromArray(j), k = J.length() / this.spec.m; if (k > 45) J.multiplyScalar(45 / k); r.fromArray(at); if (r.length() > 5) r.setLength(2); this.push(r, J); this.bump(r, J.normalize(), Math.min(k, 45) * CAR_HURT); }
}

// Driving help. Changes what the thumbs ask for, never the physics.
// lv: 0 none, 1 a little driver, 2 the car drives itself (after the finish).
// s: the metre of road the car is on, side roads included. pick: which way it takes at each fork.
export function assist(car, input, lv, s, pick) {
  const W = car.world, v = car.speed, out = { ...input }; car.cue = 0; if (!lv || car.shell.dead) return out;
  // Something in the way: a little driver has to say which way around, with one push of the thumb. Then the car does the rest.
  const look = 7 + v * .62, there = W.ahead(s, look, pick); let sign = 0; for (let d = 0; d < 48 && !sign; d += 6) { const w = W.lane[W.ahead(s, look + d, pick)]; if (Math.abs(w) > 1) sign = Math.sign(w); } const now = Math.sign(W.lane[Math.round(s)] || 0), mine = Math.abs(W.lane[there]) > .6 ? Math.sign(W.lane[there]) : sign;
  if (lv === 2) car.dodge = mine; else { if (!mine) car.dodge = 0; else if (input.steer * mine > .2) car.dodge = mine; else if (car.dodge && car.dodge !== mine && now !== car.dodge) car.dodge = 0; if (mine && car.dodge !== mine) car.cue = mine; } const does = car.dodge === mine;
  car.share = (car.share ?? 1) + ((does ? 1 : .12) - (car.share ?? 1)) * (does ? .12 : .06);
  // slow down for what is coming
  let worst = 99; for (let d = 4; d < 14 + v * 2.1; d += 5) { const i = W.ahead(s, d, pick), k = Math.abs(does ? W.bend[i] : W.curve[i]); if (k > .008) worst = Math.min(worst, Math.sqrt(6 / k + 9 * d)); }
  // a ramp wants speed: no braking for it, and little drivers go straight at it
  const hop = W.jumps.some(j => !j.bridge && s > j.s - (j.canyon ? 95 : 45) && (s < j.s + 2 || (!car.on && s < j.s + 25)));
  const k = W.cell(car.p.x, car.p.z), road = Math.abs(W.D[k]), off = road < 30 ? Math.abs(W.D[k] - W.lane[Math.max(0, W.S[k])] * car.share) : road;
  if (hop) { out.gas = 1; out.brake = 0; worst = 99; } else if (!out.brake) out.gas = Math.max(out.gas, .72);
  // near the road the thumb only picks a lane, so a wandering thumb can't end in a tree
  car.lane = (car.lane || 0) + (clamp(input.steer, -1, 1) * (hop ? 1.2 : 2.7) - (car.lane || 0)) * .03; if (off > 7.5) worst = Math.min(worst, 17);
  const near = off < 18, way = W.lane[there] * car.share, narrow = W.jumps.some(j => j.bridge && there > j.s - j.run - 14 && there < j.s + 6), lane = (near ? car.lane * (narrow ? .4 : 1) * (1 - .75 * smooth(.5, 2.5, Math.abs(way))) : 0) + way, t = W.at(there, lane); car.forward(fwd);
  let e = Math.atan2(t.x - car.p.x, t.z - car.p.z) - Math.atan2(fwd.x, fwd.z); e = Math.atan2(Math.sin(e), Math.cos(e));
  let auto = clamp(-e * (2 + v * .07), -1, 1);
  W.around(car.p.x + fwd.x * 9, car.p.z + fwd.z * 9, o => { if (o.box) return; const dx = o.x - car.p.x, dz = o.z - car.p.z, z = dx * fwd.x + dz * fwd.z, x = -dx * fwd.z + dz * fwd.x, gap = o.r + car.spec.box[0] + .8; if (z < 1 || z > 6 + v * .8 || Math.abs(x) > gap) return;
    if (o.trouble && !does) { worst = Math.min(worst, 9 + z * .25); return; } auto = clamp(auto - Math.sign(x || 1) * (1 - Math.abs(x) / gap) * 1.4, -1, 1); }); // too late: at least it brakes
  out.steer = near ? clamp(auto + input.steer * .06, -1, 1) : clamp(input.steer * .6 + auto * .6, -1, 1);
  if (v > worst) { out.gas = 0; out.brake = Math.max(out.brake, clamp((v - worst) * .35, 0, .9)); } else if (off < 14 && v > worst - 1.5) out.gas = Math.min(out.gas, .5);
  return out;
}
