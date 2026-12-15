import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon, sharedGeo } from '../core/palette.js';
import { column, archway, ruinWall, rubble, cliffRock, pine, oldTree, brazier, banner, tower, soulspire, mesh, AG, STONE, STONE_D, IRON } from './arch.js';
import { lightPool, lightShaft, makeFogWall, flagstoneTex, runeTex, softDot } from './look.js';

// The Hollow Vale: one valley path from the landing shrine (z 0) north through an old aqueduct, over a stream, through
// a ruined chapel to the duel ring (z -112), with the Soulspire on its crag far beyond. The path winds; the valley is
// walkable within its width, and past that the ground rises into cliffs you can see (no invisible walls). Static
// things are merged into one mesh per material; fires, the fog wall and the runes are live.

export const SHRINES = [
  { id: 'landing', x: 0, z: -5 },
  { id: 'ruins', x: -2.5, z: -89 },
];
export const ARENA = { x: 0, z: -112, r: 13, gateZ: -98.5 };
export const SPIRE = { x: 0, z: -178 };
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
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Ground height: gentle inside the valley, rising steeply outside it (the cliffs are the walls), lower beyond the ring. */
export function heightAt(x, z) {
  const o = outside(x, z);
  let h = noise(x, z) * 0.35;
  if (z > -8) h += Math.max(0, (z + 8) * 0.06); // the landing hill
  if (Math.abs(z - STREAM.z) < STREAM.w + 1) h -= Math.max(0, 1 - Math.abs(z - STREAM.z) / (STREAM.w + 1)) * 0.5; // the stream bed
  if (inArena(x, z)) h = 0.15; // the flagstone floor is flat
  if (o > 0) {
    const cap = 10 - 5 * smooth(-124, -142, z); // high cliffs along the vale, a lower rim past the ring (the spire shows)
    const oc = Math.min(o, cap);
    h += oc * oc * 0.35 + oc * 0.9 + noise(x * 2, z * 2) * Math.min(1, o) * 0.8 + (o > cap ? noise(x * 0.5, z * 0.5) * 3 : 0);
  }
  return h;
}

/** Ground colour (linear): moss and grass, the old road, the stream bed, rock on the slopes. */
function colorAt(x, z, h, out) {
  const o = outside(x, z);
  const dp = Math.abs(x - pathX(z)), n = noise(x * 3, z * 3), n2 = noise(x * 0.9 + 4, z * 0.9);
  if (inArena(x, z)) out.setHex(0x3c3a42);
  else if (o > 0.4) out.setHex(n > 0.45 && o < 6 ? 0x3f4c38 : o > 5 ? 0x45414c : 0x504b56);
  else if (Math.abs(z - STREAM.z) < STREAM.w + 0.6) out.setHex(0x4f574a);
  else if (dp < 1.7 && z < 6 && z > -100) out.setHex(z < -55 ? (n > 0.2 ? 0x6a6570 : 0x5e5a64) : n > 0.1 ? 0x6b5d4d : 0x625646); // dirt, then old paving
  else if (dp < 2.3 && z < 6 && z > -100) out.setHex(0x4e5140);
  else out.setHex(n2 > 0.5 ? 0x2f3d2b : n > 0.3 ? 0x3d5034 : 0x46593a);
  return out;
}

/** Merge a group's meshes into one mesh per material (the static scenery). */
function bake(root) {
  root.updateMatrixWorld(true);
  const groups = new Map();
  root.traverse((o) => {
    if (!o.isMesh) return;
    const k = o.material.uuid + (o.castShadow ? '|c' : '');
    if (!groups.has(k)) groups.set(k, { mat: o.material, cast: o.castShadow, geos: [] });
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
    for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal' && n !== 'uv') g.deleteAttribute(n);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    g.applyMatrix4(o.matrixWorld);
    groups.get(k).geos.push(g);
  });
  const out = new THREE.Group();
  for (const { mat, cast, geos } of groups.values()) {
    const merged = mergeGeometries(geos, false);
    if (!merged) continue;
    const m = new THREE.Mesh(merged, mat);
    m.castShadow = cast; m.receiveShadow = true;
    out.add(m);
  }
  return out;
}

function seeded(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }

/** A fire: a few glowing tongues of flame that flicker (shrines, braziers). */
function makeFire(s = 1) {
  const g = new THREE.Group();
  const cols = [[0xff7a2a, 3.2], [0xffb04a, 3.6], [0xffe0a0, 4]];
  g.userData.tongues = [];
  for (let i = 0; i < 5; i++) {
    const [c, glow] = cols[i % 3];
    const t = new THREE.Mesh(AG.cone(0.16 * s * (i < 2 ? 1.4 : 1), 0.7 * s, 6), toon(c, { emissive: c, glow, rough: 1 }));
    const a = (i / 5) * Math.PI * 2;
    t.position.set(Math.cos(a) * 0.1 * s * (i > 0 ? 1 : 0), 0.3 * s, Math.sin(a) * 0.1 * s * (i > 0 ? 1 : 0));
    t.userData.ph = Math.random() * 6;
    g.add(t); g.userData.tongues.push(t);
  }
  return g;
}

/** Embers rising from a fire. */
function makeEmbers(n, spread) {
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) pos.set([(Math.random() - 0.5) * spread, Math.random() * 3, (Math.random() - 0.5) * spread], i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.09, map: softDot(), color: 0xffa040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.obstacles = []; // circles { x, z, r }
    this.camBlocks = []; // circles the camera keeps out of (outside the walkable space, e.g. the colonnade)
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

  /** Whether the camera would sit in or behind solid scenery here (the camera stays in front of it). */
  camBlocked(x, z) {
    if (outside(x, z) > 0.6) return true;
    for (const o of this.camBlocks) if (Math.hypot(o.x - x, o.z - z) < o.r + 0.45) return true;
    for (const o of this.obstacles) if (o.r >= 0.5 && Math.hypot(o.x - x, o.z - z) < o.r + 0.3) return true;
    return false;
  }
  /** Obstacles along a line (a wall or a fallen column) from (x0,z0) to (x1,z1). */
  blockLine(x0, z0, x1, z1, r) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (r * 1.4)));
    for (let i = 0; i <= n; i++) this.block(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, r);
  }

  buildGround() {
    const W = 140, D = 260;
    const geo = new THREE.PlaneGeometry(W, D, 140, 260);
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0, -105);
    const pos = geo.attributes.position, cols = new Float32Array(pos.count * 3), c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i), z = pos.getZ(i), h = heightAt(x, z);
      pos.setY(i, h);
      colorAt(x, z, h, c);
      cols.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97 }));
    ground.receiveShadow = true;
    this.scene.add(ground);
    // the stream: dark, slow water
    const water = new THREE.Mesh(new THREE.PlaneGeometry(44, STREAM.w * 2, 1, 1), new THREE.MeshStandardMaterial({ color: 0x24363e, roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.88 }));
    water.rotation.x = -Math.PI / 2;
    water.position.set(pathX(STREAM.z), -0.22, STREAM.z);
    this.scene.add(water);
    this.water = water;
    // the duel ring's flagstones
    const flags = new THREE.Mesh(new THREE.CircleGeometry(ARENA.r + 0.4, 96).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: flagstoneTex(), roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }));
    flags.position.set(ARENA.x, 0.155, ARENA.z);
    flags.receiveShadow = true;
    this.scene.add(flags);
  }

  buildScenery() {
    const r = this.rand;
    const P = (dx, z) => pathX(z) + dx;

    // ---- the valley's walls: two rows of tall cliff rocks on each side, pines in between ----
    for (let z = 14; z > -104; z -= 3.6 + r() * 2.2) {
      for (const side of [-1, 1]) {
        const hw = halfWidth(z);
        if (hw <= 0) continue;
        const x1 = pathX(z) + side * (hw + 2.2 + r() * 2.5);
        this.put(cliffRock(3 + r() * 2.5, 7 + r() * 7, r), x1, z, 0, heightAt(x1, z) - 2);
        const x2 = pathX(z) + side * (hw + 8 + r() * 5);
        this.put(cliffRock(5 + r() * 4, 12 + r() * 12, r, r() < 0.5 ? 0x46424f : 0x3e3a46), x2, z + r() * 2, 0, heightAt(x2, z) - 3);
        if (r() < 0.45) { const xp = pathX(z) + side * (hw + 0.9 + r() * 1.2); this.put(pine(0.9 + r() * 0.6, r), xp, z + 1.5, r() * 6); this.block(xp, z + 1.5, 0.4); }
        if (r() < 0.5) { const xp = pathX(z) + side * (hw + 4.5 + r() * 3); this.put(pine(1.2 + r() * 0.8, r), xp, z, r() * 6, heightAt(xp, z) - 0.3); }
      }
    }
    // the back of the landing: a collapsed archway (the way you came, fallen in)
    this.put(archway(6, 4.5, 1.2, { pier: 1.2, broken: true, rand: r }), 0, 11.5, 0, heightAt(0, 11.5) - 0.3);
    this.put(rubble(9, r, 2.6), 0, 11.2, 0, heightAt(0, 11.2) - 0.2);

    // ---- the bowl round the duel ring, and its rim ----
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + r() * 0.1;
      if (Math.sin(a) > 0.82) continue; // the gate side (south)
      const north = Math.sin(a) < -0.6; // lower rocks where the spire is seen
      const rr = ARENA.r + 4 + r() * 3, x = ARENA.x + Math.cos(a) * rr, z = ARENA.z + Math.sin(a) * rr;
      this.put(cliffRock(3.5 + r() * 2.5, north ? 4 + r() * 4 : 8 + r() * 8, r), x, z, 0, heightAt(x, z) - 2);
      const r2 = ARENA.r + 10 + r() * 5, x2 = ARENA.x + Math.cos(a) * r2, z2 = ARENA.z + Math.sin(a) * r2;
      if (!north) this.put(cliffRock(6 + r() * 4, 14 + r() * 12, r, 0x3e3a46), x2, z2, 0, heightAt(x2, z2) - 3);
    }
    // far ridges round the world, beyond the cliffs (dark shapes in the haze)
    const ridge = new THREE.MeshBasicMaterial({ color: 0x4a3f4f, fog: false }), ridge2 = new THREE.MeshBasicMaterial({ color: 0x3a3242, fog: false });
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) + Math.PI / 2) < 0.25) continue; // keep the spire's view open
      const rr = 150 + r() * 60, x = Math.cos(a) * rr, z = -70 + Math.sin(a) * rr;
      const c = new THREE.Mesh(AG.dod(1), i % 2 ? ridge : ridge2);
      c.scale.set(30 + r() * 30, 40 + r() * 50, 30 + r() * 30);
      c.rotation.set(r() * 0.3, r() * 6, r() * 0.3);
      this.put(c, x, z, 0, -10);
    }

    // ---- along the way ----
    // old trees in the valley (a few), and glowing mushrooms in the moss
    for (const [dx, z] of [[6.5, -9], [-7, -27], [7.5, -44]]) { this.put(oldTree(1 + r() * 0.3, r), P(dx, z), z, r() * 6); this.block(P(dx, z), z, 0.45); }
    for (const [dx, z] of [[-5.5, -14], [6, -23], [-6.8, -36], [7.5, -61], [-7.2, -70], [5.4, -86]]) {
      const g = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const s = 0.5 + r() * 0.6, mx = (r() - 0.5) * 1.1, mz = (r() - 0.5) * 1.1;
        g.add(mesh(AG.cyl(0.05, 0.07, 0.4, 6), toon(0xd8d0bc), mx, 0.2 * s, mz, false));
        const cap = mesh(AG.ico(0.22, 1), toon(0x5fd8e8, { emissive: 0x3fc8e0, glow: 1.6 }), mx, 0.42 * s, mz, false);
        cap.scale.set(s, s * 0.5, s);
        g.add(cap);
      }
      this.put(g, P(dx, z), z);
    }
    // waystones: old marker stones with a faint rune (they show the way)
    for (const [dx, z] of [[-4.2, -17], [4.6, -30], [-4.8, -54], [4.4, -93]]) {
      const g = new THREE.Group();
      g.add(mesh(AG.box(0.7, 1.9, 0.5), toon(STONE_D, { flat: true }), 0, 0.9, 0));
      g.add(mesh(AG.cone(0.5, 0.5, 4), toon(STONE_D, { flat: true }), 0, 2.1, 0));
      g.add(mesh(AG.box(0.25, 0.6, 0.04), toon(0x9fd8ff, { emissive: 0x6fc0ff, glow: 2.2 }), 0, 1.25, 0.26, false));
      this.put(g, P(dx, z), z, dx > 0 ? -0.4 : 0.4);
      this.block(P(dx, z), z, 0.5);
    }

    // the aqueduct: high broken arches across the valley
    {
      const z = -37, c = pathX(z), piers = [c - 12.5, c + 3.4, c + 12.8], top = 13;
      for (let i = 0; i < piers.length - 1; i++) {
        const a = piers[i], b = piers[i + 1], span = b - a - 2;
        const arch = archway(span, top - span * 0.87 - 1, 2.2, { pier: 2, rand: r, color: 0x7d7787 });
        this.put(arch, (a + b) / 2, z, 0, -1.5);
        // the deck on top, broken in the second span
        const deckW = i === 1 ? span * 0.45 : span + 2;
        this.put(mesh(AG.box(1, 1.2, 2.6), toon(STONE_D, { flat: true })), a + (i === 1 ? deckW / 2 + 1 : (b - a) / 2), z, 0, top + 0.2).scale.x = deckW;
      }
      this.block(piers[1], z, 1.3);
      this.put(rubble(7, r, 2), piers[1] + 3, z - 1.5);
    }
    // the stream: stepping stones, and an old bridge that fell in
    for (let i = -3; i <= 3; i++) {
      const x = pathX(STREAM.z) + i * 1.6 + (r() - 0.5) * 0.4;
      this.put(mesh(AG.cyl(0.6, 0.7, 0.3, 7), toon(STONE, { flat: true })), x, STREAM.z + (r() - 0.5) * 1.2, r() * 3, -0.25);
    }
    for (const s of [-1, 1]) {
      const x = pathX(STREAM.z) + 6.8, z = STREAM.z + s * 3.4;
      const stub = new THREE.Group();
      stub.add(mesh(AG.box(2.6, 1.6, 2.2), toon(STONE, { flat: true }), 0, 0.8, 0));
      stub.add(mesh(AG.box(0.3, 0.7, 2.2), toon(STONE_D, { flat: true }), -1.15, 1.95, 0), mesh(AG.box(0.3, 0.7, 2.2), toon(STONE_D, { flat: true }), 1.15, 1.95, 0));
      this.put(stub, x, z, 0, heightAt(x, z) - 0.4);
      this.block(x, z, 1.4);
    }
    this.put(rubble(6, r, 1.6), pathX(STREAM.z) + 6.8, STREAM.z, 0, -0.5);

    // ---- the ruined chapel ----
    for (const [z, broken] of [[-61, false], [-84, true]]) {
      this.put(archway(7, 4.6, 1.1, { pier: 1.1, broken, rand: r }), pathX(z), z);
      for (const sx of [-1, 1]) {
        this.block(pathX(z) + sx * 4.05, z, 0.8);
        this.put(banner(1.0, 2.6, sx < 0 ? 0x5a2030 : 0x2a2f5a), pathX(z) + sx * 4.05, z + 0.62, 0, heightAt(pathX(z), z) + 4.2);
      }
    }
    for (const [dx, z, h, broken] of [[-4.6, -66, 4.2, 0], [4.6, -66, 4.2, 0.5], [-4.6, -72, 4.2, 0.3], [4.6, -72, 4.2, 0], [-4.6, -78, 4.2, 0], [4.6, -78, 4.2, 0.6]]) {
      this.put(column(h, 0.45, { broken, rand: r, moss: r() < 0.4 }), P(dx, z), z, r() * 0.3);
      this.block(P(dx, z), z, 0.65);
    }
    // side walls with tall windows, at the valley's edge
    for (const [z0, z1] of [[-63, -71], [-74, -82]]) {
      for (const sx of [-1, 1]) {
        const zm = (z0 + z1) / 2, x = pathX(zm) + sx * (halfWidth(zm) - 0.5);
        this.put(ruinWall(Math.abs(z1 - z0), 5 + r() * 2, 0.8, { rand: r, windows: 3 }), x, zm, Math.PI / 2);
        this.blockLine(x, z0, x, z1, 0.55);
      }
    }
    // low walls (cover from the Thornbulbs), a fallen column, rubble
    for (const [dx, z, w, rot] of [[-2.2, -74, 2.6, 0.25], [2.8, -68.5, 2.2, -0.3]]) {
      const x = P(dx, z);
      this.put(ruinWall(w, 1.3, 0.6, { rand: r, windows: 1 }), x, z, rot);
      const c = Math.cos(rot), s = Math.sin(rot);
      this.blockLine(x - c * (w / 2 - 0.3), z + s * (w / 2 - 0.3), x + c * (w / 2 - 0.3), z - s * (w / 2 - 0.3), 0.45);
    }
    {
      const z = -80, x = P(-3.1, z);
      const g = new THREE.Group();
      for (let i = 0; i < 3; i++) { const d = mesh(AG.cyl(0.42, 0.45, 1.2, 8), toon(STONE, { flat: true }), 0, 0.42, i * 1.25 - 1.25); d.rotation.x = Math.PI / 2 + (r() - 0.5) * 0.1; g.add(d); }
      this.put(g, x, z, 0.35);
      this.blockLine(x - 0.4, z + 1.2, x + 0.4, z - 1.2, 0.5);
    }
    for (const [dx, z] of [[6, -64], [-6.4, -69], [5.8, -80], [-5.5, -86], [3.5, -58]]) this.put(rubble(4 + Math.floor(r() * 4), r, 1.1), P(dx, z), z, r() * 3);
    // the ruins shrine stands on a low round dais
    this.put(mesh(AG.cyl(2.2, 2.4, 0.25, 10), toon(STONE_D, { flat: true })), SHRINES[1].x, SHRINES[1].z, 0, heightAt(SHRINES[1].x, SHRINES[1].z) - 0.1);

    // ---- the gatehouse into the ring ----
    {
      const z = ARENA.gateZ, gate = archway(8.6, 5.4, 2.6, { pier: 1.4, rand: r });
      this.put(gate, 0, z, 0, heightAt(0, z));
      this.gateApex = gate.userData.apex;
      for (const sx of [-1, 1]) {
        this.block(sx * 5.0, z, 0.9);
        this.put(tower(3.4, 11, { rand: () => 0.1 }), sx * 8.4, z - 0.5, 0, heightAt(sx * 8.4, z) - 0.5);
        this.put(banner(1.2, 3.2, 0x4a2c6b), sx * 5.0, z + 1.32, 0, 5.1);
      }
    }
    // ---- the duel ring: a colonnade with arches, the sealed way north ----
    const colR = ARENA.r + 0.9, nCol = 18, cols = [];
    for (let i = 0; i < nCol; i++) {
      const a = (i / nCol) * Math.PI * 2 + Math.PI / nCol;
      const x = ARENA.x + Math.cos(a) * colR, z = ARENA.z + Math.sin(a) * colR;
      if (Math.sin(a) > 0.9 || Math.sin(a) < -0.97) { cols.push(null); continue; } // the gate; the sealed gate
      const broken = r() < 0.3 ? 0.35 + r() * 0.4 : 0;
      this.put(column(6, 0.5, { broken, rand: r, moss: r() < 0.3 }), x, z, Math.PI / 2 - a, 0.1);
      cols.push({ a, x, z, broken });
      this.camBlocks.push({ x, z, r: 0.6 });
    }
    for (let i = 0; i < nCol; i += 2) {
      const p = cols[i], q = cols[(i + 1) % nCol];
      if (!p || !q || p.broken || q.broken) continue;
      const span = Math.hypot(q.x - p.x, q.z - p.z) - 1.1, am = (p.a + q.a) / 2;
      const arch = archway(span, 6.4, 0.9, { pier: 0.9, rand: r });
      arch.children.splice(0, 6); // no piers of its own: the columns hold it
      this.put(arch, (p.x + q.x) / 2, (p.z + q.z) / 2, Math.PI / 2 - am, 0.1);
    }
    {
      const z = ARENA.z - colR;
      this.put(archway(3.6, 4.2, 1.2, { pier: 1.1, rand: r }), 0, z, 0, 0.1);
      for (let i = -3; i <= 3; i++) this.put(mesh(AG.cyl(0.06, 0.06, 4.6, 5), toon(IRON, { metal: 0.7, rough: 0.45 })), i * 0.5, z, 0, 2.4);
    }

    // ---- the Soulspire (not baked: its crown turns), and two lesser towers ----
    this.spire = soulspire(r);
    this.spire.scale.setScalar(1.35);
    this.spire.position.set(SPIRE.x, heightAt(SPIRE.x, SPIRE.z) - 2, SPIRE.z);
    this.scene.add(this.spire);
    for (const [x, z, h] of [[-26, -168, 0.55], [24, -172, 0.45]]) {
      const t = soulspire(seeded(Math.round(h * 100)));
      t.scale.setScalar(h);
      t.position.set(x, heightAt(x, z) - 4, z);
      t.userData.ring.visible = false; t.userData.orb.visible = false;
      this.scene.add(t);
    }
  }

  /** Things that move or glow: shrine fires, braziers, the ring's runes, the fog wall, grass, light shafts. */
  buildLive() {
    this.t = 0;
    this.fires = [];
    // shrines: a ring of stones round an ash heap, a coiled staff planted in it, a fire when lit
    this.shrines = SHRINES.map((s) => {
      const g = new THREE.Group();
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2, b = mesh(AG.dod(0.22), toon(i % 2 ? STONE : STONE_D, { flat: true }), Math.cos(a) * 0.8, 0.12, Math.sin(a) * 0.8);
        b.rotation.set(i, i * 2, 0);
        g.add(b);
      }
      const ash = mesh(AG.ico(0.6, 1), toon(0x2d2a2c, { flat: true, rough: 1 }), 0, 0, 0);
      ash.scale.set(1, 0.35, 1);
      g.add(ash);
      const staff = new THREE.Group();
      staff.add(mesh(AG.cyl(0.05, 0.06, 1.7, 6), toon(0x4a3a30), 0, 0.85, 0));
      staff.add(mesh(new THREE.TorusGeometry(0.16, 0.04, 6, 12, Math.PI * 1.6), toon(0xb08a4a, { metal: 0.6, rough: 0.4 }), 0.05, 1.8, 0));
      staff.rotation.z = 0.12;
      g.add(staff);
      const glowBed = mesh(AG.ico(0.3, 1), toon(0x3a1a10, { emissive: 0xff4010, glow: 0.5 }), 0, 0.12, 0, false);
      glowBed.scale.set(1.2, 0.3, 1.2);
      g.add(glowBed);
      const fire = makeFire(1.1); fire.position.y = 0.1; fire.visible = false;
      g.add(fire);
      const embers = makeEmbers(26, 0.8); embers.visible = false;
      g.add(embers);
      const pool = lightPool(5.5, 0xff8a3a, 0.55); pool.position.y = 0.06; pool.visible = false;
      g.add(pool);
      g.position.set(s.x, heightAt(s.x, s.z) + 0.1, s.z);
      this.scene.add(g);
      this.block(s.x, s.z, 0.95);
      this.fires.push(fire);
      return { ...s, g, fire, embers, pool, glowBed, lit: false };
    });
    // braziers round the ring (they light when the duel begins)
    this.braziers = [];
    for (const a of [Math.PI / 2 + 0.8, Math.PI / 2 - 0.8, Math.PI / 2 + 1.9, Math.PI / 2 - 1.9, -Math.PI / 2 + 0.75, -Math.PI / 2 - 0.75]) {
      const rr = ARENA.r - 0.9, x = ARENA.x + Math.cos(a) * rr, z = ARENA.z + Math.sin(a) * rr;
      const g = brazier();
      const fire = makeFire(0.8); fire.position.y = 1.15; fire.visible = false; g.add(fire);
      const pool = lightPool(3.2, 0xff8a3a, 0.45); pool.position.y = 0.03; pool.visible = false; g.add(pool);
      g.position.set(x, 0.15, z);
      this.scene.add(g);
      this.block(x, z, 0.55);
      this.fires.push(fire);
      this.braziers.push({ g, fire, pool });
    }
    // the runes in the middle of the ring
    this.runes = new THREE.Mesh(new THREE.CircleGeometry(3.4, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: runeTex(), color: new THREE.Color(0.09, 0.08, 0.13), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -6 }));
    this.runes.position.set(ARENA.x, 0.17, ARENA.z);
    this.scene.add(this.runes);
    this.runeK = 0.18;
    this.duelOn = false;
    // the fog wall in the gateway: you walk through it into the ring; during the duel it holds
    const fh = (this.gateApex || 9.5) + 0.2;
    this.fogWall = makeFogWall(8.6, fh);
    this.fogWall.position.set(0, heightAt(0, ARENA.gateZ) + fh / 2, ARENA.gateZ);
    this.scene.add(this.fogWall);
    this.gateClosed = false;
    // grass tufts on the valley floor (off the road)
    this.grass = this.makeGrass(2000);
    this.scene.add(this.grass);
    // light shafts slanting through the ruins and the aqueduct
    this.shafts = [];
    for (const [dx, z, w, h] of [[-2, -66, 3, 16], [3, -77, 2.4, 14], [-4, -38, 3.5, 18]]) {
      const s = lightShaft(w, h, 0.05);
      s.position.set(pathX(z) + dx, h * 0.42, z);
      s.rotation.set(0, -0.5, 0.42);
      this.scene.add(s);
      this.shafts.push(s);
    }
  }

  makeGrass(n) {
    const r = seeded(11);
    // a tuft: three crossed blades, dark at the root
    const blade = new THREE.BufferGeometry();
    const pos = [], col = [];
    for (let k = 0; k < 3; k++) {
      // a soft blade: wide at the root, a rounded tip (two triangles), so a tuft reads as grass, not thorns
      const a = (k / 3) * Math.PI, c = Math.cos(a), s = Math.sin(a), w = 0.16, w2 = 0.07, h = 0.26, lean = 0.06;
      pos.push(-c * w, 0, -s * w, c * w, 0, s * w, c * w2 + lean, h * 0.75, s * w2,
        -c * w, 0, -s * w, c * w2 + lean, h * 0.75, s * w2, -c * w2 + lean, h, -s * w2);
      col.push(0.7, 0.75, 0.6, 0.7, 0.75, 0.6, 1.25, 1.25, 1.05, 0.7, 0.75, 0.6, 1.25, 1.25, 1.05, 1.3, 1.3, 1.1);
    }
    blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    blade.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    // normals straight up: tufts light like the ground they stand on (not dark when the sun is behind them)
    blade.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill([0, 1, 0]).flat(), 3));
    const im = new THREE.InstancedMesh(blade, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 }), n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    let k = 0;
    for (let tries = 0; k < n && tries < n * 4; tries++) {
      const z = 6 - r() * 102, hw = halfWidth(z), x = pathX(z) + (r() * 2 - 1) * hw;
      if (Math.abs(x - pathX(z)) < 2.1 || Math.abs(z - STREAM.z) < STREAM.w + 0.6 || outside(x, z) > -0.3) continue;
      if (this.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.2)) continue;
      e.set(0, r() * 6, 0); q.setFromEuler(e);
      const s = 0.6 + r() * 0.6;
      sc.set(s, s * (0.7 + r() * 0.6), s);
      m4.compose(v.set(x, heightAt(x, z) - 0.02, z), q, sc);
      im.setMatrixAt(k, m4);
      im.setColorAt(k, c.setHex([0x6a8a4c, 0x7a9050, 0x8a9256, 0x5f7f4a][Math.floor(r() * 4)]));
      k++;
    }
    im.count = k;
    im.receiveShadow = true;
    return im;
  }

  setShrineLit(id, lit) {
    const s = this.shrines.find((q) => q.id === id);
    if (!s) return;
    s.lit = lit;
    s.fire.visible = lit; s.embers.visible = lit; s.pool.visible = lit;
    s.glowBed.material = toon(0x3a1a10, { emissive: 0xff4010, glow: lit ? 2 : 0.5 });
  }

  /** The duel: the braziers flare up and the runes glow. */
  setDuel(on) { this.duelOn = on; for (const b of this.braziers) { b.fire.visible = on; b.pool.visible = on; } }
  /** The fog wall: there while the rival waits (gone once he has yielded). */
  setFogWall(on) { this.fogWall.visible = on; }
  setGate(closed) { this.gateClosed = closed; }
  setQuality(q) { this.grass.visible = q !== 'low'; for (const s of this.shafts) s.visible = q !== 'low'; }

  update(dt) {
    this.t += dt;
    const t = this.t;
    for (const f of this.fires) {
      if (!f.visible) continue;
      for (const tg of f.userData.tongues) {
        const k = 0.75 + 0.35 * Math.sin(t * 11 + tg.userData.ph) + 0.15 * Math.sin(t * 23 + tg.userData.ph * 2);
        tg.scale.set(1, k, 1);
        tg.position.y = 0.3 * k;
        tg.rotation.z = Math.sin(t * 5 + tg.userData.ph) * 0.15;
      }
    }
    for (const s of this.shrines) {
      if (!s.lit) continue;
      const p = s.embers.geometry.attributes.position, a = p.array;
      for (let i = 0; i < a.length; i += 3) {
        a[i + 1] += dt * (0.6 + (i % 7) * 0.08);
        a[i] += Math.sin(t * 2 + i) * dt * 0.15;
        if (a[i + 1] > 3.2) { a[i + 1] = 0.3; a[i] = (Math.random() - 0.5) * 0.8; a[i + 2] = (Math.random() - 0.5) * 0.8; }
      }
      p.needsUpdate = true;
      s.pool.material.opacity = 0.5 + Math.sin(t * 9) * 0.04 + Math.sin(t * 17) * 0.03;
    }
    // the runes: faint until the duel, then bright and pulsing
    this.runeK += ((this.duelOn ? 1 : 0.18) - this.runeK) * Math.min(1, dt * 2);
    const pulse = this.duelOn ? 1.6 + Math.sin(t * 3) * 0.25 : 1;
    this.runes.material.color.setRGB(0.5 * this.runeK * pulse, 0.45 * this.runeK * pulse, 0.75 * this.runeK * pulse);
    this.runes.rotation.y += dt * 0.05;
    if (this.fogWall.visible) {
      this.fogWall.material.uniforms.t.value = t;
      this.fogWall.material.uniforms.strength.value = this.gateClosed ? 1.5 : 1;
    }
    const sp = this.spire.userData;
    sp.ring.rotation.z += dt * 0.15;
    sp.orb.position.y = sp.top + Math.sin(t * 0.6) * 0.8;
    this.water.position.x = pathX(STREAM.z) + Math.sin(t * 0.5) * 0.15;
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
    // the fog wall holds during the duel (anyone at the gate is pushed back inside)
    if (this.gateClosed && p.z < ARENA.gateZ + 0.6 && p.z > ARENA.gateZ - r - 0.2) p.z = ARENA.gateZ - r - 0.2;
  }
}

export { sharedGeo };
