// Houses, towers, cabins and street lamps. Every house is one box; the graphics card paints its windows, doors and bricks.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { MAP } from './maps.js';
import { rng, TAU } from './util.js';

// kinds: 0 hotels and clay houses, 1 shops, 2 warehouses, 3 towers, 4 cabins, 5 plain boxes on roofs
const paint = () => { const m = new THREE.MeshLambertMaterial(); m.onBeforeCompile = s => {
  s.vertexShader = 'attribute vec4 aH; varying vec4 vH; varying vec3 vL, vO; varying float vTop;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = aH; vO = normal; vTop = length(instanceMatrix[1].xyz) - .5; vL = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));');
  s.fragmentShader = 'varying vec4 vH; varying vec3 vL, vO; varying float vTop; float step2(float x, float a, float b) { return step(a, x) * step(x, b); } float hash(vec3 p) { p = fract(p * .3183 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }\n' + s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
  float kind = vH.x, seed = vH.y, u = abs(vO.x) > .5 ? vL.z : vL.x, wide = abs(vO.x) > .5 ? vH.w : vH.z, v = vL.y - .5, px = max(fwidth(u), fwidth(v)); vec3 wall = diffuseColor.rgb, glow = vec3(0.);
  if (vO.y > .5) wall = ${'vec3(' + new THREE.Color(MAP.roof || '#555555').toArray().map(x => x.toFixed(3)).join(',') + ')'};
  else if (kind < 4.5) {
    vec2 room = kind < .5 ? vec2(2.9, 3.2) : kind < 1.5 ? vec2(2.5, 3.4) : kind < 2.5 ? vec2(3.6, 9.) : kind < 3.5 ? vec2(1.7, 3.5) : vec2(2.6, 9.);
    float n = max(1., floor(wide * 2. / room.x)), cw = wide * 2. / n; vec2 q = vec2((u + wide) / cw, v / room.y), id = floor(q), f = fract(q) - .5; vec2 size = kind < .5 ? vec2(.24, .25) : kind < 1.5 ? vec2(.27, .29) : kind < 2.5 ? vec2(.3, .06) : kind < 3.5 ? vec2(.42, .37) : vec2(.2, .06);
    if (kind > 3.5) f.y += .32; if (kind > 1.5 && kind < 2.5) f.y -= .08;
    vec2 aa = px / vec2(cw, room.y) + .004, e = smoothstep(size + aa, size - aa, abs(f)); float win = e.x * e.y, blur = smoothstep(.35, 1.1, px / cw); win = mix(win, size.x * size.y * 4., blur); if (v < .3 || ((kind < 1.5 || (kind > 2.5 && kind < 3.5)) && id.y + 1. > floor((vTop - .35) / room.y))) win = 0.;
    float h = hash(vec3(id, floor(seed * 97.) + (abs(vO.x) > .5 ? 3. : 0.) + (vO.x + vO.z > 0. ? 7. : 0.))), on = mix(h > ${MAP.town ? '.68' : '.35'} ? 1. : 0., .4, blur);
    if (kind > .5 && kind < 1.5) { vec2 b = vec2(u * 2.6 + floor(v * 7.) * .5, v * 7.); vec2 bf = abs(fract(b) - .5); wall *= 1. - .3 * smoothstep(.4, .47, max(bf.x, bf.y)) * (1. - smoothstep(.02, .06, px)); wall *= .9 + .2 * hash(vec3(floor(b), 2.)) * (1. - blur);
      if (v < 3.7) { win = step2(v, .5, 2.7) * (1. - smoothstep(.44, .46, abs(f.x)) ); on = 1.; h = .8; if (v > 2.75 && v < 3.6) { win = 0.; wall = mix(seed < .33 ? vec3(.55, .07, .05) : seed < .66 ? vec3(.05, .25, .19) : vec3(.08, .14, .4), vec3(.75, .7, .62), smoothstep(.45, .55, abs(fract(u * .8) - .5) * 2.)); } } }
    else if (kind < .5) { wall *= .93 + .1 * hash(vec3(floor(vL * 1.3))); wall *= 1. - .35 * step2(fract(q.y), .93, 1.); if (v < .9) wall *= .72; }
    else if (kind < 2.5) { wall *= .84 + .2 * mix(abs(sin(u * 9.)), .6, smoothstep(.05, .2, px)); if (abs(u) < 2.5 && v < 4.2) { wall = vec3(.2, .21, .22) * (.8 + .3 * step(.5, fract(v * 2.2))); win = 0.; } }
    else if (kind < 3.5) wall *= .55 + .25 * step(.5, fract(seed * 7.));
    else { wall *= .62 + .5 * mix(abs(sin(v * 9.)), .6, smoothstep(.05, .25, px)); if (abs(u) < .55 && v < 2.2) { wall = vec3(.16, .08, .04); win = 0.; } }
    vec3 eye = normalize(vViewPosition); float fr = pow(1. - abs(dot(eye, normalize(vNormal))), 3.); vec3 glass = mix(vec3(.05, .065, .085), ${'vec3(' + MAP.sky.low.map(x => (x ** 2.2).toFixed(3)).join(',') + ')'}, .25 + .6 * fr);
    wall = mix(wall, glass, win); glow = win * on * mix(vec3(1., .42, .1), vec3(1., .66, .3), fract(h * 7.)) * (.3 + .3 * fract(h * 13.));
    wall *= .7 + .3 * smoothstep(-.3, 2.5, v);
  } else wall *= .8;
  diffuseColor.rgb = wall;`).replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += glow;');
}; return m; };

export function houses(w, scene) {
  const list = [], roofs = [], R = rng(88), wallc = MAP.walls || ['#999999']; for (const o of w.houses) {
    const c = wallc[Math.floor(o.t * 97) % wallc.length]; list.push({ x: o.x, y: o.base, z: o.z, a: o.a, hw: o.hw, hd: o.hd, h: o.h, kind: o.kind, t: o.t, c }); if (o.kind === 4 || (o.kind === 2 && o.t < .6)) roofs.push(o); else if (o.h > 7) { const c1 = Math.cos(o.a), s1 = Math.sin(o.a);
      if (o.h > 44) list.push({ x: o.x, y: o.y - .5, z: o.z, a: o.a, hw: o.hw * .68, hd: o.hd * .68, h: o.h * .2, kind: 3, t: o.t, c }, { x: o.x, y: o.y + o.h * .2 - 1, z: o.z, a: o.a, hw: .35, hd: .35, h: 13, kind: 5, t: 0, c: '#666666' });
      else for (let i = 0; i < 2; i++) { const u = (R() - .5) * o.hw, v = (R() - .5) * o.hd; list.push({ x: o.x + u * c1 + v * s1, y: o.y - .3, z: o.z - u * s1 + v * c1, a: o.a, hw: .8 + R() * 1.2, hd: .8 + R(), h: 1.3 + R() * 1.6, kind: 5, t: 0, c: '#9a948c' }); } } }
  // a skyline behind the hills
  if (MAP.town) for (let i = 0; i < 150; i++) { const a = i / 150 * TAU + R() * .03, r = 800 + R() * 170, h = 105 + R() * R() * 230; list.push({ x: Math.cos(a) * r, y: -5, z: Math.sin(a) * r, a: -a + Math.PI / 2, hw: 13 + R() * 14, hd: 12 + R() * 10, h, kind: 3, t: R(), c: wallc[i % wallc.length] }); }
  if (list.length) {
    // near and far ones apart, so what is behind you is not drawn. One group for each sixth of the ring.
    const mat = paint(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), six = Array.from({ length: 12 }, () => []); for (const o of list) six[Math.floor((Math.atan2(o.z, o.x) / TAU + 1) * 12) % 12].push(o);
    for (const l of six) { if (!l.length) continue; const g = new THREE.BoxGeometry(2, 1, 2).translate(0, .5, 0), at = new Float32Array(l.length * 4), m = new THREE.InstancedMesh(g, mat, l.length); l.forEach((o, i) => { m.setMatrixAt(i, M.compose(new THREE.Vector3(o.x, o.y, o.z), Q.setFromAxisAngle(Y, o.a), new THREE.Vector3(o.hw, o.h, o.hd))); m.setColorAt(i, new THREE.Color(o.c)); at.set([o.kind, o.t, o.hw, o.hd], i * 4); }); g.setAttribute('aH', new THREE.InstancedBufferAttribute(at, 4)); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); }
  }
  if (roofs.length) { const g = new THREE.BufferGeometry(), p = [], f = (...v) => { for (const i of [0, 1, 2, 0, 2, 3]) if (v[i]) p.push(...v[i]); }, a = [-1.16, -.12, -1.16], b = [1.16, -.12, -1.16], c = [1.16, -.12, 1.16], d = [-1.16, -.12, 1.16], e = [-1.16, 1, 0], h = [1.16, 1, 0]; f(d, c, h, e); f(b, a, e, h); p.push(...c, ...b, ...h, ...a, ...d, ...e); f(a, b, c, d); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals();
    const m = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: MAP.roof }), roofs.length), M = new THREE.Matrix4(); roofs.forEach((o, i) => m.setMatrixAt(i, M.compose(new THREE.Vector3(o.x, o.y, o.z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), o.a), new THREE.Vector3(o.hw, o.kind === 4 ? 2.1 : 1.7, o.hd)))); m.castShadow = m.receiveShadow = true; m.computeBoundingSphere(); scene.add(m); }
  if (w.lamps.length) { const pole = mergeGeometries([new THREE.CylinderGeometry(.07, .11, 6.4, 6).translate(0, 3.2, 0), new THREE.BoxGeometry(.09, .09, 1.9).translate(0, 6.3, .85)]), head = new THREE.BoxGeometry(.3, .12, .75).translate(0, 6.22, 1.7), M = new THREE.Matrix4(), mk = (g, mat, sh) => { const m = new THREE.InstancedMesh(g, mat, w.lamps.length); w.lamps.forEach((o, i) => m.setMatrixAt(i, M.makeRotationY(o.a).setPosition(o.x, o.y, o.z))); m.castShadow = sh; m.computeBoundingSphere(); scene.add(m); }; mk(pole, new THREE.MeshLambertMaterial({ color: '#3d4144' }), true); mk(head, new THREE.MeshBasicMaterial({ color: '#ffdf9e' }), false); }
}
