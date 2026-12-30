// Pieces of screen shared by the phone and the TV.
import { HELP, PAINTS } from './specs.js';
import { clock } from './util.js';
import { RANGES } from './world.js';
import { MAPS } from './maps.js';
export const el = (cls, text = '', tag = 'div') => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== '') e.textContent = text; return e; };
export const put = (p, ...l) => { p.append(...l); return p; };
export const button = (cls, text, f) => { const b = el(cls, text, 'button'); b.type = 'button'; b.onclick = f; return b; };

// the map: a drawing of the road that never changes, with dots on top
export class MiniMap {
  constructor(world, size) { this.w = world; this.c = el('map', '', 'canvas'); this.back = document.createElement('canvas'); this.size(size); }
  size(px) { const n = this.n = Math.round(px * Math.min(2, devicePixelRatio || 1)); this.c.width = this.c.height = this.back.width = this.back.height = n; this.c.style.width = this.c.style.height = px + 'px'; const x = this.back.getContext('2d'), k = this.k = n / 1400, P = this.w.P, L = this.w.L, at = (r, a) => [n / 2 + Math.cos(a) * r * k, n / 2 + Math.sin(a) * r * k]; x.clearRect(0, 0, n, n); x.fillStyle = 'rgba(28,24,18,.5)'; x.beginPath(); x.arc(n / 2, n / 2, n / 2 - 1, 0, 7); x.fill(); x.strokeStyle = 'rgba(205,190,165,.38)'; x.lineWidth = n * .035; x.lineCap = 'round'; for (const g of RANGES) { const a = g * Math.PI / 180; x.beginPath(); x.moveTo(...at(170, a)); x.lineTo(...at(670, a)); x.stroke(); } x.beginPath(); x.arc(n / 2, n / 2, 150 * k, 0, 7); x.fillStyle = 'rgba(205,190,165,.38)'; x.fill(); x.lineJoin = 'round'; for (const [w, c] of [[.042, 'rgba(20,14,8,.8)'], [.02, '#d9a45c']]) for (const f of this.w.forks) { x.strokeStyle = c; x.lineWidth = n * w; x.beginPath(); for (let i = 0; i < f.n; i += 10) x.lineTo(n / 2 + P[f.base + i][0] * k, n / 2 + P[f.base + i][1] * k); x.lineTo(n / 2 + P[f.b][0] * k, n / 2 + P[f.b][1] * k); x.stroke(); } for (const [w, c] of [[.05, 'rgba(20,14,8,.8)'], [.028, '#f3dcae']]) { x.strokeStyle = c; x.lineWidth = n * w; x.beginPath(); for (let i = 0; i < L; i += 12) x.lineTo(n / 2 + P[i][0] * k, n / 2 + P[i][1] * k); x.closePath(); x.stroke(); } for (const j of this.w.jumps) { if (j.bridge) continue; x.beginPath(); x.arc(n / 2 + j.x * k, n / 2 + j.z * k, n * (j.canyon ? .03 : .02), 0, 7); x.fillStyle = '#e07b1e'; x.fill(); } const s = P[0]; x.fillStyle = '#e2432a'; x.fillRect(n / 2 + s[0] * k - n * .04, n / 2 + s[1] * k - n * .01, n * .08, n * .022); }
  draw(cars) { const x = this.c.getContext('2d'), n = this.n, k = this.k; x.clearRect(0, 0, n, n); x.drawImage(this.back, 0, 0); for (const c of [...cars].reverse()) { if (!c.p || c.p.y < -40) continue; x.beginPath(); x.arc(n / 2 + c.p.x * k, n / 2 + c.p.z * k, n * (c.me ? .055 : .042), 0, 7); x.fillStyle = PAINTS[c.info.paint]; x.fill(); x.lineWidth = n * .014; x.strokeStyle = c.me ? '#fff' : 'rgba(0,0,0,.75)'; x.stroke(); } }
}
// what stands behind somebody's name
export const tag = i => i.bot ? ' 🤖' : HELP[i.help]?.icon ? ' ' + HELP[i.help].icon : '';
// one button for each map
export const mapRow = (now, pick) => put(el('maps'), ...MAPS.map(m => { const b = button('mapchip' + (m.id === now ? ' on' : ''), m.icon, () => pick(m.id)); b.style.background = m.chip; b.setAttribute('aria-label', m.name); return b; }));
// who is where
export function standings(box, order, max = 8) { const rows = order.slice(0, max).map((o, i) => { const r = el('row' + (o.me ? ' me' : '') + (o.away ? ' away' : '')), dot = el('dot'); dot.style.background = PAINTS[o.info.paint]; put(r, el('n', String(i + 1)), dot, el('who', o.info.name + tag(o.info))); if (o.ms != null) r.append(el('ms', clock(o.ms))); return r; }); box.replaceChildren(...rows); }
export function results(order, race) { const t = el('results'), first = order[0]?.ms; put(t, el('h', 'Results')); order.forEach((o, i) => { const r = el('row' + (o.me ? ' me' : '')), dot = el('dot'); dot.style.background = PAINTS[o.info.paint]; put(r, el('n', ['🥇', '🥈', '🥉'][i] && o.ms != null ? ['🥇', '🥈', '🥉'][i] : String(i + 1)), dot, el('who', o.info.name + tag(o.info)), el('ms', o.ms == null ? (o.away ? 'left' : 'still driving') : i && first ? '+' + ((o.ms - first) / 1000).toFixed(2) : clock(o.ms)), el('best', o.leap > 1 ? `longest jump ${Math.round(o.leap)} m` : '')); t.append(r); }); void race; return t; }
