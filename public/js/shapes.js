// Builds the cars out of thin panels, tubes and boxes, all in code.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, lerp, smooth, TAU } from './util.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// what a surface is made of: [colour, roughness, metal, takes the car's paint, glows]
export const M = {
  paint: ['#ffffff', .34, .3, 1, 0], black: ['#17181a', .62, .1, 0, 0], rubber: ['#1c1b1a', .92, 0, 0, 0], steel: ['#8b8e92', .36, .9, 0, 0], dark: ['#34363a', .5, .7, 0, 0], glass: ['#39444c', .05, .85, 0, 0],
  lamp: ['#fff3d0', .2, .1, 0, .75], red: ['#c01810', .3, .1, 0, .5], amber: ['#f08a18', .3, .1, 0, .35], seat: ['#26282c', .85, 0, 0, 0], white: ['#ece8de', .45, .05, 0, 0], tan: ['#a5845c', .85, 0, 0, 0], spring: ['#e8b321', .4, .3, 0, 0], skin: ['#c88f68', .7, 0, 0, 0],
};
export function dress(g, m) {
  g = g.index ? g : (g.setIndex([...Array(g.attributes.position.count).keys()]), g); const [c, r, k, p, e] = M[m], n = g.attributes.position.count, C = new THREE.Color(c), a = new Float32Array(n * 3), b = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { a.set([C.r, C.g, C.b], i * 3); b.set([r, k, p, e], i * 4); } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.setAttribute('mat', new THREE.BufferAttribute(b, 4)); g.deleteAttribute('uv'); if (g.attributes.uv1) g.deleteAttribute('uv1'); return g;
}
export function skin(f, nu, nv, m = 'paint') { const p = [], i = []; for (let v = 0; v <= nv; v++) for (let u = 0; u <= nu; u++) p.push(...f(u / nu, v / nv)); for (let v = 0; v < nv; v++) for (let u = 0; u < nu; u++) { const a = v * (nu + 1) + u; i.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(i); g.computeVertexNormals(); return dress(g, m); }
export function box(w, h, d, x, y, z, m, rx = 0, ry = 0, rz = 0) { // a box with softened edges
  const s = new THREE.Shape(), e = Math.min(w, h, d) * .18, a = w / 2 - e, b = h / 2 - e; s.moveTo(-a, -b); s.lineTo(a, -b); s.lineTo(a, b); s.lineTo(-a, b); const g = new THREE.ExtrudeGeometry(s, { depth: d - e * 2, bevelSize: e, bevelThickness: e, bevelSegments: 1, curveSegments: 1 }); g.translate(0, 0, -d / 2 + e); g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)).setPosition(x, y, z)); return dress(g, m);
}
export function tube(pts, r, m = 'black', seg = 6, bend = true) { const p = pts.map(a => V(...a)), c = p.length > 2 && bend ? new THREE.CatmullRomCurve3(p, false, 'catmullrom', .12) : null; if (c) return dress(new THREE.TubeGeometry(c, p.length * 4, r, seg), m); const g = []; for (let i = 0; i < p.length - 1; i++) { const d = p[i + 1].clone().sub(p[i]), q = new THREE.CylinderGeometry(r, r, d.length(), seg); q.applyMatrix4(new THREE.Matrix4().compose(p[i].clone().add(p[i + 1]).multiplyScalar(.5), new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.normalize()), V(1, 1, 1))); g.push(q); } return dress(g.length > 1 ? mergeGeometries(g) : g[0], m); }
export function ball(r, x, y, z, m, sx = 1, sy = 1, sz = 1) { return dress(new THREE.SphereGeometry(r, 14, 10).scale(sx, sy, sz).translate(x, y, z), m); }
export function lamp(r, x, y, z, m = 'lamp', back = false) { const g = [dress(new THREE.CylinderGeometry(r, r * .7, r * .9, 14).rotateX(back ? -Math.PI / 2 : Math.PI / 2).translate(x, y, z - (back ? -1 : 1) * r * .3), 'dark'), dress(new THREE.SphereGeometry(r * .88, 12, 6, 0, TAU, 0, 1.1).scale(1, .5, 1).rotateX(back ? -Math.PI / 2 : Math.PI / 2).translate(x, y, z + (back ? .04 : -.04) * r), m)]; return mergeGeometries(g); }
const both = f => [f(1), f(-1)];
function driver(x, y, z) { return [ball(.15, x, y + .56, z + .02, 'paint', 1, 1.08, 1.12), ball(.125, x, y + .55, z + .07, 'glass', 1, .55, 1), ball(.21, x, y + .24, z, 'white', 1, 1.15, .72), ...both(s => tube([[x + s * .19, y + .32, z], [x + s * .24, y + .15, z + .2], [x + s * .1, y + .2, z + .42]], .05, 'white')), dress(new THREE.TorusGeometry(.16, .018, 6, 16).rotateX(-.5).translate(x, y + .2, z + .46), 'black'), box(.42, .62, .1, x, y + .22, z - .22, 'seat', -.12), box(.42, .12, .44, x, y - .06, z, 'seat')]; }
// numbers for the doors
const wheelwell = (z, wz, R, lift) => { const d = Math.abs(z - wz); return d < R ? lift * Math.sqrt(1 - (d / R) ** 2) : 0; };

/* ---- a lofted body: widths and heights along the car ---- */
function loft(o) {
  const at = (l, z) => { for (let i = 0; i < l.length - 1; i++) if (z <= l[i + 1][0]) { const t = smooth(l[i][0], l[i + 1][0], z); return lerp(l[i][1], l[i + 1][1], t); } return l[l.length - 1][1]; };
  const W = z => at(o.wide, z), Y = z => at(o.top, z), B = z => { let b = o.sill; for (const [wz, R, h] of o.arch) b = Math.max(b, o.sill + wheelwell(z, wz, R, h)); return Math.min(b, Y(z) - .06); };
  const flare = z => { let f = 0; for (const [wz, R] of o.arch) f = Math.max(f, 1 - smooth(R * .6, R * 1.35, Math.abs(z - wz))); return f; };
  return {
    W, Y, B,
    side: (s, a, b, n = 10) => skin((u, v) => { const z = lerp(a, b, u), w = W(z) + flare(z) * (o.flare || .08) * (1 - v * .7), k = v > .82 ? (v - .82) / .18 : 0; return [s * (w - .05 * (1 - v) ** 2 - k * k * .07 + (Math.abs(v - .62) < .06 ? .018 : 0)), lerp(B(z), Y(z), v), z]; }, n, 7),
    lid: (a, b, crown, n = 8, m = 'paint', inset = .07) => skin((u, v) => { const z = lerp(a, b, v), t = u * 2 - 1, w = W(z) - inset; return [t * w, Y(z) + crown * (1 - t * t) + (Math.abs(Math.abs(t) - .55) < .1 ? .02 : 0), z]; }, 10, n, m),
    end: (z, y0, y1, m, k = 0) => skin((u, v) => { const t = u * 2 - 1, w = W(z) - .05; return [t * w, lerp(y0, y1, v), z + k * (1 - t * t)]; }, 8, 4, m),
    lip: (s, i) => { const [wz, R, h] = o.arch[i]; return skin((u, v) => { const a = lerp(-.06, Math.PI + .06, u), q = lerp(.98, 1.12, v), z = wz + Math.cos(a) * R * q, w = W(wz) + (o.flare || .08); return [s * (w + .02 + Math.sin(v * Math.PI) * .05), o.sill + Math.sin(a) * h * q, z]; }, 14, 3, 'black'); },
  };
}
// windows, pillars and roof: base rectangle to roof rectangle
function cab(c) {
  const { y0, y1, z0, z1, r0, r1, w0, w1 } = c, glass = [], f = (A, B, C, D, m, n = 5, bow = 0) => skin((u, v) => { const p = [0, 1, 2].map(i => lerp(lerp(A[i], B[i], u), lerp(D[i], C[i], u), v)); p[2] += bow * Math.sin(u * Math.PI) * Math.sin(v * Math.PI * .5 + .5); return p; }, n, 3, m);
  glass.push(f([w0, y0, z1], [-w0, y0, z1], [-w1, y1, r1], [w1, y1, r1], 'glass', 8, .05), f([-w0, y0, z0], [w0, y0, z0], [w1, y1, r0], [-w1, y1, r0], 'glass', 8, -.03));
  const side = s => f([s * w0, y0, z0], [s * w0, y0, z1], [s * w1, y1, r1], [s * w1, y1, r0], 'glass'), pil = s => [tube([[s * w0, y0, z1], [s * w1, y1, r1]], .045, 'paint'), tube([[s * w0, y0, z0], [s * w1, y1, r0]], .06, 'paint'), tube([[s * w0, y0, lerp(z0, z1, .42)], [s * w1, y1, lerp(r0, r1, .42)]], .045, 'paint')];
  return { glass, doorGlass: side, frame: [...pil(1), ...pil(-1)], roof: skin((u, v) => { const t = u * 2 - 1, z = lerp(r0 - .06, r1 + .06, v), e = v * 2 - 1; return [t * (w1 + .05), y1 + .07 * (1 - t ** 4) * (1 - e ** 6 * .6) - .01, z]; }, 8, 8) };
}

/* ---- the four cars. Each returns its parts by name (see PANELS), plus "frame" for what never comes off. ---- */
const BUILD = {
  hopper() {
    const cage = 'black', hoop = z => tube([[-.62, .1, z], [-.6, .62, z], [-.46, .98, z - .04], [.46, .98, z - .04], [.6, .62, z], [.62, .1, z]], .032, cage);
    const nose = (u, v) => { const t = u * 2 - 1, z = lerp(.55, 1.72, v), w = lerp(.6, .26, v ** 1.3); return [t * w, lerp(.46, .12, v ** 1.6) + .1 * (1 - t * t) - .1 * t * t, z]; };
    return {
      frame: [box(1.1, .1, 2.5, 0, -.17, .1, 'dark'), box(.7, .3, .5, 0, .06, -1.15, 'steel'), box(.5, .34, .34, 0, .3, -1.2, 'dark'), ...both(s => tube([[s * .16, .34, -1.3], [s * .3, .42, -1.5], [s * .3, .5, -1.86]], .05, 'steel')), ...both(s => dress(new THREE.CylinderGeometry(.1, .1, .3, 12).rotateX(Math.PI / 2).translate(s * .2, .55, -1.12), 'spring')), box(.42, .55, .1, -.26, .28, -.24, 'seat', -.12), box(.42, .1, .44, -.26, .02, 0, 'seat'), ...both(s => tube([[s * .62, .1, .5], [s * .64, .12, -.6], [s * .5, .3, -1.6]], .032, cage)), ...both(s => tube([[s * .62, .1, .52], [s * .34, .06, 1.35], [s * .2, .06, 1.7]], .032, cage))],
      driver: driver(.24, .08, -.02),
      roof: [hoop(-.36), tube([[-.6, .52, .52], [-.46, .96, .22], [.46, .96, .22], [.6, .52, .52]], .032, cage), ...both(s => tube([[s * .46, .97, .22], [s * .46, .97, -.4], [s * .5, .3, -1.5]], .032, cage)), ...both(s => tube([[s * .6, .5, .52], [s * .62, .5, -.36]], .028, cage)), skin((u, v) => { const t = u * 2 - 1; return [t * .44, 1 + .03 * (1 - t * t), lerp(-.38, .22, v)]; }, 6, 5), ...[-.3, -.1, .1, .3].map(x => lamp(.075, x, 1.09, .25))],
      hood: [skin(nose, 10, 9), lamp(.085, .3, .33, 1.32), lamp(.085, -.3, .33, 1.32)],
      doorL: [skin((u, v) => { const z = lerp(-.5, .6, u); return [.6 + .05 * Math.sin(v * 3), lerp(-.14, .4 - .1 * u, v), z]; }, 8, 5)], doorR: [skin((u, v) => { const z = lerp(-.5, .6, u); return [-.6 - .05 * Math.sin(v * 3), lerp(-.14, .4 - .1 * u, v), z]; }, 8, 5)],
      fenderFL: [fender(.86, .1, 1.28, .46, .26)], fenderFR: [fender(-.86, .1, 1.28, .46, .26)], fenderRL: [fender(.86, .16, -1.2, .52, .36)], fenderRR: [fender(-.86, .16, -1.2, .52, .36)],
      tail: [skin((u, v) => { const t = u * 2 - 1, z = lerp(-1.62, -.5, v); return [t * lerp(.34, .56, v), .62 + .1 * (1 - t * t) - .16 * (1 - v), z]; }, 8, 6), lamp(.05, .3, .36, -1.68, 'red', true), lamp(.05, -.3, .36, -1.68, 'red', true)],
      bumperF: [tube([[-.36, -.04, 1.62], [-.3, .02, 1.84], [.3, .02, 1.84], [.36, -.04, 1.62]], .035, 'steel'), tube([[-.28, .02, 1.84], [-.2, .24, 1.78], [.2, .24, 1.78], [.28, .02, 1.84]], .028, 'steel')], bumperR: [tube([[-.5, .3, -1.6], [-.42, .1, -1.8], [.42, .1, -1.8], [.5, .3, -1.6]], .035, 'steel')],
    };
  },
  goat() {
    const b = loft({ wide: [[-1.8, .74], [-.6, .78], [.5, .78], [1.7, .68]], top: [[-1.8, .62], [-.4, .62], [.45, .66], [1.7, .56]], sill: -.12, arch: [[1.32, .62, .5], [-1.3, .62, .5]], flare: .02 }), c = cab({ y0: .64, y1: 1.24, z0: -.95, z1: .56, r0: -.9, r1: .3, w0: .74, w1: .64 });
    const bars = both(s => [tube([[s * .72, .62, .55], [s * .64, 1.24, .28], [s * .64, 1.25, -.9], [s * .72, .62, -1.6]], .04, 'black'), tube([[s * .66, 1.22, -.3], [s * .74, .6, -.3]], .035, 'black')]).flat();
    return {
      frame: [box(1.2, .12, 3.3, 0, -.2, 0, 'dark'), b.end(1.68, .02, .56, 'black', .02), ...[-.3, -.18, -.06, .06, .18, .3].map(x => box(.055, .34, .05, x, .32, 1.72, 'paint')), box(.42, .6, .1, -.33, .56, -.28, 'seat', -.12), box(1.3, .5, .1, 0, .38, .52, 'black'), b.end(-1.78, -.1, .6, 'paint'), box(.9, .3, .7, 0, .12, 1.05, 'dark')],
      driver: driver(.33, .36, -.05),
      roof: [...bars, tube([[-.64, 1.24, .28], [.64, 1.24, .28]], .04, 'black'), tube([[-.64, 1.25, -.9], [.64, 1.25, -.9]], .04, 'black'), tube([[-.64, 1.24, -.3], [.64, 1.24, -.3]], .035, 'black'), skin((u, v) => { const t = u * 2 - 1; return [t * .6, 1.29 + .03 * (1 - t * t), lerp(-.88, .27, v)]; }, 6, 6, 'tan'), ...[-.42, -.14, .14, .42].map(x => lamp(.095, x, 1.39, .3)), c.glass[0]],
      hood: [b.lid(.5, 1.7, .05), ...both(s => box(.1, .04, .35, s * .3, .68, 1, 'black'))], tail: [dress(new THREE.TorusGeometry(.33, .15, 8, 20).translate(0, .55, -2.02), 'rubber'), dress(new THREE.CylinderGeometry(.24, .24, .16, 14).rotateX(Math.PI / 2).translate(0, .55, -2.02), 'steel'), lamp(.07, .6, .42, -1.8, 'red', true), lamp(.07, -.6, .42, -1.8, 'red', true)],
      doorL: [b.side(1, -.62, .55)], doorR: [b.side(-1, -.62, .55)],
      fenderFL: [b.side(1, .55, 1.7), flat(1, 1.32), lamp(.12, .5, .36, 1.74)], fenderFR: [b.side(-1, .55, 1.7), flat(-1, 1.32), lamp(.12, -.5, .36, 1.74)], fenderRL: [b.side(1, -1.8, -.62), flat(1, -1.3)], fenderRR: [b.side(-1, -1.8, -.62), flat(-1, -1.3)],
      bumperF: [box(1.5, .2, .22, 0, -.02, 1.9, 'dark'), dress(new THREE.CylinderGeometry(.09, .09, .42, 10).rotateZ(Math.PI / 2).translate(0, .14, 1.9), 'steel'), tube([[-.5, .06, 1.96], [-.4, .42, 1.92], [.4, .42, 1.92], [.5, .06, 1.96]], .035, 'black'), ...both(s => box(.08, .1, .16, s * .6, .02, 2.02, 'red'))], bumperR: [box(1.45, .18, .18, 0, -.05, -1.9, 'dark')],
    };
  },
  dustdevil() {
    const b = loft({ wide: [[-2.35, .84], [-1.5, .92], [-.3, .84], [.6, .84], [1.6, .92], [2.3, .74]], top: [[-2.35, .66], [-.8, .64], [.5, .62], [1.7, .52], [2.3, .34]], sill: -.2, arch: [[1.62, .62, .52], [-1.55, .62, .54]], flare: .16 }), c = cab({ y0: .62, y1: 1.1, z0: -.62, z1: .92, r0: -.5, r1: .26, w0: .76, w1: .6 });
    return {
      frame: [box(1.2, .12, 4.2, 0, -.24, 0, 'dark'), ...c.frame, ...c.glass, b.end(2.3, .02, .34, 'black', .08), b.end(-2.32, .1, .6, 'black'), box(1.5, .06, 1.5, 0, .3, -1.5, 'black'), ...both(s => tube([[s * .6, 1.1, -.5], [s * .56, .9, -1.2], [s * .62, .35, -2.1]], .04, 'black')), tube([[-.58, .98, -1], [.58, .98, -1]], .035, 'black'), dress(new THREE.TorusGeometry(.32, .14, 8, 20).rotateX(1.1).translate(0, .62, -1.55), 'rubber'), dress(new THREE.CylinderGeometry(.22, .22, .15, 14).rotateX(Math.PI / 2 + 1.1).translate(0, .62, -1.55), 'steel'), ...both(s => dress(new THREE.CylinderGeometry(.055, .055, .5, 10).rotateX(.35).translate(s * .7, .62, -1.25), 'spring'))],
      roof: [c.roof, ...[-.45, -.27, -.09, .09, .27, .45].map(x => lamp(.08, x, 1.24, .2)), tube([[-.56, 1.16, .16], [.56, 1.16, .16]], .025, 'black'), box(.34, .12, .4, 0, 1.2, -.25, 'black')],
      hood: [b.lid(.9, 2.3, .09, 10), ...both(s => box(.2, .03, .4, s * .32, .64, 1.45, 'black', -.12)), box(.36, .012, 1.3, 0, .66, 1.6, 'white', .13)],
      doorL: [b.side(1, -.7, .95), c.doorGlass(1), panelNo(1, .9)], doorR: [b.side(-1, -.7, .95), c.doorGlass(-1), panelNo(-1, .9)],
      fenderFL: [b.side(1, .95, 2.3, 12), b.lip(1, 0), lamp(.09, .56, .2, 2.32), lamp(.07, .36, .2, 2.38)], fenderFR: [b.side(-1, .95, 2.3, 12), b.lip(-1, 0), lamp(.09, -.56, .2, 2.32), lamp(.07, -.36, .2, 2.38)],
      fenderRL: [b.side(1, -2.33, -.7, 12), b.lip(1, 1)], fenderRR: [b.side(-1, -2.33, -.7, 12), b.lip(-1, 1)], tail: [skin((u, v) => { const t = u * 2 - 1; return [t * .84, .86 + .05 * v, lerp(-2.45, -2.05, v)]; }, 8, 3), ...both(s => box(.04, .3, .4, s * .82, .76, -2.25, 'paint')), ...both(s => lamp(.07, s * .66, .46, -2.38, 'red', true))],
      bumperF: [tube([[-.74, -.05, 2.2], [-.6, -.08, 2.52], [.6, -.08, 2.52], [.74, -.05, 2.2]], .045, 'black'), tube([[-.45, -.08, 2.52], [-.4, .2, 2.44], [.4, .2, 2.44], [.45, -.08, 2.52]], .035, 'black'), box(.9, .03, .5, 0, -.2, 2.3, 'steel', -.35)], bumperR: [tube([[-.74, 0, -2.3], [-.6, -.04, -2.52], [.6, -.04, -2.52], [.74, 0, -2.3]], .045, 'black')],
    };
  },
  bigoaf() {
    const b = loft({ wide: [[-2.25, .88], [-.6, .92], [.9, .92], [2.2, .84]], top: [[-2.25, .66], [-.7, .68], [.7, .72], [1.5, .7], [2.2, .6]], sill: -.12, arch: [[1.5, .66, .42], [-1.5, .66, .42]], flare: .07 }), c = cab({ y0: .7, y1: 1.34, z0: -.72, z1: .95, r0: -.6, r1: .4, w0: .84, w1: .68 });
    return {
      frame: [box(1, .16, 3.8, 0, -.3, 0, 'dark'), ...both(s => tube([[s * .42, -.3, 1.9], [s * .42, -.36, 0], [s * .42, -.3, -1.9]], .07, 'red', 7)), ...c.frame, ...c.glass, b.end(2.2, .04, .6, 'dark', .05), ...[.14, .26, .38, .5].map(y => box(1.3, .045, .05, 0, y, 2.27, 'steel')), box(1.6, .06, 1.5, 0, .2, -1.45, 'black'), box(1.7, .5, .06, 0, .44, -.74, 'paint'), b.end(-2.22, -.08, .64, 'paint'), box(.5, .3, .5, 0, .82, 1.45, 'steel'), ...both(s => [0, 1, 2].map(i => tube([[s * .2, .8, 1.3 + i * .16], [s * .4, .92, 1.3 + i * .16], [s * .44, 1.1, 1.26 + i * .16]], .032, 'steel'))).flat()],
      roof: [c.roof, ...[-.4, -.2, 0, .2, .4].map(x => lamp(.055, x, 1.42, .4, 'amber'))], hood: [b.lid(.95, 2.2, .08, 9)],
      doorL: [b.side(1, -.72, .95), c.doorGlass(1), panelNo(1, .97)], doorR: [b.side(-1, -.72, .95), c.doorGlass(-1), panelNo(-1, .97)],
      fenderFL: [b.side(1, .95, 2.2, 12), b.lip(1, 0), box(.24, .2, .08, .62, .34, 2.24, 'lamp')], fenderFR: [b.side(-1, .95, 2.2, 12), b.lip(-1, 0), box(.24, .2, .08, -.62, .34, 2.24, 'lamp')], fenderRL: [b.side(1, -2.22, -.72, 12), b.lip(1, 1), box(.08, .26, .06, .8, .4, -2.25, 'red')], fenderRR: [b.side(-1, -2.22, -.72, 12), b.lip(-1, 1), box(.08, .26, .06, -.8, .4, -2.25, 'red')],
      tail: [...both(s => tube([[s * .74, .68, -.85], [s * .7, 1.3, -.95], [s * .74, .68, -1.7]], .05, 'steel')), tube([[-.7, 1.3, -.95], [.7, 1.3, -.95]], .05, 'steel'), ...[-.45, -.15, .15, .45].map(x => lamp(.1, x, 1.42, -.92))],
      bumperF: [box(1.8, .2, .2, 0, -.06, 2.36, 'steel'), ...both(s => lamp(.09, s * .4, .1, 2.44))], bumperR: [box(1.75, .2, .18, 0, -.06, -2.34, 'steel')],
    };
  },
};
const fender = (x, y, z, R, w) => skin((u, v) => { const a = lerp(.35, Math.PI - .35, u); return [x + (v - .5) * w, y - .3 + Math.sin(a) * R * (1 - .1 * (v * 2 - 1) ** 2), z + Math.cos(a) * R]; }, 9, 3);
const flat = (s, z) => skin((u, v) => { const a = lerp(-.2, Math.PI + .2, u), k = clamp(Math.sin(a) * 1.7, -.3, 1); return [s * lerp(.72, 1.1, v), -.06 + k * .5, z + Math.cos(a) * .7]; }, 12, 3, 'black');
const panelNo = (s, x) => skin((u, v) => { const a = u * TAU, r = v * .2; return [s * (x + .012 - Math.abs(Math.sin(a) * r) * .04), .28 + Math.sin(a) * r, .1 + Math.cos(a) * r]; }, 16, 1, 'white');

let kept = {};
export function parts(id) { if (kept[id]) return kept[id]; const o = {}, all = []; for (const [k, l] of Object.entries(BUILD[id]())) { o[k] = mergeGeometries(l.flat()); o[k].computeBoundingSphere(); all.push(o[k]); } const whole = mergeGeometries(all); whole.computeBoundingSphere(); return kept[id] = { parts: o, whole }; }
// a knobbly tyre on a beadlock rim: radius 1, width 1, axle along x
export function wheel() {
  const pts = [[.52, -.42], [.62, -.5], [.8, -.52], [.91, -.44], [.945, -.3], [.95, 0], [.945, .3], [.91, .44], [.8, .52], [.62, .5], [.52, .42]].map(([r, y]) => new THREE.Vector2(r, y)), g = [dress(new THREE.LatheGeometry(pts, 26).rotateZ(Math.PI / 2), 'rubber')];
  for (let i = 0; i < 22; i++) for (const s of [-1, 1]) { const a = (i + (s > 0 ? .5 : 0)) / 22 * TAU, m = new THREE.Matrix4().makeRotationX(a); g.push(dress(new THREE.BoxGeometry(.27, .09, .15).rotateY(s * .35).translate(s * .17, .965, 0).applyMatrix4(m), 'rubber'), dress(new THREE.BoxGeometry(.12, .16, .13).rotateZ(-s * .75).translate(s * .43, .9, 0).applyMatrix4(m), 'rubber')); }
  g.push(dress(new THREE.CylinderGeometry(.54, .54, .7, 22, 1, true).rotateZ(Math.PI / 2), 'dark')); for (const s of [-1, 1]) { g.push(dress(new THREE.TorusGeometry(.53, .045, 6, 24).rotateY(Math.PI / 2).translate(s * .42, 0, 0), 'steel'), dress(new THREE.CylinderGeometry(.16, .19, .12, 12).rotateZ(-s * Math.PI / 2).translate(s * .27, 0, 0), 'dark')); for (let i = 0; i < 6; i++) g.push(dress(new THREE.BoxGeometry(.07, .46, .15).translate(s * .25, .32, 0).applyMatrix4(new THREE.Matrix4().makeRotationX(i / 6 * TAU)), 'steel')); }
  return mergeGeometries(g.map(q => q));
}
export const rod = () => dress(new THREE.CylinderGeometry(1, 1, 1, 7).translate(0, .5, 0), 'dark');
export function coil() { const p = []; for (let i = 0; i <= 96; i++) { const t = i / 96, a = t * 6 * TAU; p.push(V(Math.cos(a), t, Math.sin(a))); } const c = new THREE.CatmullRomCurve3(p), g = [dress(new THREE.TubeGeometry(c, 96, .2, 5).scale(1, 1, 1), 'spring'), dress(new THREE.CylinderGeometry(.42, .42, 1, 8).translate(0, .5, 0), 'steel')]; return mergeGeometries(g); }
