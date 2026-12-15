import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon, basic, sharedGeo } from '../core/palette.js';
import { darken } from '../core/bean.js';

// The Hollow Vale: one valley path from the landing stone (z 0) north to the duel ring (z -110), with the
// Soulspire far beyond it. The path winds; the valley is walkable within its width, and past that the ground rises
// into slopes and rocks you can see (no invisible walls). Static things are merged into one mesh per material.

export const SHRINES = [
  { id: 'landing', x: 0, z: -5 },
  { id: 'ruins', x: -2.5, z: -89 },
];
export const ARENA = { x: 0, z: -112, r: 13, gateZ: -98.5 };
export const SPIRE = { x: 0, z: -175 };
export const STREAM = { z: -48, w: 2.6 };

/** The path's middle at z (a gentle S). */
export const pathX = (z) => (z < -96 ? 0 : 5.5 * Math.sin(z / 21) * Math.min(1, Math.max(0, (96 + z) / 12)));
/** Half the walkable width at z. */
export function halfWidth(z) {
  if (z > 4) return Math.max(0, 9 - (z - 4) * 1.5); // the back of the landing hill
  if (z < -96) return 0; // the arena is round (inArena)
  return 9 + 2 * Math.sin(z / 9);
}
export function inArena(x, z) { return Math.hypot(x - ARENA.x, z - ARENA.z) < ARENA.r; }
/** How far outside the walkable valley (0 or less: inside). */
export function outside(x, z) {
  const a = Math.hypot(x - ARENA.x, z - ARENA.z) - ARENA.r;
  const v = z <= 4 + 6 && z >= -100 ? Math.abs(x - pathX(z)) - halfWidth(z) : 99;
  const back = z > 10 ? z - 10 : -99;
  return Math.min(Math.max(v, back), a, z < -96 && z > -101 ? Math.abs(x) - 4.5 : 99);
}

function noise(x, z) { return Math.sin(x * 0.31 + z * 0.17) * 0.5 + Math.sin(x * 0.13 - z * 0.29) * 0.6 + Math.sin(x * 0.7 + z * 0.5) * 0.12; }

/** Ground height: gentle inside the valley, rising steeply outside it (the slopes are the walls). */
export function heightAt(x, z) {
  const o = outside(x, z);
  let h = noise(x, z) * 0.35;
  if (z > -8) h += Math.max(0, (z + 8) * 0.06); // the landing hill
  if (Math.abs(z - STREAM.z) < STREAM.w + 1) h -= Math.max(0, 1 - Math.abs(z - STREAM.z) / (STREAM.w + 1)) * 0.5; // the stream bed
  if (inArena(x, z)) h = 0.15; // the flagstone floor is flat (its rune rings lie on it)
  if (o > 0) h += o * o * 0.35 + o * 0.9 + noise(x * 2, z * 2) * Math.min(1, o) * 0.6;
  return h;
}

/** Ground colour: path dirt, grass, the stream's pebbles, the arena's flagstones, rock on the slopes. */
function colorAt(x, z, h, out) {
  const o = outside(x, z);
  const dp = Math.abs(x - pathX(z));
  if (inArena(x, z)) {
    out.setHex(0xb3abca); // the rings are drawn on top (buildScenery): stripes here would alias on the 1 m grid
  } else if (o > 0.6) out.setHex(o > 4 ? 0x7a6f96 : 0x8d84a8);
  else if (Math.abs(z - STREAM.z) < STREAM.w + 0.6) out.setHex(0xb7c3a0);
  else if (dp < 1.6 && z < 6 && z > -100) out.setHex(0xc9a774);
  else out.setHex(noise(x * 3, z * 3) > 0.3 ? 0x6fae5a : 0x7cbd63);
  return out;
}

function m(geo, color, x, y, z, opts) {
  const mesh = new THREE.Mesh(geo, opts?.mat || toon(color, opts));
  mesh.position.set(x, y, z);
  return mesh;
}
const G = {
  ico: (r, d = 0) => sharedGeo(`ico${r}|${d}`, () => new THREE.IcosahedronGeometry(r, d)),
  cyl: (a, b, h, s = 8) => sharedGeo(`cyl${a}|${b}|${h}|${s}`, () => new THREE.CylinderGeometry(a, b, h, s)),
  cone: (r, h, s = 8) => sharedGeo(`cone${r}|${h}|${s}`, () => new THREE.ConeGeometry(r, h, s)),
  box: (w, h, d) => sharedGeo(`box${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d)),
  sph: (r) => sharedGeo(`sph${r}|12|10`, () => new THREE.SphereGeometry(r, 12, 10)),
};

/** Merge a group's meshes into one mesh per material (the static scenery). */
function bake(root) {
  root.updateMatrixWorld(true);
  const groups = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const k = o.material.uuid + (o.castShadow ? '|c' : '');
    if (!groups.has(k)) groups.set(k, { mat: o.material, cast: o.castShadow, geos: [] });
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
    for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
    g.applyMatrix4(o.matrixWorld);
    groups.get(k).geos.push(g);
  });
  const out = new THREE.Group();
  for (const { mat, cast, geos } of groups.values()) {
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = cast; mesh.receiveShadow = true;
    out.add(mesh);
  }
  return out;
}

function seeded(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

export class World {
  constructor(scene) {
    this.scene = scene;
    this.obstacles = []; // circles { x, z, r }
    this.rand = seeded(7);
    this.statics = new THREE.Group();
    this.buildGround();
    this.buildScenery();
    this.scene.add(bake(this.statics));
    this.statics = null;
    this.buildLive();
  }

  put(obj, x, z, rot = 0, y = null) { obj.position.set(x, y ?? heightAt(x, z), z); obj.rotation.y = rot; this.statics.add(obj); return obj; }
  block(x, z, r) { this.obstacles.push({ x, z, r }); }

  buildGround() {
    const W = 120, D = 240;
    const geo = new THREE.PlaneGeometry(W, D, 120, 240);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, -100);
    const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = heightAt(x, z);
      pos.setY(i, h);
      colorAt(x, z, h, c);
      cols.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const mat = new THREE.MeshToonMaterial({ vertexColors: true, gradientMap: toon(0xffffff).gradientMap });
    const ground = new THREE.Mesh(geo, mat);
    ground.receiveShadow = true;
    this.scene.add(ground);
    // the stream: a strip of water across the valley
    const water = new THREE.Mesh(new THREE.PlaneGeometry(40, STREAM.w * 2), new THREE.MeshToonMaterial({ color: 0x7fd6f0, transparent: true, opacity: 0.75, gradientMap: toon(0xffffff).gradientMap }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(pathX(STREAM.z), -0.22, STREAM.z);
    this.scene.add(water);
    this.water = water;
  }

  rock(x, z, s, color = 0x8d84a8) {
    const r = this.rand;
    const g = new THREE.Group();
    const k = m(G.ico(1, 0), color, 0, s * 0.45, 0);
    k.scale.set(s * (0.9 + r() * 0.4), s * (0.7 + r() * 0.5), s * (0.9 + r() * 0.4));
    k.rotation.set(r() * 3, r() * 3, r() * 3);
    k.castShadow = true;
    g.add(k);
    return this.put(g, x, z, 0, heightAt(x, z) - 0.15 * s);
  }

  tree(x, z, s = 1) {
    const r = this.rand, g = new THREE.Group();
    const trunk = m(G.cyl(0.18, 0.26, 1.6, 7), 0x7a5236, 0, 0.8, 0); trunk.castShadow = true;
    g.add(trunk);
    const leaf = [0x5e9e6e, 0x4f8f78, 0x7a9f5a][Math.floor(r() * 3)];
    for (let i = 0; i < 3; i++) {
      const c = m(G.cone(1.3 - i * 0.3, 1.5, 7), leaf, 0, 1.7 + i * 0.75, 0);
      c.castShadow = true; g.add(c);
    }
    g.scale.setScalar(s * (0.85 + r() * 0.35));
    this.put(g, x, z, r() * 6);
    this.block(x, z, 0.45 * s);
  }

  buildScenery() {
    const r = this.rand;
    // rocks and trees along the valley's sides (on the slopes, where the walking stops)
    for (let z = 8; z > -100; z -= 3.2 + r() * 2) {
      for (const side of [-1, 1]) {
        const hw = halfWidth(z);
        if (hw <= 0) continue;
        const x = pathX(z) + side * (hw + 0.8 + r() * 1.5);
        if (r() < 0.55) this.rock(x, z, 0.9 + r() * 1.1);
        else if (r() < 0.75) this.tree(x + side * 1.5, z, 1 + r() * 0.4);
        if (r() < 0.35) this.tree(pathX(z) + side * (hw + 4 + r() * 6), z + r() * 2, 1.1 + r() * 0.5);
      }
    }
    // the landing stone at the start, where you arrive
    const stone = new THREE.Group();
    stone.add(m(G.cyl(1.6, 1.8, 0.35, 10), 0xa79fbf, 0, 0.17, 0), m(G.ico(0.35, 0), 0xffe08a, 0, 0.6, 0, { emissive: 0x6a5010 }));
    this.put(stone, 0, 2.5);
    this.block(0, 2.5, 1.6);
    // a few glowing mushrooms here and there (not many)
    for (const [x, z] of [[-5.5, -14], [6, -23], [-6.8, -36], [7.5, -61], [-7.2, -70], [5.4, -86]]) {
      const g = new THREE.Group();
      for (let i = 0; i < 3; i++) {
        const s = 0.5 + r() * 0.5, dx = (r() - 0.5) * 0.9, dz = (r() - 0.5) * 0.9;
        g.add(m(G.cyl(0.06, 0.08, 0.4, 6), 0xf3ead2, dx, 0.2 * s, dz));
        const cap = m(G.sph(0.22), 0x8ff0ff, dx, 0.42 * s, dz, { emissive: 0x2a6f80 });
        cap.scale.set(s, s * 0.55, s);
        g.add(cap);
      }
      this.put(g, x + pathX(z), z);
    }
    // stepping stones across the stream
    for (let i = -3; i <= 3; i++) {
      const x = pathX(STREAM.z) + i * 1.6 + (r() - 0.5) * 0.4;
      this.put(m(G.cyl(0.6, 0.7, 0.3, 8), 0xa79fbf, 0, 0, 0), x, STREAM.z + (r() - 0.5) * 1.2, r() * 3, -0.25);
    }
    // the ruins: broken pillars and low walls
    const pillars = [[-5, -60, 2.6], [5.5, -63, 1.4], [-6, -71, 1.8], [6.2, -74, 3.1], [-3.8, -80, 1.2], [4, -82, 2.2]];
    for (const [dx, z, h] of pillars) {
      const x = pathX(z) + dx;
      const g = new THREE.Group();
      const p = m(G.cyl(0.55, 0.62, h, 10), 0xc9c1dd, 0, h / 2, 0); p.castShadow = true;
      g.add(p, m(G.cyl(0.75, 0.75, 0.25, 10), 0xb3abc9, 0, 0.12, 0));
      if (h > 2.5) g.add(m(G.box(1.5, 0.3, 1.5), 0xb3abc9, 0, h + 0.15, 0));
      this.put(g, x, z);
      this.block(x, z, 0.7);
    }
    for (const [dx, z, w, rot] of [[-2.5, -66, 3.2, 0.2], [3, -77, 2.6, -0.3]]) {
      const x = pathX(z) + dx;
      const wall = m(G.box(w, 0.9, 0.6), 0xb3abc9, 0, 0.45, 0); wall.castShadow = true;
      const g = new THREE.Group(); g.add(wall);
      this.put(g, x, z, rot);
      const c = Math.cos(rot), s = Math.sin(rot);
      for (let k = -1; k <= 1; k += 0.5) this.block(x + c * k * (w / 2 - 0.3), z - s * k * (w / 2 - 0.3), 0.45);
    }
    // the duel ring: standing stones round the arena (the gate's gap at the south)
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const x = ARENA.x + Math.cos(a) * (ARENA.r + 0.6), z = ARENA.z + Math.sin(a) * (ARENA.r + 0.6);
      if (z > ARENA.z + ARENA.r - 1.5 && Math.abs(x) < 4.6) continue; // the way in
      const s = m(G.box(1.1, 2.6 + (i % 3) * 0.5, 0.7), 0x9d94b9, 0, 1.3, 0); s.castShadow = true;
      const g = new THREE.Group(); g.add(s);
      this.put(g, x, z, -a + Math.PI / 2);
    }
    // rune rings on the floor, and a glowing circle in the middle
    for (const [r, w, col] of [[3, 0.22, 0x9d94b9], [7, 0.3, 0x9d94b9], [11, 0.25, 0x9d94b9], [1.2, 0.12, 0xc9a8ff]]) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(r - w, r, 64).rotateX(-Math.PI / 2),
        new THREE.MeshToonMaterial({ color: col, gradientMap: toon(0xffffff).gradientMap, polygonOffset: true, polygonOffsetFactor: -2 }));
      ring.receiveShadow = true;
      this.put(ring, ARENA.x, ARENA.z, 0, 0.16);
    }
    // the gate's two posts
    for (const sx of [-1, 1]) {
      const g = new THREE.Group();
      const p = m(G.box(0.9, 4, 0.9), 0x9d94b9, 0, 2, 0); p.castShadow = true;
      g.add(p, m(G.ico(0.35, 0), 0xc9a8ff, 0, 4.3, 0, { emissive: 0x4a2c80 }));
      this.put(g, sx * 4.9, ARENA.gateZ);
      this.block(sx * 4.9, ARENA.gateZ, 0.7);
    }
    // the Soulspire, far off on its hill beyond the arena: the landmark you walk towards
    const spire = new THREE.Group();
    spire.add(m(G.cyl(5, 9, 6, 10), 0x6b5a96, 0, 3, 0));
    for (let i = 0; i < 4; i++) spire.add(m(G.cyl(3.2 - i * 0.7, 3.9 - i * 0.7, 9, 10), i % 2 ? 0x8a76c4 : 0x5b4a8a, 0, 10 + i * 8.5, 0));
    spire.add(m(G.cone(1.2, 6, 10), 0x5b4a8a, 0, 46, 0), m(G.ico(1.6, 1), 0xd9c8ff, 0, 51, 0, { emissive: 0x6a50b0 }));
    this.put(spire, SPIRE.x, SPIRE.z, 0, 0);
  }

  /** Things that move or glow: the shrines (lit or not), the arena gate's light wall. */
  buildLive() {
    this.shrines = SHRINES.map((s) => {
      const g = new THREE.Group();
      g.add(m(G.cyl(0.9, 1.1, 0.4, 8), 0xa79fbf, 0, 0.2, 0), m(G.cyl(0.22, 0.3, 1.4, 6), 0xb3abc9, 0, 1.0, 0));
      const flame = m(G.ico(0.32, 1), 0x7a7390, 0, 1.95, 0, { mat: new THREE.MeshToonMaterial({ color: 0x7a7390, gradientMap: toon(0xffffff).gradientMap, emissive: 0x000000 }) });
      g.add(flame);
      // a soft glow round the flame (no real light: a light costs every pixel on slow machines)
      const light = m(G.sph(0.75), 0, 0, 1.95, 0, { mat: new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0, depthWrite: false }) });
      g.add(light);
      g.position.set(s.x, heightAt(s.x, s.z), s.z);
      this.scene.add(g);
      this.block(s.x, s.z, 0.95);
      return { ...s, g, flame, light, lit: false };
    });
    // the gate's wall of light (closed during the duel): you can see it
    const wallMat = new THREE.MeshBasicMaterial({ color: 0xc9a8ff, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
    this.gate = new THREE.Mesh(new THREE.PlaneGeometry(9, 4, 1, 1), wallMat);
    this.gate.position.set(0, 2 + heightAt(0, ARENA.gateZ), ARENA.gateZ);
    this.gate.visible = false;
    this.scene.add(this.gate);
    this.gateClosed = false;
    this.t = 0;
  }

  setShrineLit(id, lit) {
    const s = this.shrines.find((q) => q.id === id);
    if (!s) return;
    s.lit = lit;
    s.flame.material.color.setHex(lit ? 0xffd27a : 0x7a7390);
    s.flame.material.emissive.setHex(lit ? 0xb07a10 : 0x000000);
    s.light.material.opacity = lit ? 0.28 : 0;
  }

  setGate(closed) { this.gateClosed = closed; this.gate.visible = closed; }

  update(dt) {
    this.t += dt;
    for (const s of this.shrines) if (s.lit) { s.flame.position.y = 1.95 + Math.sin(this.t * 2) * 0.06; s.flame.rotation.y += dt; }
    if (this.gate.visible) this.gate.material.opacity = 0.35 + Math.sin(this.t * 3) * 0.12;
    this.water.position.x = pathX(STREAM.z) + Math.sin(this.t * 0.5) * 0.15;
  }

  /** Push a walker of radius r out of the obstacles, the valley's edge and the closed gate. */
  collide(p, r = 0.45) {
    for (const o of this.obstacles) {
      const dx = p.x - o.x, dz = p.z - o.z, d = Math.hypot(dx, dz), min = o.r + r;
      if (d < min && d > 1e-4) { p.x = o.x + (dx / d) * min; p.z = o.z + (dz / d) * min; }
    }
    // the slopes: step back towards the valley until inside (they rise steeply: you see them)
    for (let i = 0; i < 6 && outside(p.x, p.z) > -r * 0.5; i++) {
      const e = 0.05, o = outside(p.x, p.z);
      const gx = (outside(p.x + e, p.z) - outside(p.x - e, p.z)) / (2 * e), gz = (outside(p.x, p.z + e) - outside(p.x, p.z - e)) / (2 * e);
      const gl = Math.hypot(gx, gz) || 1;
      p.x -= (gx / gl) * (o + r * 0.5 + 0.01); p.z -= (gz / gl) * (o + r * 0.5 + 0.01);
    }
    // the closed gate keeps the duel in the ring (anyone at the gate is pushed back inside)
    if (this.gateClosed && p.z < ARENA.gateZ + 0.6 && p.z > ARENA.gateZ - r - 0.2) p.z = ARENA.gateZ - r - 0.2;
  }
}

export { m as makeMesh, G as geo, darken };
