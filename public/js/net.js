// The connection to the room, the shared clock, and the small packets that carry a car's position.
import * as THREE from 'three';
import { clamp, lerp } from './util.js';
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

const dv = new THREE.Vector3(), dq = new THREE.Quaternion(), tp = new THREE.Vector3();
// Somebody else's car. News is always a little old, so this works out where the car is right now
// and slides any mistake away instead of jumping.
export class Rival {
  constructor(slot, spec, view, world) { Object.assign(this, { slot, spec, view, world }); this.p = new THREE.Vector3(0, -50, 0); this.v = new THREE.Vector3(); this.q = new THREE.Quaternion(); this.err = new THREE.Vector3(); this.s = null; this.shell = new Shell(spec); this.dist = -999; this.speed = 0; this.seen = 0; this.lag = 0; }
  hear(s, now) { const old = this.s; if (old && ((s.t - old.t) | 0) <= 0) return; const first = !old || now - this.seen > 3000; if (!first) this.guess(now); const was = tp.copy(this.p).add(this.err).clone(); this.s = s; s.rel = s.p.y - this.world.height(s.p.x, s.p.z); this.seen = now; this.dist = s.dist; this.guess(now); this.err.copy(was).sub(this.p); if (first || this.err.length() > 9) { this.err.set(0, 0, 0); this.q.copy(s.q); } this.lag = this.age(now); }
  age(now) { return clamp((((now % 4294967296) - this.s.t) | 0) / 1000, 0, .5); }
  guess(now) { const s = this.s, t = this.age(now), a = s.w.y * t * .5, c = Math.cos(a), n = Math.sin(a), hold = s.flags & FLAG.wreck ? Math.max(0, 1 - t * 1.5) : 1; dv.set(s.v.x * c + s.v.z * n, s.v.y, -s.v.x * n + s.v.z * c); this.v.copy(dv); this.p.copy(s.p).addScaledVector(dv, t * hold); const h = this.world.height(this.p.x, this.p.z); if (s.flags & FLAG.ground) this.p.y = h + s.rel; else this.p.y = Math.max(h + .25, this.p.y - G * t * t / 2); }
  update(now, dt) {
    if (!this.s) { this.view.show(false); return; } this.view.show(now - this.seen < 6000); this.guess(now); this.err.multiplyScalar(Math.exp(-7 * dt)); const s = this.s, t = Math.min(.25, this.age(now)); dq.set(s.w.x * t / 2, s.w.y * t / 2, s.w.z * t / 2, 0).multiply(s.q); dq.set(s.q.x + dq.x, s.q.y + dq.y, s.q.z + dq.z, s.q.w + dq.w).normalize(); this.q.slerp(dq, 1 - Math.exp(-16 * dt)); this.p.add(this.err); this.view.p.copy(this.p); this.view.q.copy(this.q);
    dv.set(0, 0, 1).applyQuaternion(this.q); this.speed = this.v.dot(dv); this.view.settle(this.world, dt, -s.steer * .45, this.speed); this.view.setMud(Math.min(.85, this.view.mud + dt * Math.abs(this.speed) * .00022));
    // In case the news of a new car got lost. A crash can arrive before the next position does, so wait a moment.
    this.odd = this.shell.dmg > .3 && s.dmg < .02 && !(s.flags & FLAG.wreck) ? (this.odd || 0) + dt : 0; if (this.odd > 1.2) this.fresh();
  }
  get safe() { return !this.s || !!(this.s.flags & (FLAG.safe | FLAG.done)); }
  fresh() { this.shell.fresh(); this.view.fresh(); }
}
