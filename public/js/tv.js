// The TV page. Nothing depends on it: it only watches, like a sports broadcast.
import { Stage, Director } from './stage.js';
import { Sound } from './sound.js';
import { Link, letters, savedId } from './net.js';
import { Run } from './run.js';
import { CARS, PAINTS } from './specs.js';
import { drawQR } from './qr.js';
import { clamp, clock } from './util.js';
import { MAP, MAPS } from './maps.js';
import { el, put, button, MiniMap, standings, results, mapRow, tag } from './ui.js';

const $ = id => document.getElementById(id);
class TV {
  constructor() { this.root = $('app'); this.ui = $('ui'); this.stage = new Stage($('gl')); this.sound = new Sound(); this.who = []; this.race = null; this.run = null; this.manual = false; addEventListener('resize', () => this.fit()); this.boot(); }
  async boot() {
    await this.stage.build(t => $('cover').querySelector('p').textContent = t); this.dir = new Director(this.stage); this.map = new MiniMap(this.stage.world, 200); this.fit(); const c = (new URLSearchParams(location.search).get('r') || '').toUpperCase(); this.join(/^[A-Z]{4}$/.test(c) ? c : letters()); $('cover').hidden = true; this.ready = true;
    let last = performance.now(); const frame = t => { requestAnimationFrame(frame); const ms = t - last; last = t; if (this.manual) return; this.stage.watch(ms); this.tick(clamp(ms / 1000, 0, .1)); }; requestAnimationFrame(frame);
  }
  fit() { this.W = innerWidth; this.H = innerHeight; const s = this.root.style; s.width = this.W + 'px'; s.height = this.H + 'px'; s.setProperty('--u', Math.min(this.H / 100, this.W / 178) + 'px'); if (this.stage.r) this.stage.size(this.W, this.H); this.map?.size(this.H * .24); }
  join(code) { this.link?.stop(); this.link = new Link('tv', code, savedId('bb-tv'), { status: () => {}, message: m => this.hear(m), car: b => this.run?.hearCar(b) }); history.replaceState(null, '', `?r=${code}&m=${MAP.id}`); this.who = []; this.race = null; this.lobby(); }
  hear([k, a, b]) {
    if (k === 'map') { if (a && a !== MAP.id && MAPS.some(m => m.id === a)) location.replace(`${location.pathname}?r=${this.link.room}&m=${a}`); return; }
    if (k === 'who') { this.who = a.filter(w => w[1] && CARS[w[1].car] && PAINTS[w[1].paint]); if (this.run) this.run.roster(this.who); else this.lobby(); }
    else if (k === 'race') { this.race = a; if (!a) { this.run?.free(); this.run = null; this.lobby(); } else if (this.run?.race.n === a.n) this.run.race = a; else { this.run?.free(); this.run = new Run({ race: a, slot: -1, me: null, who: this.who, send: () => {}, now: () => this.link.now(), stage: this.stage, sound: this.sound, say: (t, c, s = 1) => this.say(t, c, s) }); this.live(); } }
    else if (k === 'x') this.run?.hearX(a, b);
  }
  lobby() {
    const url = `${location.origin}/?r=${this.link.room}&m=${MAP.id}`, qr = el('qr', '', 'canvas'), list = el('list'); try { drawQR(qr, url); } catch {} for (const [, i] of this.who) { const d = el('dot'); d.style.background = PAINTS[i.paint]; put(list, put(el('row'), d, el('who', i.name + tag(i)), el('ms', CARS[i.car].name))); } if (!this.who.length) list.append(el('note', 'Scan the code with your phone to drive.'));
    const inp = el('code', '', 'input'); inp.placeholder = 'CODE'; inp.maxLength = 4; inp.setAttribute('aria-label', 'Watch another race code'); inp.oninput = () => { const v = inp.value.toUpperCase().replace(/[^A-Z]/g, ''); inp.value = v; if (v.length === 4) this.join(v); };
    const go = button('btn go', 'Start the race', () => this.link.send(['go'])); go.disabled = !this.who.length; const p = put(el('panel lobby'), el('title', 'Backroad Buggies'), put(el('invite'), qr, put(el(''), el('small', 'Race code'), el('roomcode', this.link.room), el('small', location.host))), mapRow(MAP.id, id => this.link.send(['map', id])), list, go, put(el('line'), el('', 'Watch another race:', 'span'), inp)); if (this.ui.querySelector('input') !== document.activeElement || !this.ui.querySelector('input')) this.ui.replaceChildren(p);
  }
  live() { this.st = { lap: el('lap'), time: el('time'), list: el('stand'), now: el('nowon') }; this.msg = el('msg'); this.ui.replaceChildren(put(el('tvl'), put(el('tvh'), this.st.lap, this.st.time), this.st.list), this.map.c, this.st.now, this.msg); this.map.c.classList.add('corner'); this.hudT = 0; }
  say(t, c, s) { if (!this.msg) return; this.msg.className = 'msg ' + c; this.msg.textContent = t; clearTimeout(this.mt); this.mt = setTimeout(() => { if (this.msg) this.msg.textContent = ''; }, s * 1000); }
  tick(dt) {
    const R = this.run; let who = null; if (R) { R.frame(dt); this.dir.t -= 0; who = this.dir.update(dt, R.actors().filter(a => !(a.s?.flags & 16))); this.hudT -= dt; if (this.hudT <= 0) { this.hudT = .15; const o = R.order(), lead = o[0], all = o.length && o.every(x => x.ms != null || x.away); this.map.draw(o); standings(this.st.list, o); this.st.lap.textContent = Run.place(this.stage.world, lead?.dist || 0); this.st.time.textContent = clock(Math.max(0, R.t)); const w = who && o.find(x => x.slot === who.slot); this.st.now.textContent = w ? w.info.name : ''; if (all && !this.shown) { this.shown = true; setTimeout(() => { if (this.run === R) this.ui.append(put(el('over'), put(el('box wide'), results(R.order(), R.race), button('btn go', 'Next race', () => this.link.send(['lobby']))))); }, 2500); } if (!all) this.shown = false; } } else this.dir.update(dt, []); this.stage.draw(dt, who?.p);
  }
}
window.tv = new TV();
