// One race as seen from one phone: my own car (computed here), everybody else's (heard from their phones),
// progress, jumps, wrecks, new cars and the camera behind the car.
import * as THREE from 'three';
import { Car, assist, STEP, TUNE } from './car.js';
import { CARS, PAINTS, HELP, PANELS } from './specs.js';
import { CarView } from './cars.js';
import { Rival, Beat, pack, unpack } from './net.js';
import { clamp, lerp, wrapAngle } from './util.js';
import { VALLEYS } from './world.js';
import { MAP } from './maps.js';
import { Bot, BOTS } from './bot.js';

export const LAPS = 1; // one big run around the mountain
const GHOST = 'bb-ghost-3-' + MAP.id;
const PARTS = new Set(PANELS.map(p => p[0]).filter(n => !n.startsWith('wheel')));
const A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), rgb = p => { const c = new THREE.Color(p).convertLinearToSRGB(); return [c.r, c.g, c.b]; };

const NEWS = W => W.news ||= [...W.trouble.map(t => ({ s: t.lane[0][0] - 45, text: t.say })), { s: W.canyon.s - 118, text: MAP.leapSay }, ...W.mist.map(m => ({ s: m.s - m.r - 30, text: MAP.fogSay || 'Fog ahead!' }))];
export class Run {
  // o: { stage, sound, race, slot, me, who, send, sendCar, now, say, solo }
  constructor(o) {
    Object.assign(this, o); const W = this.world = o.stage.world; this.rivals = new Map(); this.acc = 0; this.tx = 0; this.clashes = {}; this.hud = {}; this.t = -9e9; this.beeps = 9; this.playing = o.race.cars.includes(o.slot); this.laps = -1; this.gate = 0; this.dist = -20; this.near = -1; this.ext = W.L - 20; this.pick = {}; this.fork = null; this.lapAt = 0; this.best = null; this.done = null; this.wrong = 0; this.stuck = 0; this.safe = 0; this.swap = 0; this.input = { steer: 0, gas: 0, brake: 0 }; this.beat = new Beat(); this.at = new THREE.Vector3(); this.aq = new THREE.Quaternion(); this.camP = new THREE.Vector3(); this.camL = new THREE.Vector3(); this.wrecks = 0; this.leap = 0; this.off = null; this.fallen = false; this.tape = []; this.fov = 62;
    if (this.playing) {
      const me = o.me, spec = CARS[me.car]; this.car = new Car(W, spec); this.car.help = me.help; this.car.shellHarm = HELP[me.help].harm; this.view = new CarView(spec, PAINTS[me.paint], o.stage.scene, o.stage.debris, { hero: true });
      // little drivers start at the front
      const info = Object.fromEntries(o.who), order = [...o.race.cars].sort((a, b) => (info[b]?.help || 0) - (info[a]?.help || 0) || ((a * 7 + o.race.n) % 11) - ((b * 7 + o.race.n) % 11) || a - b); this.car.put(W.grid(o.bots ? me.help ? 0 : o.bots : order.indexOf(o.slot))); // against bots a little driver starts in front, a big one at the back
      this.ang = Math.atan2(this.car.p.z, this.car.p.x); this.recall(); this.snap();
      if (o.solo && !o.test && !o.bots) this.loadGhost();
    }
    this.roster(o.who); if (o.bots) this.addBots(o.bots);
  }
  // cars this phone drives by itself, in a race for one
  addBots(n) { const cars = [0, 1, 2, 3].filter(c => c !== this.me.car), paints = PAINTS.map((_, i) => i).filter(i => i !== this.me.paint), names = [...BOTS], take = l => l.splice(Math.random() * l.length | 0, 1)[0]; for (let i = 0; i < n; i++) { const info = { name: take(names), car: take(cars) ?? i, paint: take(paints), help: 0, bot: true }, b = new Bot(this, i + 1, info); this.rivals.set(i + 1, b); } this.bots = [...this.rivals.values()].filter(r => r.bot); }
  roster(who) { this.who = who; for (const [slot, info] of who) { if (slot === this.slot || !this.race.cars.includes(slot)) continue; const r = this.rivals.get(slot); if (!r) { const spec = CARS[info.car] || CARS[0], q = new Rival(slot, spec, new CarView(spec, PAINTS[info.paint] || PAINTS[0], this.stage.scene, this.stage.debris), this.world); q.info = info; this.rivals.set(slot, q); } else r.info = info; } for (const [slot, r] of this.rivals) if (!r.bot) r.away = !who.some(w => w[0] === slot); }
  hearCar(buf) { const s = unpack(buf); if (s) this.rivals.get(s.slot)?.hear(s, this.beat.t ?? this.now()); }
  hearX(slot, m) {
    const r = this.rivals.get(slot); if (!r || !Array.isArray(m)) return;
    if (m[0] === 'hit') this.smash(r, { p: m[1], d: m[2], v: m[3], h: m[4], k: m[5] | 0 });
    else if (m[0] === 'off' && PARTS.has(m[1])) { r.shell.drop(m[1]); r.view.tear(m[1], r.v, 3); }
    else if (m[0] === 'new') r.fresh();
    else if (m[0] === 'bump' && m[1] === this.slot && this.car && !this.safe && !this.done && this.time - (this.clashes[slot] || -9) > .45) { this.clashes[slot] = this.time; if (![...m[2], ...m[3]].every(Number.isFinite)) return; this.car.shove(m[2], m[3]); r.knock(A.fromArray(m[2]).negate(), this.beat.t); }
  }
  smash(r, hit) { if (![...hit.p, ...hit.d, hit.v, hit.h].every(Number.isFinite)) return; const off = r.shell.take(hit), d = r.p.distanceTo(this.stage.cam.position); this.break(r.view, hit, off, r.v, PAINTS[r.info.paint], r.shell); if (d < 130) this.sound.crash(hit.v, clamp(1 - d / 130, 0, 1) * .7); }
  break(view, hit, off, vel, paint, shell) { view.g.updateMatrixWorld(); view.dent(hit); A.fromArray(hit.d).transformDirection(view.g.matrixWorld); const power = 3 + Math.min(hit.v, 32) * .45; for (const k of off) view.tear(k, vel, power, A, hit.k); for (const k of shell.loose) view.loosen(k); if (shell.wreck && hit.shred > 17) view.snap(vel, power, hit.k); if (hit.v > 3) { B.fromArray(hit.p).applyMatrix4(view.g.matrixWorld); this.stage.fx.crash(B, vel, hit.v, rgb(paint)); } }
  get time() { return this.stage.time; }

  frame(dt, input) {
    const now = this.now(), t = this.t = now - this.race.start; const n = Math.ceil(-t / 1000); if (t < 0 && n <= 3 && n < this.beeps) { this.beeps = n; this.sound.beep(false); this.say(String(n), 'count'); } else if (t >= 0 && this.beeps) { if (t < 1500) { this.sound.beep(true); this.say('GO!', 'count go'); } this.beeps = 0; }
    const jumped = this.beat.tick(now, dt), even = this.beat.t; for (const r of this.rivals.values()) { if (jumped) r.rebase(even); r.update(even, dt, this.car ? r.p.distanceTo(this.car.p) : 99); }
    if (this.car) this.mine(dt, t, input); if (this.bots) Bot.clashes(this.bots, this.stage.fx);
    // cones: everybody's car knocks them over, on every phone
    const W = this.world; for (const r of this.rivals.values()) if (r.s && !r.away && !r.bot) { A.set(0, 0, 1).applyQuaternion(r.q); W.bowl(r.p, A.x, A.z, r.spec.box[0], r.spec.box[3], r.v); } W.rollCones(dt); if (this.car?.bowled) { this.sound.cone(this.car.bowled); this.car.bowled = 0; }
    let near = null, nd = 1e9; const cam = this.stage.cam.position; for (const r of this.rivals.values()) { if (!r.s) continue; const d = r.p.distanceTo(cam); r.view.away(d * this.stage.cam.fov / 62); r.view.stop(r.s.flags & 2); if (d < nd) { nd = d; near = r; } if (d < 160) { this.stage.fx.trail(r.view, r.v, Math.abs(r.s.steer) * .5, r.s.gas, dt); if (d < 90) this.stage.fx.engine(this.hood(r.view), r.v, r.shell.dmg, dt); r.view.flap(dt, r.speed); } } this.sound.near(near, nd);
  }
  hood(v) { return C.set((Math.random() - .5) * .5, .5, v.spec.box[3] * .6).applyQuaternion(v.q).add(v.p); }

  mine(dt, t, input) {
    const c = this.car, W = this.world, L = W.L, started = t >= 0, I = this.input; let want = input;
    if (this.done) want = { steer: 0, gas: .35, brake: 0 }; if (!started) want = { steer: input.steer, gas: 0, brake: 1 };
    I.steer += clamp(want.steer - I.steer, -7 * dt, 7 * dt); I.gas += clamp(want.gas - I.gas, -9 * dt, 6 * dt); I.brake += clamp(want.brake - I.brake, -12 * dt, 14 * dt);
    const s = W.follow(this.ext, this.pick); let act; if (this.done) { act = assist(c, { ...I }, 2, s, this.pick); act.gas = Math.min(act.gas, .3); if (c.speed > 13) act.gas = 0; } else act = started ? assist(c, I, c.help, s, this.pick) : { ...I }; act.off = !started;
    const air = c.air, vy = c.v.y, wet = c.wet; this.acc = Math.min(this.acc + dt, .1); while (this.acc >= STEP) { this.acc -= STEP; if (!started) { c.v.x *= .9; c.v.z *= .9; } c.step(STEP, act); } if (!started) c.gas = input.gas;
    if (c.broken) { c.broken = false; const help = c.help; c.set(c.spec); c.help = help; this.newCar(); }
    if (air > .3 && c.on) this.sound.land(-vy + 2);
    // how far was that jump?
    if (!c.on && !this.off) this.off = c.p.clone(); else if (c.on && this.off) { const m = Math.hypot(c.p.x - this.off.x, c.p.z - this.off.z); this.off = null; if (air > .55 && started && !this.done && !this.safe && !c.shell.wreck && !this.fallen && !W.fell(c.p)) { this.leap = Math.max(this.leap, m); this.say(`${m > 38 ? 'Huge jump' : 'Jump'}: ${Math.round(m)} m`, 'nice', 1.6); if (m > 38) this.sound.gate(); } }
    // into the canyon: a new car waits on the other side
    if (!this.fallen && started && W.fell(c.p)) { this.fallen = true; if (W.canyon.lava) { this.sound.boom(1); this.stage.fx.boom(c.p, c.v); } else this.sound.splash(24); if (!this.done) this.swap = Math.min(HELP[c.help].swap, 3); } if (wet < .1 && c.wet > .15 && c.speed > 6) this.sound.splash(c.speed);
    // other cars
    if (started && !this.safe && !this.done) for (const r of this.rivals.values()) { if (r.safe || r.away) continue; const j = c.clash({ p: r.p, v: r.v, q: r.q, spec: r.spec }); if (j) { if (r.bot) r.car.shove(j.j, j.r); else if (this.time - (this.clashes[r.slot] || -9) > .45 && j.hard > .4) this.send(['x', ['bump', r.slot, j.j, j.r]]); this.clashes[r.slot] = this.time; if (j.hard > .4) r.knock(A.fromArray(j.j), this.beat.t); if (j.hard > 1 || (Math.random() < .35 && B.copy(c.v).sub(r.v).lengthSq() > 9)) for (let i = 0; i < Math.min(6, 1 + j.hard); i++) this.stage.fx.spark(B.fromArray(j.r).add(r.p), c.v); } }
    // crashes
    for (const h of c.hits.splice(0)) { this.sound.crash(h.v, h.v < 3 ? .5 : 1); this.break(this.view, h, h.off || [], c.v, PAINTS[this.me.paint], c.shell); if (h.v > 5) this.shake = Math.min(1, h.v / 16); if (h.v > 2.4) this.send(['x', ['hit', h.p, h.d, h.v, h.off ? h.h : 0, h.k]]); if (h.wreck) { if (!this.fallen) this.swap = HELP[c.help].swap; this.wrecks++; this.crashed = true; } }
    // what hangs loose gets blown off sooner or later
    for (const k of [...c.shell.loose]) if (Math.random() < dt * clamp((c.speed - 9) / 30, 0, 1) * .3) { c.shell.drop(k); this.view.tear(k, c.v, 3); this.send(['x', ['off', k]]); this.sound.crash(3, .5); }
    if (this.swap > 0) { this.swap -= dt; this.say(`New car in ${Math.max(1, Math.ceil(this.swap))}`, 'wreck', .3); if (this.swap <= 0) this.newCar(); }
    this.safe = Math.max(0, this.safe - dt);
    // on its roof, or stuck against something
    if (!c.shell.wreck && started && !this.done) { if (c.over > 1.6) this.back(); this.stuck = c.help && c.speed < 1.2 ? this.stuck + dt : 0; if (this.stuck > 2.2) this.back(); }
    // The picture. The physics move in fixed steps, so draw the car where it is between two of them.
    this.between(); this.view.pose(this.at, this.aq, c.wheels.map(w => w.len), c.wheels.map(w => w.spin), -c.steer); this.view.setMud(clamp(this.view.mud + dt * (c.speed * .00022 + (c.wet > .1 ? c.speed * .0009 : 0)), 0, .85));
    if (started) this.stage.fx.trail(this.view, c.v, c.slide, act.gas, dt); this.stage.fx.engine(this.hood(this.view), c.v, c.shell.dmg, dt); this.view.flap(dt, c.speed);
    this.view.stop(act.brake > .1); this.sound.drive(c, c.shell.dead); this.sound.fire(W.fires.reduce((d, f) => Math.min(d, Math.hypot(f.x - c.p.x, f.z - c.p.z)), 99)); this.follow(dt); if (started) { this.count(t); if (this.solo && !this.test && !this.bots) this.haunt(t); }
    // tell the others, 20 times a second
    this.tx += dt; if (this.tx > .05) { this.tx = Math.min(this.tx - .05, .05); if (this.sendCar) this.sendCar(pack({ t: Math.round(this.beat.t - this.acc * 1000), p: c.p, v: c.v, q: c.q, w: c.w, steer: c.steer / .45, gas: c.gas, dmg: c.shell.dmg, dist: this.dist, flags: (c.on ? 1 : 0) | (act.brake ? 2 : 0) | (this.safe ? 4 : 0) | (c.shell.dead ? 8 : 0) | (this.done ? 16 : 0) })); }
  }
  between() { const c = this.car, e = this.acc; this.at.copy(c.p).addScaledVector(c.v, e); Q.set(c.w.x * e / 2, c.w.y * e / 2, c.w.z * e / 2, 0).multiply(c.q); this.aq.set(c.q.x + Q.x, c.q.y + Q.y, c.q.z + Q.z, c.q.w + Q.w).normalize(); }
  back() {
    const W = this.world, l = Math.max(0, this.laps) * W.L, s = this.laps < 0 ? this.dist : W.safeSpot(this.ext, this.fallen || W.fell(this.car.p)), here = this.laps < 0 ? ((Math.round(s) % W.L) + W.L) % W.L : s; if (this.laps >= 0) { this.ext = s; this.dist = l + W.prog[s]; } this.near = -1; this.fallen = false; this.off = null; let side = 0; const way = W.lane[here];
    for (const o of [0, 2.4, -2.4, 3.6, -3.6]) { const p = W.at(here, side = o * (way ? .5 : 1) + way); if (![...this.rivals.values()].some(r => r.s && Math.hypot(r.p.x - p.x, r.p.z - p.z) < 5)) break; } this.car.put(W.at(here, side)); this.ang = Math.atan2(this.car.p.z, this.car.p.x); this.car.dodge = Math.sign(way); this.car.share = 1; this.safe = 1.6; this.stuck = 0; this.snap();
  }
  newCar() { this.swap = 0; this.car.fresh(); this.view.fresh(); this.send(['x', ['new']]); this.back(); this.sound.shiny(); this.say('Good as new!', 'nice', 1.2); }
  // test drive: straight to a valley
  jump(i, at) { const g = this.world.gates; if (this.car.shell.wreck) return; this.laps = Math.max(0, this.laps); this.gate = i + 1 > 6 ? 0 : i + 1; this.near = -1; this.ext = at ?? (i ? g[i].s : 0) + 40; this.dist = this.world.prog[this.ext]; this.laps = 0; this.back(); }
  reset() { if (!this.car || this.t < 0 || this.done || this.car.shell.wreck || this.safe > .4) return; this.back(); }

  // laps and gates. A gate counts wherever you cross its line, as long as they come in order.
  count(t) {
    const c = this.car, W = this.world, g = W.gates[this.gate], a = Math.atan2(c.p.z, c.p.x), d0 = wrapAngle(this.ang - g.a), d1 = wrapAngle(a - g.a); this.ang = a;
    if (!this.done && d0 < 0 && d1 >= 0 && d1 - d0 < .6) {
      if (this.gate === 0) { this.laps++; if (this.laps > 0) { const lap = t - this.lapAt; if (!this.best || lap < this.best) this.best = lap; this.lapDone(lap); if (this.laps >= LAPS && !this.test) this.finish(t); else if (this.test) this.sound.lap(); else { this.sound.lap(); this.say(this.laps === LAPS - 1 ? 'Last lap!' : `Lap ${this.laps + 1}`, 'nice', 1.8); } } this.lapAt = this.laps ? t : 0; } else this.sound.gate();
      this.gate = (this.gate + 1) % W.gates.length; this.near = -1;
    }
    const G = W.gates, prev = G[(this.gate + 6) % 7].s, next = G[this.gate].s; if (this.laps < 0) { this.dist = -clamp(Math.hypot(c.p.x - W.P[0][0], c.p.z - W.P[0][1]), 1, 60); this.ext = W.L + Math.floor(this.dist); }
    else { const [s, off, ext] = W.nearest(c.p.x, c.p.z, prev, next, this.scan = this.near >= 0 && (this.tick = (this.tick || 0) + 1) % 20 ? this.near : -1); this.near = s; this.ext = ext; this.dist = this.laps * W.L + s; c.forward(A); const T = W.T[ext], along = c.v.x * T[0] + c.v.z * T[1]; this.wrong = along < -3 && off < 25 && c.speed > 4 && !c.shell.wreck ? this.wrong + 1 / 60 : 0; if (this.wrong > 1.2) this.say('Turn around', 'wreck', .3); }
    this.choose();
    // a word before each trouble, once
    const at = W.follow(this.ext, this.pick), news = this.laps < 0 || this.done ? null : NEWS(W).find(n => at > n.s && at < n.s + 50); if (news && this.told !== news) { this.told = news; this.say(news.text, 'nice', 2.4); this.sound.gate(); }
    if ((this.keep = (this.keep || 0) + 1) % 60 === 0 && !this.solo) try { sessionStorage.setItem('bb-run' + this.slot, JSON.stringify([this.race.n, this.laps, this.gate, this.dist, this.lapAt, this.best, this.ext])); } catch {}
  }
  // A fork is coming. Steering toward a road picks it, long before the car gets there, so little drivers choose too.
  choose() {
    const W = this.world, at = this.laps < 0 || this.done ? -999 : this.dist - this.laps * W.L, f = W.forks.find(f => at > f.a - 125 && at < f.a + 22); if (!f) { this.fork = null; const g = W.forkOf(this.ext); if (g) this.pick[g.id] = 1; else for (const f of W.forks) if (at > f.a + 45 && at < f.b) this.pick[f.id] = 0; return; }
    if (this.fork !== f) { this.fork = f; this.pick[f.id] = Math.random() < .5 ? 1 : 0; this.sound.gate(); }
    const st = this.input.steer; if (this.car.help) { if (Math.abs(st) > .22) { const v = st > 0 === f.side > 0 ? 1 : 0; if (v !== this.pick[f.id] && at < f.a + 6) { this.pick[f.id] = v; this.sound.tap(); } } } else if (at > f.a - 12) this.pick[f.id] = (Math.abs(st) > .3 ? st > 0 === f.side > 0 : W.D[W.cell(this.car.p.x, this.car.p.z)] * f.side > 0 || this.ext >= W.L) ? 1 : 0;
  }
  // after a reload: carry on where you were
  recall() { let r; try { r = JSON.parse(sessionStorage.getItem('bb-run' + this.slot)); } catch {} if (!r || r[0] !== this.race.n || this.race.done[this.slot]) return; [, this.laps, this.gate, this.dist, this.lapAt, this.best] = r; this.ext = r[6] ?? ((Math.round(this.dist) % this.world.L) + this.world.L) % this.world.L; if (this.laps >= 0) this.back(); }
  finish(t) { this.done = t; this.sound.win(); this.say('Finished!', 'count go', 2.5); this.send(['done', this.race.n, Math.round(t), Math.round(this.leap * 10)]); this.onDone?.(); }

  // which valley somebody is in
  static place(W, dist) { const s = ((dist % W.L) + W.L) % W.L; let v = 0; W.gates.forEach((g, i) => { if (i && s >= g.s) v = i; }); return VALLEYS[v % 6]; }

  /* ---- the camera behind the car ---- */
  snap() { const c = this.car; c.forward(A).setY(0).normalize(); this.dir = Math.atan2(A.x, A.z); this.between(); this.camY = this.at.y; this.follow(0); }
  follow(dt) {
    const c = this.car, big = c.spec.box[3], cam = this.stage.cam, sp = c.speed; A.set(0, 0, 1).applyQuaternion(this.aq).setY(0).normalize(); let want = Math.atan2(A.x, A.z); if (sp > 5) { const v = Math.atan2(c.v.x, c.v.z), d = wrapAngle(v - want); if (Math.abs(d) < 1.4) want += d * .42; } if (this.done && this.time) want += Math.sin((this.time) * .3) * .9; if (c.shell.dead) want = this.dir + dt * .35;
    this.dir += wrapAngle(want - this.dir) * (dt ? 1 - Math.exp(-dt * 6) : 1); this.camY = lerp(this.camY, this.at.y, dt ? 1 - Math.exp(-dt * 11) : 1); const back = (big * 1.55 + 2.4 + sp * .034 + (c.shell.dead ? 2.5 : 0)) * TUNE.camera, up = 1.5 + c.spec.box[2] * .55 + (c.ride - .4) * .4, x = Math.sin(this.dir), z = Math.cos(this.dir);
    this.camP.set(this.at.x - x * back, this.camY + up, this.at.z - z * back); const floor = this.world.height(this.camP.x, this.camP.z) + .8; if (this.camP.y < floor) this.camP.y = floor; cam.position.copy(this.camP); this.shake = Math.max(0, (this.shake || 0) - dt * 2.2); const rough = this.shake * .35 + clamp(sp / 40, 0, 1) ** 2 * .012 * c.on / 4; if (rough) { cam.position.x += (Math.random() - .5) * rough; cam.position.y += (Math.random() - .5) * rough; }
    cam.lookAt(this.at.x + x * 5, this.camY + up * .12 + .1, this.at.z + z * 5); const fov = 58 + clamp(sp / 40, 0, 1) * 15; this.fov = lerp(this.fov, fov, dt ? dt * 3 : 1); if (Math.abs(cam.fov - this.fov) > .02) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }

  /* ---- alone on the road: race your own best lap ---- */
  loadGhost() { let g; try { g = JSON.parse(localStorage.getItem(GHOST)); } catch {} if (g?.t && Array.isArray(g.l)) { this.old = g; const spec = CARS[g.car] || CARS[0]; this.gv = new CarView(spec, '#bfe3ff', this.stage.scene, this.stage.debris, { ghost: true }); this.gv.show(false); } }
  haunt(t) {
    if (this.done) { this.gv?.show(false); return; } const T = t - this.lapAt; if (this.laps < 0) return; const c = this.car, k = Math.floor(T / 100); if (this.tape.length <= k) this.tape.push([c.p.x, c.p.y, c.p.z, c.q.x, c.q.y, c.q.z, c.q.w].map(v => Math.round(v * 100) / 100));
    if (this.gv) { const l = this.old.l, a = l[k], b = l[k + 1]; this.gv.show(!!b); if (b) { const u = T / 100 - k; this.gv.p.set(lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)); this.gv.q.set(a[3], a[4], a[5], a[6]).slerp(Q.set(b[3], b[4], b[5], b[6]), u).normalize(); this.gv.settle(this.world, 1 / 60, 0, Math.hypot(b[0] - a[0], b[2] - a[2]) * 10); } }
  }
  lapDone(ms) { if (!this.solo || this.test || this.bots) return; if (this.tape.length > 100 && (!this.old || ms < this.old.t)) { this.old = { t: ms, car: this.me.car, l: this.tape }; try { localStorage.setItem(GHOST, JSON.stringify(this.old)); } catch {} if (!this.gv) this.gv = new CarView(CARS[this.me.car], '#bfe3ff', this.stage.scene, this.stage.debris, { ghost: true }); this.record = true; } this.tape = []; }

  // everybody, best first: { slot, info, dist, ms, me }
  order() { const D = this.race.done, l = []; for (const slot of this.race.cars) { const mine = slot === this.slot, r = this.rivals.get(slot), info = mine ? this.me : r?.info; if (!info) continue; l.push({ slot, info, dist: mine ? this.dist : r.dist, ms: D[slot]?.[0] ?? (mine && this.done ? this.done : null), leap: (D[slot]?.[1] ?? (mine ? this.leap * 10 : 0)) / 10, me: mine, away: r?.away, p: mine ? this.car.p : r.p }); } return l.sort((a, b) => a.ms != null || b.ms != null ? (a.ms ?? 1e12) - (b.ms ?? 1e12) : b.dist - a.dist); }
  actors() { const l = [...this.rivals.values()].filter(r => r.s && !r.away); if (this.car) l.push({ p: this.car.p, v: this.car.v, q: this.car.q, dist: this.dist, spec: this.car.spec, slot: this.slot }); return l; }
  free() { this.view?.free(); this.gv?.free(); for (const r of this.rivals.values()) r.view.free(); this.rivals.clear(); this.sound.quiet(); }
}
const Q = new THREE.Quaternion();
