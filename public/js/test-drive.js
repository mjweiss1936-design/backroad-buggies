// Test drive: no race and no clock. Sliders for how the car feels and how much gets drawn.
import { TUNE, resetTune, harm } from './car.js';
import { VALLEYS } from './world.js';
import { el, put, button } from './ui.js';
const FEEL = [['spring', 'Spring stiffness', .5, 2], ['damp', 'Bounce control', .4, 2.5], ['grip', 'Grip', .5, 1.6], ['steer', 'Steering', .6, 1.6], ['power', 'Power', .5, 1.8], ['gravity', 'Gravity', .4, 1.5], ['camera', 'Camera distance', .6, 1.8]];
export class TestDrive {
  constructor(app) {
    this.app = app; this.frames = []; try { Object.assign(TUNE, Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem('bb-tune')) || {}).filter(([k, v]) => k in TUNE && Number.isFinite(v)))); } catch {}
    this.fps = el('fps'); this.box = el('panel tune scroll'); this.box.hidden = true; this.open = button('btn tuneopen', 'Settings', () => { this.box.hidden = !this.box.hidden; this.open.textContent = this.box.hidden ? 'Settings' : 'Close'; }); app.hud.append(this.fps, this.box, this.open); this.draw();
  }
  save() { try { localStorage.setItem('bb-tune', JSON.stringify(TUNE)); } catch {} }
  slider(name, v, lo, hi, step, f, show = x => Math.round(x * 100) + '%') { const l = el('slide', '', 'label'), i = document.createElement('input'), o = el('val', show(v)); Object.assign(i, { type: 'range', min: lo, max: hi, step, value: v }); i.oninput = () => { o.textContent = show(+i.value); f(+i.value); }; return put(l, el('', name, 'span'), o, i); }
  draw() {
    const a = this.app, s = a.stage, b = this.box, row = (...l) => put(el('chips'), ...l), R = a.run, c = R.car, hit = v => { const l = c.spec.box[3], h = { p: [.25, .15, l], d: [0, .05, -1], v, h: harm(v, c.spec.tough) }; if (c.shell.wreck) return; h.off = c.shell.take(h); h.wreck = c.shell.wreck; c.hits.push(h); };
    b.replaceChildren(el('h', 'Feel'), ...FEEL.map(([k, n, lo, hi]) => this.slider(n, TUNE[k], lo, hi, .05, v => { TUNE[k] = v; this.save(); })), row(button('tiny', 'Back to normal', () => { resetTune(); this.save(); this.draw(); }), button('tiny', 'Copy my settings', e => { const t = 'Backroad Buggies: ' + a.me.car + ' ' + JSON.stringify(TUNE), B = e.target; (navigator.clipboard?.writeText(t) || Promise.reject()).then(() => B.textContent = 'Copied', () => { B.textContent = t; }); })),
      el('h', 'Go to'), row(...VALLEYS.map((n, i) => button('tiny', n, () => R.jump(i)))), el('h', 'Damage'), row(button('tiny', 'Small dent', () => hit(7)), button('tiny', 'Hard hit', () => hit(13)), button('tiny', 'Total wreck', () => hit(30)), button('tiny', 'New car', () => { if (!c.shell.wreck) R.newCar(); })),
      el('h', 'Graphics'), row(...['Best', 'Good', 'Light', 'Lightest'].map((n, i) => button('tiny' + (s.level === i ? ' on' : ''), n, () => { s.auto = false; s.grade(i); this.draw(); }))), this.slider('Sharpness', s.sharp || s.r.getPixelRatio(), .5, 3, .05, v => { s.auto = false; s.sharp = v; s.size(s.W, s.H); }, x => x.toFixed(2)), this.slider('Grass', s.wood.grassMesh.geometry.instanceCount, 0, 9000, 250, v => { s.auto = false; s.wood.grassMesh.geometry.instanceCount = v; }, x => String(Math.round(x))), this.slider('Tree detail distance', s.wood.near, 30, 130, 5, v => { s.auto = false; s.wood.near = v; s.wood.at.x = 1e9; }, x => x + ' m'), this.slider('Brightness', s.r.toneMappingExposure, .5, 1.6, .05, v => { s.r.toneMappingExposure = v; }), row(button('tiny' + (s.sun.castShadow ? ' on' : ''), 'Shadows', () => { s.sun.castShadow = !s.sun.castShadow; this.draw(); })));
  }
  frame(ms) { this.frames.push(ms); if (this.frames.length < 30) return; const f = this.frames.sort((a, b) => a - b), mid = f[15], worst = f[28], s = this.app.stage; this.frames = []; this.fps.textContent = `${Math.round(1000 / mid)} fps, slowest ${Math.round(1000 / worst)} · ${Math.round(s.r.info.render.triangles / 1000)}k triangles, ${s.r.info.render.calls} calls · level ${['best', 'good', 'light', 'lightest'][s.level]}`; }
  free() { resetTune(); const s = this.app.stage; s.sharp = 0; s.r.toneMappingExposure = 1; s.sun.castShadow = true; s.set(this.app.graphics); this.fps.remove(); this.box.remove(); this.open.remove(); }
}
