// The phone page: pick a car, drive alone or with others, and race.
import * as THREE from 'three';
import { Stage, Director } from './stage.js';
import { Sound } from './sound.js';
import { Link, letters, savedId } from './net.js';
import { Run } from './run.js';
import { CARS, PAINTS, HELP, BARS } from './specs.js';
import { CarView } from './cars.js';
import { Car } from './car.js';
import { drawQR } from './qr.js';
import { clamp, clock, place } from './util.js';
import { TestDrive } from './test-drive.js';
import { MAP, MAPS } from './maps.js';
import { el, put, button, MiniMap, standings, results, mapRow } from './ui.js';

const $ = id => document.getElementById(id), q = new URLSearchParams(location.search), as = (q.get('as') || '').replace(/\W/g, ''); // ?as=2 is a second pretend phone, for testing
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k + as)) ?? d; } catch { return d; } }, write = (k, v) => { try { localStorage.setItem(k + as, JSON.stringify(v)); } catch {} };

class App {
  constructor() {
    this.root = $('app'); this.ui = $('ui'); this.stage = new Stage($('gl')); this.sound = new Sound(); const m = read('bb-me', {}); this.me = { name: String(m.name || '').slice(0, 12), car: clamp(m.car | 0, 0, 3), paint: clamp(m.paint ?? (Math.random() * PAINTS.length | 0), 0, PAINTS.length - 1) | 0, help: m.v === 2 ? clamp(m.help | 0, 0, 1) : m.help === 2 ? 1 : 0, v: 2 }; this.who = []; this.race = null; this.run = null; this.keys = {}; this.touch = { steer: 0, gas: 0, brake: 0 }; this.manual = false; this.msgT = 0; this.guard(); addEventListener('resize', () => this.fit()); addEventListener('orientationchange', () => setTimeout(() => this.fit(), 250)); this.boot();
  }
  async boot() {
    try { await this.stage.build(t => $('cover').querySelector('p').textContent = t); } catch (e) { $('cover').querySelector('p').textContent = 'This phone could not start the 3D picture. Close other tabs and try again.'; throw e; }
    const g = read('bb-graphics', 'auto'); if (g !== 'auto') this.stage.set(g); this.graphics = g; this.dir = new Director(this.stage); this.map = new MiniMap(this.stage.world, 90); this.hudBuild(); this.fit(); this.home(); const code = (q.get('r') || '').toUpperCase(); if (/^[A-Z]{4}$/.test(code)) this.join(code); $('cover').hidden = true; this.ready = true;
    let last = performance.now(); const frame = t => { requestAnimationFrame(frame); const ms = t - last; last = t; if (this.manual) return; if (this.run) this.stage.watch(ms); this.lab?.frame(ms); this.tick(clamp(ms / 1000, 0, .1)); }; requestAnimationFrame(frame);
  }
  /* ---- the screen: always sideways ---- */
  fit() { const w = innerWidth, h = innerHeight, p = this.rot = h > w; this.W = p ? h : w; this.H = p ? w : h; const s = this.root.style; s.width = this.W + 'px'; s.height = this.H + 'px'; s.transform = p ? `translate(${w}px,0) rotate(90deg)` : ''; s.setProperty('--u', Math.min(this.H / 100, this.W / 178) + 'px'); this.root.classList.toggle('rot', p); if (this.stage.r) this.stage.size(this.W, this.H); if (this.map) this.map.size(clamp(this.H * .3, 76, 170)); }
  at(e) { return this.rot ? [e.clientY, innerWidth - e.clientX] : [e.clientX, e.clientY]; }
  guard() {
    const no = e => { if (e.target.tagName !== 'INPUT' && !(e.type === 'touchmove' && e.target.closest?.('.scroll') && (!e.touches || e.touches.length < 2))) e.preventDefault(); }; for (const k of ['touchmove', 'gesturestart', 'gesturechange', 'dblclick', 'contextmenu', 'selectstart']) document.addEventListener(k, no, { passive: false }); let end = 0; document.addEventListener('touchend', e => { const t = Date.now(); if (t - end < 350 && e.target.tagName !== 'INPUT') { e.preventDefault(); e.target.closest?.('button')?.click(); } end = t; }, { passive: false });
    const wake = async () => { try { if (!this.lock || this.lock.released) this.lock = await navigator.wakeLock?.request('screen'); } catch {} }; document.addEventListener('pointerdown', wake); document.addEventListener('visibilitychange', () => { if (!document.hidden) wake(); });
    const K = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd', Space: 'd' }; addEventListener('keydown', e => { if (e.target.tagName === 'INPUT') return; if (K[e.code]) { this.keys[K[e.code]] = 1; e.preventDefault(); } if (e.code === 'KeyR' && !e.repeat) this.run?.reset(); }); addEventListener('keyup', e => { if (K[e.code]) this.keys[K[e.code]] = 0; }); addEventListener('blur', () => { this.keys = {}; });
  }
  input() { const k = this.keys, t = this.touch, s = t.steer; return { steer: clamp((k.r ? 1 : 0) - (k.l ? 1 : 0) + Math.sign(s) * Math.abs(s) ** 1.35, -1, 1), gas: k.u || t.gas ? 1 : 0, brake: k.d || t.brake ? 1 : 0 }; }

  /* ---- before the race ---- */
  home() {
    this.hud.hidden = true; this.menu?.remove(); const m = this.menu = el('menu'); this.ui.append(m); const left = el('panel garage scroll'), right = this.right = el('panel side scroll'); put(m, left, el('gap'), right);
    this.garage = left; this.drawGarage(); this.drawSide(); this.showCar();
  }
  drawGarage() {
    const me = this.me, c = CARS[me.car], L = this.garage, top = L.scrollTop, set = (k, v) => { me[k] = v; this.sound.tap(); this.saveMe(); this.drawGarage(); if (k !== 'help') this.showCar(); };
    const head = put(el('pick'), button('arrow', '‹', () => set('car', (me.car + 3) % 4)), put(el('carname'), el('big', c.name), el('small', c.kind)), button('arrow', '›', () => set('car', (me.car + 1) % 4))), bars = el('bars'); BARS.forEach((n, i) => { const b = el('bar'); b.append(el('', n, 'span')); const p = el('pips'); for (let j = 0; j < 5; j++) p.append(el(j < c.bars[i] ? 'on' : '')); b.append(p); bars.append(b); });
    const paint = el('paints'); PAINTS.forEach((p, i) => { const b = button('swatch' + (i === me.paint ? ' on' : ''), '', () => set('paint', i)); b.style.background = p; b.setAttribute('aria-label', 'Paint ' + (i + 1)); paint.append(b); }); const help = el('helps'); HELP.forEach(h => help.append(button('help' + (h.id === me.help ? ' on' : ''), `${h.icon} ${h.name}`.trim(), () => set('help', h.id))));
    L.replaceChildren(head, el('note', c.note), bars, paint, help, el('note', HELP[me.help].note)); L.scrollTop = top;
  }
  saveMe() { write('bb-me', this.me); if (this.link) this.link.send(['me', this.info()]); }
  info() { return { ...this.me, name: this.me.name || 'Driver ' + ((this.link?.slot ?? 0) + 1) }; }
  // Another map means loading the page again: that keeps the memory of a phone clean.
  setMap(id) { if (id === MAP.id) return; if (this.link && this.link.up) { this.link.send(['map', id]); return; } this.load(id); }
  load(id) { try { localStorage.setItem('bb-map' + as, id); } catch {} this.leaving = true; $('cover').querySelector('p').textContent = 'Off to ' + MAPS.find(m => m.id === id).name + '…'; $('cover').hidden = false; location.replace(this.url(this.link?.room, id)); }
  url(room, m) { const u = new URLSearchParams(); if (room) u.set('r', room); if (m) u.set('m', m); if (as) u.set('as', as); const t = u.toString(); return location.pathname + (t ? '?' + t : ''); }
  drawSide() {
    const R = this.right; if (!R || !this.menu) return; const g = button('tiny', { auto: 'Graphics: automatic', high: 'Graphics: high', light: 'Graphics: light' }[this.graphics], () => { this.graphics = { auto: 'high', high: 'light', light: 'auto' }[this.graphics]; write('bb-graphics', this.graphics); this.stage.set(this.graphics); this.drawSide(); }), snd = button('tiny', this.sound.on ? 'Sound: on' : 'Sound: off', () => { this.sound.wake(); this.sound.toggle(); this.drawSide(); });
    const maps = [mapRow(MAP.id, id => { this.sound.tap(); this.setMap(id); }), el('note where', MAP.note)];
    if (!this.link) {
      const i = el('name', '', 'input'); i.placeholder = 'Your name'; i.maxLength = 12; i.value = this.me.name; i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('aria-label', 'Your name'); i.oninput = () => { this.me.name = i.value.trim().slice(0, 12); this.saveMe(); }; const c = el('code', '', 'input'); c.placeholder = 'CODE'; c.maxLength = 4; c.autocapitalize = 'characters'; c.autocomplete = 'off'; c.spellcheck = false; c.setAttribute('aria-label', 'Race code'); c.oninput = () => { const v = c.value.toUpperCase().replace(/[^A-Z]/g, ''); c.value = v; if (v.length === 4) { c.blur(); this.join(v); } };
      R.replaceChildren(el('title', MAP.name), ...maps, button('btn bots', '🤖 Race 3 bots', () => this.alone(false, 3)), i, put(el('pair join'), button('btn go', 'Race others', () => this.join(letters())), c), put(el('pair'), button('btn', 'Solo race', () => this.alone()), button('btn', 'Test drive', () => this.alone(true))), ...(this.error ? [el('note bad', this.error)] : []), put(el('foot'), g, snd));
    } else {
      const live = !!this.race, url = `${location.origin}/?r=${this.link.room}&m=${MAP.id}`, qr = el('qr', '', 'canvas'); try { drawQR(qr, url); } catch {} const list = el('list'); for (const [slot, info] of this.who) { const d = el('dot'); d.style.background = PAINTS[info.paint]; put(list, put(el('row' + (slot === this.link.slot ? ' me' : '')), d, el('who', `${info.name} ${HELP[info.help]?.icon || ''}`), el('ms', CARS[info.car]?.name || ''))); }
      R.replaceChildren(put(el('invite'), qr, put(el(''), el('small', 'Race code'), el('roomcode', this.link.room), el('small', 'Scan to join, up to 8'), el('small', MAP.icon + ' ' + MAP.name))), ...(live ? [] : maps), list, button('btn go', live ? 'A race is running' : this.who.length > 1 ? 'Start the race' : 'Start (just you so far)', () => { if (!this.race) this.link.send(['go']); }), put(el('foot'), button('tiny', 'Leave', () => this.leave()), g, snd)); R.querySelector('.btn').disabled = live;
    }
  }
  showCar() { const W = this.stage.world, me = this.me, s = W.L - 34; this.model?.free(); const c = new Car(W, CARS[me.car]); c.put(W.spot(s, -.5)); for (let i = 0; i < 200; i++) c.step(1 / 120, { steer: 0, gas: 0, brake: 1 }); const v = this.model = new CarView(CARS[me.car], PAINTS[me.paint], this.stage.scene, this.stage.debris, { hero: true }); v.pose(c.p, c.q, c.wheels.map(w => w.len), [0, 0, 0, 0], -.35); this.modelAng = Math.atan2(W.T[s][0], W.T[s][1]); }

  /* ---- together ---- */
  join(code) {
    this.error = ''; this.link?.stop(); this.link = new Link('car', code, savedId('bb-id' + as), {
      status: (s, c) => { if (s === 'refused') { this.error = c === 4003 ? 'That race is full. Eight is the most.' : 'You opened this race somewhere else.'; this.leave(); } else if (s === 'lost') this.net.hidden = false; else { this.net.hidden = true; this.link.send(['me', this.info()]); } },
      message: m => this.hear(m), car: b => this.run?.hearCar(b),
    }); history.replaceState(null, '', this.url(code, MAP.id)); this.who = []; this.drawSide();
  }
  leave() { this.link?.stop(); this.link = null; this.race = null; this.who = []; this.endRun(); history.replaceState(null, '', this.url()); this.net.hidden = true; this.home(); }
  hear([k, a, b]) {
    if (this.leaving) return; if (k === 'map') { if (!a) this.link.send(['map', MAP.id]); else if (a !== MAP.id && MAPS.some(m => m.id === a)) this.load(a); return; }
    if (k === 'who') { this.who = a.filter(w => w[1] && CARS[w[1].car] && PAINTS[w[1].paint]).map(([s, i]) => [s, { name: String(i.name || '?').slice(0, 12), car: i.car | 0, paint: i.paint | 0, help: clamp(i.help | 0, 0, 1) }]); if (this.run) this.run.roster(this.who); else this.drawSide(); if (this.want) this.begin(); }
    else if (k === 'race') { this.race = a; if (!a) { this.want = false; this.endRun(); this.home(); } else if (this.run?.race.n === a.n) { this.run.race = a; if (this.over && !this.over.hidden) this.showResults(); } else { this.endRun(); this.want = true; this.begin(); } }
    else if (k === 'x') this.run?.hearX(a, b);
  }
  begin() { if (!this.who.length) return; this.want = false; this.start({ race: this.race, slot: this.link.slot, me: this.info(), who: this.who, send: m => this.link?.send(m), sendCar: b => this.link?.car(b), now: () => this.link ? this.link.now() : Date.now() }); }
  alone(test = false, bots = 0) { this.last = [test, bots]; const race = { n: Date.now(), start: Date.now() + (test ? -5000 : 4200), cars: Array.from({ length: bots + 1 }, (_, i) => i), done: {} }; this.race = race; this.start({ race, slot: 0, me: this.info(), who: [], send: m => { if (m[0] === 'done') race.done[0] = [m[2], m[3]]; }, sendCar: null, now: () => Date.now() + (this.skew || 0), solo: true, test, bots }); if (test) this.lab = new TestDrive(this); }
  start(o) { this.model?.free(); this.model = null; this.menu?.remove(); this.menu = null; this.hud.hidden = false; this.over.hidden = true; this.run = new Run({ ...o, stage: this.stage, sound: this.sound, say: (t, c, s) => this.say(t, c, s) }); this.run.onDone = () => setTimeout(() => this.run && this.showResults(), 2600); this.run.onNews = () => { if (!this.over.hidden && this.run?.done && !this.stopped) this.showResults(); }; this.hud.classList.toggle('watch', !this.run.playing); this.touch.steer = this.touch.gas = this.touch.brake = 0; this.hudT = 0; }
  endRun() { this.lab?.free(); this.lab = null; this.run?.free(); this.run = null; this.over.hidden = true; this.hud.hidden = true; this.say('', ''); }
  quit() { if (!this.link) { this.race = null; this.endRun(); this.home(); } else this.link.send(['lobby']); }

  /* ---- during the race ---- */
  hudBuild() {
    const h = this.hud = el('hud'); h.hidden = true; this.net = el('net', 'Reconnecting…'); this.net.hidden = true; this.over = el('over'); this.over.hidden = true; const S = this.st = { pos: el('pos'), lap: el('lap'), time: el('time'), list: el('stand'), kmh: el('kmh', '0'), dmg: el('dmg') }; S.dmgBar = el('', '', 'i'); S.dmg.append(S.dmgBar); this.msg = el('msg'); this.split = put(el('split'), el('way'), el('way')); this.split.hidden = true; this.cue = el('cue'); this.cue.hidden = true;
    const pad = this.pad = el('pad'), knob = el('knob'); put(pad, el('', '‹', 'b'), knob, el('', '›', 'b')); const zoneL = el('zone l'), zoneR = el('zone r'), gas = el('pedal gas', 'GO'), brk = el('pedal brake', 'BRAKE'); put(zoneL, pad); put(zoneR, brk, gas);
    put(h, zoneL, zoneR, put(el('tl'), this.map.c, put(el(''), S.pos, S.lap, S.list)), put(el('tr'), S.time, put(el('btns'), button('round', '↺', () => { this.sound.tap(); this.run?.reset(); }), button('round', '❚❚', () => this.pause()))), put(el('speed'), S.kmh, el('small', 'km/h'), S.dmg), this.msg, this.split, this.cue); h.querySelector('.round').setAttribute('aria-label', 'Back to the road');
    // steering: the pad stays where it is. A thumb that lands elsewhere steers from there, and the pad glows to call it back.
    let id = null, ox = 0; const home = () => { let x = 0, y = 0, e = pad; while (e && e !== this.root) { x += e.offsetLeft; y += e.offsetTop; e = e.offsetParent; } return [x + pad.offsetWidth / 2, y + pad.offsetHeight / 2]; }, move = e => { const [x, y] = this.at(e), R = pad.offsetWidth * .36, [hx, hy] = home(); let d = x - ox; if (Math.abs(d) > R * 1.5) { ox += d - Math.sign(d) * R * 1.5; d = Math.sign(d) * R * 1.5; } const v = clamp(d / R, -1, 1); this.touch.steer = Math.abs(v) < .07 ? 0 : v; knob.style.transform = `translateX(${v * R}px)`; pad.classList.toggle('away', Math.hypot(x - hx, y - hy) > pad.offsetWidth); };
    zoneL.addEventListener('pointerdown', e => { if (id !== null) return; id = e.pointerId; try { zoneL.setPointerCapture(id); } catch {} const [x, y] = this.at(e), [hx, hy] = home(); ox = Math.abs(x - hx) < pad.offsetWidth * .62 && Math.abs(y - hy) < pad.offsetHeight * 1.5 ? hx : x; pad.classList.add('held'); move(e); }); zoneL.addEventListener('pointermove', e => { if (e.pointerId === id) move(e); }); const up = e => { if (e.pointerId !== id) return; id = null; this.touch.steer = 0; knob.style.transform = ''; pad.classList.remove('held', 'away'); }; zoneL.addEventListener('pointerup', up); zoneL.addEventListener('pointercancel', up);
    // pedals: whichever is nearest to the thumb, so aim doesn't matter
    const feet = new Map(), feel = () => { const v = [...feet.values()]; this.touch.gas = v.includes('gas') ? 1 : 0; this.touch.brake = v.includes('brake') ? 1 : 0; gas.classList.toggle('on', !!this.touch.gas); brk.classList.toggle('on', !!this.touch.brake); }, which = e => { const [x] = this.at(e); return x > this.W - gas.offsetWidth * 1.12 - (this.W - (zoneR.offsetLeft + gas.offsetLeft + gas.offsetWidth)) ? 'gas' : 'brake'; }; zoneR.addEventListener('pointerdown', e => { try { zoneR.setPointerCapture(e.pointerId); } catch {} feet.set(e.pointerId, which(e)); feel(); }); zoneR.addEventListener('pointermove', e => { if (feet.has(e.pointerId)) { feet.set(e.pointerId, which(e)); feel(); } }); for (const k of ['pointerup', 'pointercancel']) zoneR.addEventListener(k, e => { feet.delete(e.pointerId); feel(); });
    this.root.append(h, this.over, this.net);
  }
  say(text, cls = '', secs = 1) { this.msg.className = 'msg ' + cls; if (this.msg.textContent !== text) { this.msg.textContent = text; if (text) { this.msg.style.animation = 'none'; void this.msg.offsetWidth; this.msg.style.animation = ''; } } this.msgT = text ? secs : 0; }
  // the race goes on for the others, so this is a menu, not a real pause
  pause() { const d = el('box'); put(d, el('h', this.link ? 'The race goes on!' : 'Taking a break'), button('btn go', 'Keep driving', () => { this.over.hidden = true; if (!this.link && this.stopped) { const w = Date.now() - this.stopped; this.run.race.start += w; } this.stopped = 0; }), button('btn', this.link ? 'End the race for everybody' : 'Back to the garage', () => { this.stopped = 0; this.quit(); }), ...(this.link ? [button('tiny', 'Leave this group', () => this.leave())] : []), button('tiny', this.sound.on ? 'Sound: on' : 'Sound: off', e => { this.sound.toggle(); e.target.textContent = this.sound.on ? 'Sound: on' : 'Sound: off'; })); this.over.replaceChildren(d); this.over.hidden = false; if (!this.link) { this.stopped = Date.now(); this.sound.quiet(); } }
  showResults() { const o = this.run.order(), d = el('box wide'), n = o.findIndex(x => x.me) + 1; if (this.run.solo && !this.run.bots) put(d, el('h', clock(this.run.done)), el('note', `${this.run.leap > 1 ? `Longest jump: ${Math.round(this.run.leap)} m. ` : ''}${this.run.record ? 'A new record! The pale car now drives that run.' : `Your record is ${clock(this.run.old?.t)}.`}`)); else { if (this.run.done && n) d.append(el('big', `You finished ${place(n)}!`)); d.append(results(o, this.race)); } if (!this.link) d.append(button('btn go', 'Race again', () => { const l = this.last; this.race = null; this.endRun(); this.alone(...l); })); put(d, button(this.link ? 'btn go' : 'btn', this.link ? 'Back to the garage, all of us' : 'Back to the garage', () => this.quit())); if (this.link && o.some(x => x.ms == null && !x.away)) d.append(button('tiny', 'Watch the others', () => { this.over.hidden = true; this.watching = true; })); this.over.replaceChildren(d); this.over.hidden = false; }
  hudTick(dt) {
    this.hudT -= dt; const R = this.run, c = R.car; if (this.hudT > 0) return; this.hudT = .1; const o = R.order(), n = o.findIndex(x => x.me) + 1, S = this.st, T = (e, v) => { if (e.textContent !== v) e.textContent = v; }; this.map.draw(o); standings(S.list, o.length > 1 ? o : [], this.H < 330 ? 5 : 8);
    // little drivers: which way around, until the thumb says so
    const q = c && !R.done && R.t > 0 && c.help && !c.shell.dead ? c.cue || 0 : 0; this.cue.hidden = !q; if (q) { T(this.cue, q > 0 ? '❯❯❯' : '❮❮❮'); this.cue.classList.toggle('left', q < 0); } if (this.cued && !q && c?.dodge) this.sound.gate(); this.cued = q;
    // the road splits: both names, and which one you are heading for
    const f = R.fork; this.split.hidden = !f; if (f) [0, 1].forEach(i => { const e = this.split.children[i], side = (i === 1) === (f.side > 0) ? 1 : 0; T(e, i ? f.names[side] + ' ❯' : '❮ ' + f.names[side]); e.classList.toggle('on', c.help && (R.pick[f.id] || 0) === side); });
    if (c) { T(S.pos, o.length > 1 ? `${place(n)}` : ''); T(S.lap, Run.place(this.stage.world, R.dist)); T(S.time, R.test ? '' : clock(R.done ?? Math.max(0, R.t))); T(S.kmh, String(Math.round(c.speed * 3.6))); const h = 1 - c.shell.dmg; S.dmgBar.style.width = h * 100 + '%'; S.dmgBar.style.background = h > .6 ? '#8fce5a' : h > .3 ? '#f2b632' : '#ec4a34'; } else { T(S.pos, 'Watching'); T(S.lap, 'You are in the next race'); T(S.time, clock(Math.max(0, R.t))); }
  }

  tick(dt) {
    const st = this.stage; let focus = null; if (this.msgT > 0 && (this.msgT -= dt) <= 0) this.msg.textContent = '';
    if (this.run && !this.stopped) { const R = this.run; R.frame(dt, this.input()); focus = R.car?.p; if (!R.playing || (this.watching && R.done)) { const l = R.actors().filter(a => a.slot !== R.slot || !R.done), w = this.dir.update(dt, l); focus = w?.p || null; } else if (R.done == null) this.watching = false; this.hudTick(dt); }
    else if (!this.run && this.model) { const a = this.modelAng + .75 + Math.sin(st.time * .16) * .5, m = this.model, d = m.spec.box[3] * 2.1 + 3; focus = m.p; st.cam.position.set(m.p.x + Math.sin(a) * d, m.p.y + 1.25, m.p.z + Math.cos(a) * d); if (st.cam.fov !== 44) { st.cam.fov = 44; st.cam.updateProjectionMatrix(); } st.cam.lookAt(m.p.x, m.p.y + .25, m.p.z); }
    if (!this.stopped || this.manual) st.draw(this.stopped ? 0 : dt, focus);
  }
  step(secs, fps = 60) { this.manual = true; for (let i = 0; i < secs * fps; i++) { this.skew = (this.skew || 0) + 1000 / fps; if (this.run && i < secs * fps - 1) { this.run.frame(1 / fps, this.input()); this.stage.time += 1 / fps; } else this.tick(1 / fps); } }
}
window.game = new App(); window.THREE_ = THREE;
