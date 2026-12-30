// Cars that drive themselves, for a race alone. They are real cars with the same physics as yours, so they slide, jump, crash and burn like yours.
// To the rest of the race a bot looks just like somebody else's car: see Rival in net.js.
import * as THREE from 'three';
import { Car, STEP } from './car.js';
import { CARS, PAINTS } from './specs.js';
import { CarView } from './cars.js';
import { clamp, wrapAngle } from './util.js';

export const BOTS = ['Rusty', 'Turbo', 'Pickles', 'Moose', 'Biscuit', 'Ziggy', 'Waffles', 'Bandit'];
// How bots drive: first against a big driver, then against a little one. pace: how well they take corners. top: their speed on a straight, in m/s.
// near: the gap they like to keep to you, in metres; pull: how hard they stick to it. silly: big crashes in one race, for each bot.
const STYLE = [
  { pace: .96, top: 40, near: [40, 5, -30], pull: .0016, silly: .7 },
  { pace: .74, top: 24.5, near: [28, 4, -24], pull: .0045, silly: 1.9 },
];
const F = new THREE.Vector3(), A = new THREE.Vector3(), Q = new THREE.Quaternion();
export class Bot {
  constructor(run, slot, info) {
    const W = this.world = run.world, spec = this.spec = CARS[info.car]; Object.assign(this, { run, slot, info, bot: true, away: false }); const c = this.car = new Car(W, spec); c.shellHarm = .8; this.view = new CarView(spec, PAINTS[info.paint], run.stage.scene, run.stage.debris);
    this.p = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.v = c.v; this.shell = c.shell; this.s = { flags: 0, steer: 0, gas: 0 }; this.style = STYLE[run.me.help]; this.want = this.style.near[(slot - 1) % 3]; this.pick = {}; for (const f of W.forks) this.pick[f.id] = Math.random() < .5 ? 1 : 0;
    this.lane = this.drift = (slot % 2 ? 1 : -1) * 2.2; this.laneT = 3; this.acc = 0; this.ext = W.L - 20; this.dist = -20; this.near = -1; this.gate = 0; this.on = false; this.done = null; this.ghost = 0; this.swap = 0; this.stuck = 0; this.leap = 0; this.up = null; this.speed = 0; c.put(W.grid(run.me.help ? slot : slot - 1)); this.ang = Math.atan2(c.p.z, c.p.x); this.silly = null;
    // when its big crashes happen, in metres of road: never at the start, the finish or a jump
    this.plans = []; for (let n = this.style.silly; n > 0; n--) if (Math.random() < n) this.plans.push(260 + Math.random() * (W.L - 620)); this.plans.sort((a, b) => a - b); this.pose(0);
  }
  get safe() { return this.ghost > 0 || this.done != null; }
  hear() {} rebase() {} knock() {}
  fresh() { this.car.fresh(); this.view.fresh(); }

  // what the driver does with wheel and pedals
  think(dt) {
    const c = this.car, W = this.world, v = c.speed, st = this.style, at = W.follow(this.ext, this.pick), I = { steer: 0, gas: 1, brake: 0 }, me = this.run.car, gap = this.dist - this.run.dist; c.forward(F);
    if ((this.laneT -= dt) < 0) { this.laneT = 2.5 + Math.random() * 4; this.lane = (Math.random() - .5) * 6; }
    // room for others: pass on the free side, never ram from behind
    let slow = 99; for (const o of [{ p: me.p, v: me.v, w: me.spec.box[0], ghost: this.run.safe || this.run.done }, ...this.run.bots.filter(b => b !== this).map(b => ({ p: b.car.p, v: b.car.v, w: b.spec.box[0], ghost: b.safe }))]) {
      const dx = o.p.x - c.p.x, dz = o.p.z - c.p.z, z = dx * F.x + dz * F.z, x = -dx * F.z + dz * F.x, room = o.w + this.spec.box[0] + .9; if (z < 1 || z > 34 || o.ghost) continue; const closing = v - (o.v.x * F.x + o.v.z * F.z); if (Math.abs(x) > room + 1 || closing < -1) continue;
      const mine = this.offset ?? 0; this.lane = clamp(mine + (x > 0 ? -1 : 1) * (room + .8 - Math.abs(x)), -3.9, 3.9); this.laneT = 1.5; if (Math.abs(x) < room && z < 7 + closing * 1.1) slow = Math.min(slow, v - closing + (z - 5.5) * .5);
    }
    this.drift += clamp(this.lane - this.drift, -3 * dt, 3 * dt); const look = 6 + v * .55, there = W.ahead(at, look, this.pick), way = W.lane[there], calm = W.jumps.some(j => there > j.s - j.run - 40 && there < j.s + 30); let off = way + this.drift * (Math.abs(way) > .3 ? .25 : calm ? .4 : 1); const t = W.at(there, off);
    let e = wrapAngle(Math.atan2(t.x - c.p.x, t.z - c.p.z) - Math.atan2(F.x, F.z)); I.steer = clamp(-e * (2.2 + v * .08), -1, 1);
    // corners, and keeping you company: a little slower when far ahead of you, a little quicker when behind
    const tug = clamp((this.want - gap) * st.pull, -.3, .16 + clamp((-gap - 50) / 400, 0, .16)) * (this.run.done ? 0 : 1), pace = st.pace + tug * .5, top = st.top * (1 + tug); let w = top; for (let d = 3; d < 10 + v * 2; d += 5) { const k = Math.abs(W.bend[W.ahead(at, d, this.pick)]); if (k > .004) w = Math.min(w, Math.sqrt(8.2 * pace * pace / k + 11 * d)); }
    const hop = W.jumps.some(j => !j.bridge && at > j.s - (j.canyon ? 95 : 40) && at < j.s + 4); if (hop) w = Math.max(w, 27); w = Math.min(w, Math.max(4, slow)); if (v > w) { I.gas = 0; I.brake = v > w + 1.5 ? clamp((v - w) * .3, 0, 1) : 0; } else if (v > w - 1) I.gas = .45;
    // Something silly: it misses the bend and heads for the nearest tree, house or rock.
    if (this.plans.length && this.dist > this.plans[0]) { const close = Math.abs(gap) < 130; if (this.dist > this.plans[0] + 260 || (close && v > 13 && !calm && Math.abs(way) < .3 && Math.abs(W.D[W.cell(c.p.x, c.p.z)]) < 6)) { this.plans.shift(); if (close) this.aim(); } }
    if (this.silly) { const o = this.silly; o.t += dt; e = wrapAngle(Math.atan2(o.x - c.p.x, o.z - c.p.z) - Math.atan2(F.x, F.z)); I.steer = clamp(-e * 3, -1, 1); I.gas = 1; I.brake = 0; if (o.t > 3 || Math.abs(e) > 1.4) { this.silly = null; c.shellHarm = .8; } }
    return I;
  }
  aim() { const c = this.car; let best = null, bd = 1e9; for (const m of [18, 32, 44]) this.world.around(c.p.x + F.x * m, c.p.z + F.z * m, o => { const dx = o.x - c.p.x, dz = o.z - c.p.z, z = dx * F.x + dz * F.z, x = -dx * F.z + dz * F.x, k = Math.abs(z - 30) + Math.abs(x) * 1.2; if (z > 14 && Math.abs(x) < z * .55 && Math.abs(this.world.D[this.world.cell(o.x, o.z)]) > 7 && k < bd) { bd = k; best = o; } }); if (best) { this.silly = { x: best.x, z: best.z, t: 0 }; c.shellHarm = 6; } }

  update(now, dt) {
    const c = this.car, R = this.run, W = this.world, t = R.t, started = t >= 0; if (!dt) return this.pose(0); this.ghost = Math.max(0, this.ghost - dt);
    let I = started ? this.done != null ? { steer: 0, gas: 0, brake: .6 } : this.think(dt) : { steer: 0, gas: 0, brake: 1, off: true }; if (this.done != null) { const e0 = W.at(W.ahead(this.ext, 12, null), this.lane), a = c.forward(F); I.steer = clamp(-wrapAngle(Math.atan2(e0.x - c.p.x, e0.z - c.p.z) - Math.atan2(a.x, a.z)) * 3, -1, 1); }
    const air = c.air; this.acc = Math.min(this.acc + dt, .1); while (this.acc >= STEP) { this.acc -= STEP; if (!started) { c.v.x *= .9; c.v.z *= .9; } c.step(STEP, I); } if (c.broken) { c.broken = false; c.set(c.spec); this.shell = c.shell; this.back(); }
    if (!c.on && !this.up) this.up = c.p.clone(); else if (c.on && this.up) { if (air > .55 && !W.fell(c.p)) this.leap = Math.max(this.leap, Math.hypot(c.p.x - this.up.x, c.p.z - this.up.z)); this.up = null; }
    const far = c.p.distanceTo(R.stage.cam.position); if (c.bowled) { if (far < 50) R.sound.cone(1); c.bowled = 0; }
    for (const h of c.hits.splice(0)) { if (far < 200) R.break(this.view, h, h.off || [], c.v, PAINTS[this.info.paint], c.shell); if (h.v > 2 && far < 130) R.sound.crash(h.v, clamp(1 - far / 130, 0, 1) * .7); if (h.wreck && !this.swap) { this.swap = 4.5; c.shellHarm = .8; if (this.silly || h.v > 12) { c.shell.dmg = 1; if (far < 260) { R.stage.fx.boom(c.p, c.v); R.sound.boom(clamp(1 - far / 200, .1, 1)); } } this.silly = null; } }
    if (W.fell(c.p) && !this.swap) this.swap = 2.5; if (this.swap > 0 && (this.swap -= dt) <= 0) { this.swap = 0; this.fresh(); this.back(); }
    if (started && this.done == null && !c.shell.wreck) { this.stuck = c.speed < 1.3 ? this.stuck + dt : 0; if (this.stuck > 2.5 || c.over > 1.6) this.back(); } if (started) this.count(t); this.pose(dt); this.view.show(true);
    const k = this.s; k.steer = c.steer / .45; k.gas = I.gas; k.flags = (c.on ? 1 : 0) | (I.brake > .1 ? 2 : 0) | (this.safe ? 4 : 0) | (c.shell.dead ? 8 : 0) | (this.done != null ? 16 : 0);
  }
  pose(dt) { const c = this.car, e = this.acc, v = this.view; this.p.copy(c.p).addScaledVector(c.v, e); Q.set(c.w.x * e / 2, c.w.y * e / 2, c.w.z * e / 2, 0).multiply(c.q); this.q.set(c.q.x + Q.x, c.q.y + Q.y, c.q.z + Q.z, c.q.w + Q.w).normalize(); this.speed = c.v.dot(c.forward(F)); v.pose(this.p, this.q, c.wheels.map(w => w.len), c.wheels.map(w => w.spin), -c.steer); v.setMud(Math.min(.85, v.mud + dt * c.speed * .00022)); }
  back() { const W = this.world, c = this.car, s = this.on ? W.safeSpot(this.ext, W.fell(c.p)) : this.ext, way = W.lane[s]; let side = 0; for (const o of [2.6, -2.6, 0, 3.8, -3.8]) { side = o * (way ? .4 : 1) + way; const p = W.at(s, side); if (Math.hypot(this.run.car.p.x - p.x, this.run.car.p.z - p.z) > 9) break; } this.ext = s; this.near = -1; c.put(W.at(s, side)); this.ang = Math.atan2(c.p.z, c.p.x); this.ghost = 1.6; this.stuck = 0; this.up = null; this.silly = null; }
  // the same gates as yours
  count(t) {
    const c = this.car, W = this.world, G = W.gates, g = G[this.gate], a = Math.atan2(c.p.z, c.p.x), d0 = wrapAngle(this.ang - g.a), d1 = wrapAngle(a - g.a); this.ang = a; if (this.done != null) return;
    if (d0 < 0 && d1 >= 0 && d1 - d0 < .6) { if (this.gate === 0) { if (this.on) { this.done = Math.round(t); this.run.race.done[this.slot] = [this.done, Math.round(this.leap * 10)]; this.dist = W.L; this.run.onNews?.(); return; } this.on = true; } this.gate = (this.gate + 1) % G.length; this.near = -1; }
    if (!this.on) { this.dist = -clamp(Math.hypot(c.p.x - W.P[0][0], c.p.z - W.P[0][1]), 1, 60); this.ext = W.L + Math.floor(this.dist); return; } this.n = (this.n || 0) + 1; const [s, , ext] = W.nearest(c.p.x, c.p.z, G[(this.gate + 6) % 7].s, G[this.gate].s, this.near >= 0 && this.n % 30 ? this.near : -1); this.near = s; this.ext = ext; this.dist = s; const f = W.forkOf(ext); if (f && ext - f.base > 40) this.pick[f.id] = 1; else if (!f) for (const f of W.forks) if (s > f.a + 45 && s < f.b) this.pick[f.id] = 0;
  }
  static clashes(l, fx) { for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) { const a = l[i], b = l[j]; if (a.safe || b.safe) continue; const k = a.car.clash({ p: b.car.p, v: b.car.v, q: b.car.q, spec: b.spec }); if (k) { b.car.shove(k.j, k.r); if (k.hard > 1) fx.spark(A.fromArray(k.r).add(b.car.p), a.car.v); } } }
}
