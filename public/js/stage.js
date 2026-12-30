// Everything that gets drawn, and how much of it this phone can manage.
import * as THREE from 'three';
import { World } from './world.js';
import { MAP } from './maps.js';
import { sky, light, uT, fogBanks, nearBank } from './look.js';
import { houses } from './houses.js';
import { Land, peaks } from './land.js';
import { water } from './water.js';
import { Wood, props } from './wood.js';
import { trouble } from './trouble.js';
import { Debris } from './cars.js';
import { Fx, flakes } from './fx.js';

const pause = () => new Promise(r => setTimeout(r, 0));
//               pixels  shadows  grass  tree distance
const LEVELS = [[1.75, 1536, 9000, 95], [1.4, 1024, 6500, 85], [1.1, 1024, 3500, 70], [.85, 512, 1200, 55]];
export class Stage {
  constructor(canvas) { this.canvas = canvas; this.level = 0; this.auto = true; this.slow = 0; this.fast = 0; this.time = 0; }
  async build(say = () => {}) {
    say('Raising the mountains…'); await pause(); this.world = new World(); say('Planting the trees…'); await pause();
    const r = this.r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: true, powerPreference: 'high-performance' }); r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    const s = this.scene = new THREE.Scene(); this.cam = new THREE.PerspectiveCamera(62, 1.8, .3, 2600); fogBanks(this.world); sky(s, r); this.sun = light(s, LEVELS[0][1]); this.land = new Land(this.world, s); peaks(s); water(this.world, s); await pause(); this.wood = new Wood(this.world, s, r); props(this.world, s); houses(this.world, s); this.flakes = flakes(s); this.trouble = trouble(this.world, s, this.wood); this.debris = new Debris(this.world, s); this.fx = new Fx(s, this.world); this.fwd = new THREE.Vector3(); this.focus = new THREE.Vector3();
    this.grade(0); say('Warming up the engines…'); await pause();
  }
  size(w, h) { this.W = w; this.H = h; this.r.setPixelRatio(this.sharp || Math.min(devicePixelRatio || 1, LEVELS[this.level][0])); this.r.setSize(w, h, false); if (this.flakes) this.flakes.material.uniforms.uH.value = h * this.r.getPixelRatio(); this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }
  grade(n) { this.level = n; const [, sh, grass, near] = LEVELS[n], s = this.sun.shadow; if (s.mapSize.x !== sh) { s.mapSize.set(sh, sh); s.map?.dispose(); s.map = null; } this.wood.grassMesh.geometry.instanceCount = Math.round(grass * MAP.grass); this.wood.near = near; this.wood.at.x = 1e9; if (this.W) this.size(this.W, this.H); }
  set(mode) { this.auto = mode === 'auto'; this.grade(mode === 'light' ? 2 : 0); this.slow = 0; }
  // steps down when the phone can't keep up, one notch at a time
  watch(ms) { if (!this.auto || ms > 250) return; if (ms > 23) this.slow += ms; else this.slow = Math.max(0, this.slow - ms * .7); if (this.slow > 1500 && this.level < 3) { this.slow = -1500; this.grade(this.level + 1); } }
  // focus: what the shadows should be sharp around
  draw(dt, focus) {
    this.time += dt; uT.value = this.time; this.scene.fog.near = this.time; const c = this.cam; c.updateMatrixWorld(); this.scene.fog.far = nearBank(c.position); this.fwd.set(0, 0, -1).applyQuaternion(c.quaternion); this.land.update(c.position); const flat = this.fwd.clone().setY(0).normalize(); this.wood.update(c.position, flat); this.focus.copy(focus || c.position); this.sun.follow(this.focus, flat.multiplyScalar(focus ? .75 : 1)); this.debris.update(dt); this.trouble.update(); if (MAP.fall?.kind === 'leaf' && Math.random() < dt * MAP.fall.rate) this.fx.fall(c.position, this.fwd); this.fx.update(dt, c.position); this.r.render(this.scene, c);
  }
}

// Television cameras: follows the best fight, and cuts between chase, helicopter and roadside.
export class Director {
  constructor(stage) { this.st = stage; this.t = 0; this.shot = 0; this.who = null; this.p = new THREE.Vector3(); this.look = new THREE.Vector3(); }
  // cars: [{ p, v, q, dist, spec }]
  update(dt, cars, want) {
    const cam = this.st.cam, W = this.st.world; this.t -= dt; if (!cars.length) { const s = this.st.time * 9 % W.L, a = W.spot(s, 9), b = W.spot(s + 45); cam.position.lerp(this.p.set(a.x, W.height(a.x, a.z) + 13, a.z), Math.min(1, dt * 1.5 + (this.cold ? 0 : 1))); this.cold = true; cam.lookAt(b.x, W.height(b.x, b.z) + 2, b.z); return null; } this.cold = false;
    let cut = false; if (want && this.who !== want) { this.who = want; cut = true; } if (this.t <= 0 || !cars.includes(this.who)) { cut = true; this.t = 7 + Math.random() * 4; this.shot = (this.shot + 1 + (Math.random() * 2 | 0)) % 4; if (!want) { const o = [...cars].sort((a, b) => b.dist - a.dist); let best = o[0], gap = 1e9; o.forEach((c, i) => { if (i && o[i - 1].dist - c.dist < gap && c.dist > o[0].dist - 900) { gap = o[i - 1].dist - c.dist; best = c; } }); this.who = Math.random() < .3 ? o[0] : best; } this.side = Math.random() < .5 ? -1 : 1; if (this.shot === 2) { const s = W.nearest(this.who.p.x, this.who.p.z, 0, W.L)[0], q = W.spot(s + 45, this.side * 10); this.post = new THREE.Vector3(q.x, W.height(q.x, q.z) + 2.2, q.z); } }
    const c = this.who, f = F.set(c.v.x, 0, c.v.z); if (f.lengthSq() < 4) f.set(0, 0, 1).applyQuaternion(c.q).setY(0); f.normalize(); const s = this.shot, x = -f.z * this.side, z = f.x * this.side; let fov = 50;
    if (s === 0) this.p.set(c.p.x - f.x * 9 + x * 2, c.p.y + 3, c.p.z - f.z * 9 + z * 2); else if (s === 1) { this.p.set(c.p.x - f.x * 22 + x * 16, c.p.y + 19, c.p.z - f.z * 22 + z * 16); fov = 42; } else if (s === 2 && this.post) { this.p.copy(this.post); fov = THREE.MathUtils.clamp(900 / (this.post.distanceTo(c.p) + 12), 14, 55); if (this.post.distanceTo(c.p) > 95) this.t = 0; } else this.p.set(c.p.x + f.x * 7.5 + x * 3.4, c.p.y + 1.4, c.p.z + f.z * 7.5 + z * 3.4);
    this.p.y = Math.max(this.p.y, W.height(this.p.x, this.p.z) + .9); const k = cut ? 1 : s === 2 ? 1 : 1 - Math.exp(-dt * 5); cam.position.lerp(this.p, k); this.look.lerp(L.copy(c.p).setY(c.p.y + .5), cut ? 1 : 1 - Math.exp(-dt * 12)); cam.lookAt(this.look); cam.fov += (fov - cam.fov) * (cut ? 1 : dt * 3); cam.updateProjectionMatrix(); return c;
  }
}
const F = new THREE.Vector3(), L = new THREE.Vector3();
