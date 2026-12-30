// The connection to the room, the shared clock, and the small packets that carry a car's position.
import * as THREE from 'three';
import { clamp, lerp, smooth } from './util.js';
import { G, Shell } from './car.js';

export const letters = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), n => 'ABCDEFGHJKLMNPRSTUVWXYZ'[n % 23]).join('');
export function savedId(key) { let id; try { id = localStorage.getItem(key); } catch {} if (!/^[a-z0-9]{12}$/.test(id || '')) { id = Array.from(crypto.getRandomValues(new Uint8Array(12)), n => 'abcdefghijklmnopqrstuvwxyz0123456789'[n % 36]).join(''); try { localStorage.setItem(key, id); } catch {} } return id; }

export class Link {
  constructor(role, room, id, on) {
    Object.assign(this, { role, room, id, on, ws: null, tries: 0, done: false, off: 0, rtt: 999, pings: [], slot: -1 });
    this.wake = () => { if (!document.hidden && !this.done && (!this.ws || this.ws.readyState > 1)) this.connect(); }; document.addEventListener('visibilitychange', this.wake); addEventListener('online', this.wake); this.connect(); this.beat = setInterval(() => this.ping(), 2000);
  }
  now() { return Date.now() + this.off; }
  connect() {
    clearTimeout(this.timer); if (this.ws && this.ws.readyState < 2) try { this.ws.close(); } catch {}
    const ws = this.ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?role=${this.role}&room=${this.room}&id=${this.id}`); ws.binaryType = 'arraybuffer';
    ws.onmessage = e => {
      if (ws !== this.ws) return; this.tries = 0; if (typeof e.data !== 'string') { this.on.car?.(e.data); return; }
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m[0] === 'refused') { this.stop(); this.on.status?.('refused', m[1]); } else if (m[0] === 'hi') { this.slot = m[1]; if (this.rtt > 900) this.off = m[2] - Date.now(); this.pings = []; for (let i = 0; i < 5; i++) setTimeout(() => this.ping(), i * 150); this.on.status?.('open'); this.on.message(m); }
      // the quickest answers tell the time best
      else if (m[0] === 't') { const t = Date.now(), rtt = t - m[1]; this.pings.push([rtt, m[2] + rtt / 2 - t]); if (this.pings.length > 12) this.pings.shift(); const best = this.pings.reduce((a, b) => b[0] < a[0] ? b : a); this.off = this.pings.length < 5 ? best[1] : lerp(this.off, best[1], .5); this.rtt = rtt; }
      else this.on.message(m);
    };
    ws.onclose = e => { if (ws !== this.ws || this.done) return; if (e.code >= 4000) { this.stop(); this.on.status?.('refused', e.code); return; } this.on.status?.('lost'); this.timer = setTimeout(() => this.connect(), Math.min(5000, 400 * 2 ** this.tries++)); };
  }
  get up() { return this.ws?.readyState === 1; }
  ping() { if (this.up) this.ws.send(JSON.stringify(['t', Date.now()])); }
  send(m) { if (this.up) this.ws.send(JSON.stringify(m)); }
  // positions are thrown away, not queued, when the line is slow
  car(buf) { if (this.up && this.ws.bufferedAmount < 400) this.ws.send(buf); }
  stop() { this.done = true; clearTimeout(this.timer); clearInterval(this.beat); document.removeEventListener('visibilitychange', this.wake); removeEventListener('online', this.wake); try { this.ws.close(); } catch {} }
}

/* ---- a car in 38 bytes ---- */
export const FLAG = { ground: 1, brake: 2, safe: 4, wreck: 8, done: 16 };
const i16 = v => clamp(Math.round(v), -32767, 32767);
export function pack(c) { const b = new ArrayBuffer(38), d = new DataView(b); d.setUint8(1, 1); d.setUint32(2, c.t % 4294967296); d.setInt16(6, i16(c.p.x * 40)); d.setUint16(8, clamp(Math.round(c.p.y * 128), 0, 65535)); d.setInt16(10, i16(c.p.z * 40)); d.setInt16(12, i16(c.v.x * 200)); d.setInt16(14, i16(c.v.y * 200)); d.setInt16(16, i16(c.v.z * 200)); [c.q.x, c.q.y, c.q.z, c.q.w].forEach((v, i) => d.setInt16(18 + i * 2, i16(v * 32767))); [c.w.x, c.w.y, c.w.z].forEach((v, i) => d.setInt16(26 + i * 2, i16(v * 1000))); d.setInt8(32, clamp(Math.round(c.steer * 127), -127, 127)); d.setUint8(33, clamp(Math.round(c.gas * 255), 0, 255)); d.setUint8(34, c.flags); d.setUint8(35, clamp(Math.round(c.dmg * 255), 0, 255)); d.setUint16(36, clamp(Math.round(c.dist + 1000), 0, 65535)); return b; }
export function unpack(b) { const d = new DataView(b); if (b.byteLength !== 38 || d.getUint8(1) !== 1) return null; const f = (o, k) => d.getInt16(o) / k; return { slot: d.getUint8(0), t: d.getUint32(2), p: new THREE.Vector3(f(6, 40), d.getUint16(8) / 128, f(10, 40)), v: new THREE.Vector3(f(12, 200), f(14, 200), f(16, 200)), q: new THREE.Quaternion(f(18, 32767), f(20, 32767), f(22, 32767), f(24, 32767)).normalize(), w: new THREE.Vector3(f(26, 1000), f(28, 1000), f(30, 1000)), steer: d.getInt8(32) / 127, gas: d.getUint8(33) / 255, flags: d.getUint8(34), dmg: d.getUint8(35) / 255, dist: d.getUint16(36) - 1000 }; }

const V = () => new THREE.Vector3(), Qt = () => new THREE.Quaternion(), dv = V(), dq = Qt(), g0 = V(), g1 = V(), wv = V(), wq = Qt();
// an error that melts away: starts with the speed it had and never kinks (a critically damped spring)
function melt(e, ev, k, dt) { const x = Math.exp(-k * dt); for (const a of ['x', 'y', 'z']) { const t = (ev[a] + k * e[a]) * dt; e[a] = (e[a] + t) * x; ev[a] = (ev[a] - k * t) * x; } }
const turn = (q, w, t, out) => { const a = w.length() * t; if (a < 1e-6) return out.copy(q); return out.setFromAxisAngle(dv.copy(w).normalize(), a).multiply(q); };
export const EASE = { k: 14, kr: 18, keep: 1, keepR: .3, pull: 1, late: .11 };
// Somebody else's car. News is always a little old, so this works out where the car is right now.
// When fresh news disagrees with that, both the place and the speed of the mistake melt away, so the car never jumps or jerks.
export class Rival {
  constructor(slot, spec, view, world) { Object.assign(this, { slot, spec, view, world }); this.p = V().set(0, -50, 0); this.v = V(); this.q = Qt(); this.gq = Qt(); this.e = V(); this.ev = V(); this.r = V(); this.rv = V(); this.last = V(); this.vis = V(); this.s = null; this.pull = 0; this.kick = null; this.late = 0; this.shell = new Shell(spec); this.dist = -999; this.speed = 0; this.seen = 0; this.lag = 0; }
  hear(s, now) {
    const old = this.s; if (old && ((s.t - old.t) | 0) <= 0) return; const first = !old || now - this.seen > 3000; s.rel = s.p.y - this.world.height(s.p.x, s.p.z, s.p.y); if (s.rel > 3) s.flags &= ~FLAG.ground; // over the edge already
    if (first) this.pull = 0; else { // is it speeding up or braking? A sudden change is a crash, not a pedal.
      const gap = ((s.t - old.t) | 0) / 1000, a = (s.v.length() - old.v.length()) / Math.max(.02, gap); this.pull += ((Math.abs(a) < 20 ? a : 0) - this.pull) * .4;
      const k = this.kick; if (k && (((s.t - k.t) | 0) > k.wait || dv.copy(s.v).sub(old.v).dot(k.v) > k.v.lengthSq() * .4)) this.kick = null;
    }
    this.s = s; this.seen = now; this.dist = s.dist; this.lag = this.age(now) + this.late; this.rebase(first ? now : this.when ?? now, first);
  }
  // keep showing the car where it was, and let the difference melt
  rebase(now, hard) {
    if (!this.s) return; this.guess(now - 16, g0); this.guess(now, g1); this.spin(now); this.e.copy(this.p).sub(g1);
    if (hard || this.e.length() > 14) { this.e.set(0, 0, 0); this.ev.set(0, 0, 0); this.r.set(0, 0, 0); this.rv.set(0, 0, 0); this.p.copy(g1); this.last.copy(g1); this.q.copy(this.gq); return; }
    this.ev.copy(this.vis).sub(g1.sub(g0).multiplyScalar(62.5)).multiplyScalar(EASE.keep).clampLength(0, 25);
    wq.copy(this.gq).conjugate().premultiply(this.q); if (wq.w < 0) wq.set(-wq.x, -wq.y, -wq.z, -wq.w); const a = 2 * Math.acos(clamp(wq.w, -1, 1)), n = Math.sin(a / 2); this.rv.add(wv.copy(this.sw || this.s.w).sub(this.s.w)); this.sw = this.s.w; if (n > 1e-4) this.r.set(wq.x, wq.y, wq.z).multiplyScalar(a / n); else this.r.set(0, 0, 0); this.rv.multiplyScalar(EASE.keepR).clampLength(0, 8);
  }
  // a car far from me is shown a touch late: nobody can tell, and it takes less guessing
  age(now) { return clamp((((now % 4294967296) - this.s.t) % 4294967296) / 1000 - this.late, -.12, 2); }
  // no news for a while: ease to a stop instead of driving off blindly
  ahead(now) { const t = this.age(now); return t < .3 ? t : .3 + (1 - Math.exp((.3 - t) * 3)) / 3; }
  guess(now, out) {
    const s = this.s, t = this.ahead(now), a = s.w.y * t * .5, c = Math.cos(a), n = Math.sin(a), hold = s.flags & FLAG.wreck ? Math.max(0, 1 - t * 1.5) : 1, sp = s.v.length(), gain = sp > 3 ? clamp(this.pull * EASE.pull * t * .5 / sp, -.5, .5) : 0; dv.set(s.v.x * c + s.v.z * n, s.v.y, -s.v.x * n + s.v.z * c).multiplyScalar(1 + gain); out.copy(s.p).addScaledVector(dv, t * hold);
    if (this.kick) out.addScaledVector(this.kick.v, clamp((now - this.kick.t) / 1000, 0, .4));
    const h = this.world.height(out.x, out.z, out.y); if (s.flags & FLAG.ground) out.y = Math.max(h + s.rel, out.y - G * t * t / 2 - .3); else out.y = Math.max(h + .25, out.y - G * t * t / 2); return out; // the ground may end: then it flies
  }
  spin(now) { return turn(this.s.q, this.s.w, clamp(this.age(now), -.12, .25), this.gq); }
  // My car just hit it. Its own phone will say so soon; until then, show it being knocked away.
  knock(j, now) { this.vis.addScaledVector(j, 1 / this.spec.m); this.kick = { t: now, v: j.clone().multiplyScalar(1 / this.spec.m).clampLength(0, 25), wait: this.lag * 1000 + 40 }; }
  // far: metres between this car and me
  update(now, dt, far = 0) {
    this.when = now; this.late += clamp(EASE.late * smooth(14, 40, far) - this.late, -dt * .12, dt * .12); if (!this.s) { this.view.show(false); return; } this.view.show(now - this.seen < 6000); const s = this.s; if (this.kick && now - this.kick.t > 700) { this.kick = null; this.rebase(now); }
    melt(this.e, this.ev, EASE.k / (1 + Math.max(0, this.e.length() - .6) * .45), dt); melt(this.r, this.rv, EASE.kr, dt); this.guess(now, this.p).add(this.e); this.spin(now); turn(this.gq, this.r, 1, this.q).normalize();
    if (dt > 0) this.vis.copy(this.p).sub(this.last).multiplyScalar(1 / dt).clampLength(0, 70); this.last.copy(this.p); const a = s.w.y * Math.min(.3, this.age(now)), c = Math.cos(a), n = Math.sin(a); this.v.set(s.v.x * c + s.v.z * n, s.v.y, -s.v.x * n + s.v.z * c); if (this.kick) this.v.add(this.kick.v);
    this.view.p.copy(this.p); this.view.q.copy(this.q); dv.set(0, 0, 1).applyQuaternion(this.q); this.speed = this.v.dot(dv); this.view.settle(this.world, dt, -s.steer * .45, this.speed); this.view.setMud(Math.min(.85, this.view.mud + dt * Math.abs(this.speed) * .00022));
    // In case the news of a new car got lost. A crash can arrive before the next position does, so wait a moment.
    this.odd = this.shell.dmg > .3 && s.dmg < .02 && !(s.flags & FLAG.wreck) ? (this.odd || 0) + dt : 0; if (this.odd > 1.2) this.fresh();
  }
  get safe() { return !this.s || !!(this.s.flags & (FLAG.safe | FLAG.done)); }
  fresh() { this.shell.fresh(); this.view.fresh(); }
}
// A clock that runs as evenly as the pictures do, and leans gently toward the shared one.
export class Beat {
  constructor() { this.t = null; }
  // true if it had to jump
  tick(now, dt) { const t = this.t === null ? null : this.t + dt * 1000; if (t === null || Math.abs(now - t) > 120) { const j = this.t !== null; this.t = now; return j; } this.t = lerp(t, now, 1 - Math.exp(-dt * 1.2)); return false; }
}
