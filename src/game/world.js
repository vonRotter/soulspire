import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { toon, sharedGeo } from '../core/palette.js';
import { column, archway, ruinWall, rubble, cliffRock, pine, oldTree, brazier, banner, tower, soulspire, bookshelf, lectern, paperLantern, shrineNook, mesh, AG, STONE, STONE_D, STONE_L, MOSS, IRON } from './arch.js';
import { lightPool, lightShaft, makeFogWall, flagstoneTex, runeTex, softDot } from './look.js';
import { heightAt, outside, groundAt, gridHeights, regionAt, setShortcutOpen, noise, smooth, GRID, SHAPES, inArena, inRead } from './terrain.js';
import { SHRINES, ARENA, READ, LIB, LIB_O, libXZ, ruinsXZ, RUINS_YAW, SPIRE, HUB, STREAM, POOLS, PITS, DECKS, SHORTCUTS, SECRETS, WELLS, ALTARS, SIGNS, SUMMIT, WALK } from './layout.js';
import { buildTerraces, amberTree } from './terraces.js';
import { buildTower, updateTower } from './tower.js';
import { inTower, floorAt, indoors, towerCamBlocked, WALL } from './towermap.js';

// The world: one connected map round the hub (the landing in the Hollow Vale, the Soulspire on its crag in the
// middle), with three regions you can take in any order (layout.js says where everything is, terrain.js how the
// ground lies). Static things are merged per 32 m tile, one mesh per kind of material, and only the tiles near the
// camera are drawn; fires, fog walls, gates and the like are live, and also only drawn when near.

export { heightAt, outside, inWater, inArena, inRead, inLibrary, regionAt } from './terrain.js';
export { SHRINES, ARENA, LIB, READ, SPIRE } from './layout.js';
/** The stream across the ruins' valley (its bed is shallow; you walk through it). */
export { STREAM };
/** (Kept for older callers: the old valley's path. The world no longer has one road.) */
export const pathX = () => 0;

/** Where you sit to rest at a shrine (d from the fire, on its open side), and the way you face (the fire). */
export function shrineSeat(s, d = 1.5) {
  const l = Math.hypot(s.ox, s.oz);
  return { x: s.x + (s.ox / l) * d, z: s.z + (s.oz / l) * d, face: Math.atan2(-s.ox, -s.oz) };
}

const TILE = 32, DRAW = 135, LIVE_DRAW = 115;
const RIVAL_COLORS = { morrow: 0x9cffb0, quill: 0xdfe8ff, third: 0xffb050 };
const RY = 2.5; // the ring's floor

function seeded(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
/** Drawn: it and every group it is in are visible. */
function shown(o) { for (; o; o = o.parent) if (!o.visible) return false; return true; }

/** Merge a group's meshes into as few meshes as possible: materials that differ only in colour share one mesh with
 * the colours in its vertices (the static scenery). */
const bakeMats = new Map();
function bakeMaterial(m) {
  const key = [m.roughness, m.metalness, m.flatShading, m.side, m.emissive.getHex(), m.emissiveIntensity, m.transparent, m.opacity, m.fog].join('|');
  let v = bakeMats.get(key);
  if (!v) {
    v = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: m.roughness, metalness: m.metalness, flatShading: m.flatShading, side: m.side, emissive: m.emissive, emissiveIntensity: m.emissiveIntensity, transparent: m.transparent, opacity: m.opacity, fog: m.fog });
    if (m.transparent) v.depthWrite = m.depthWrite;
    bakeMats.set(key, v);
  }
  return [key, v];
}
function bake(root) {
  root.updateMatrixWorld(true);
  const groups = new Map(), loose = [];
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (!o.material.isMeshStandardMaterial || o.material.map || o.material.vertexColors) { loose.push(o); return; }
    const [mk, mat] = bakeMaterial(o.material), k = mk + (o.castShadow ? '|c' : '');
    if (!groups.has(k)) groups.set(k, { mat, cast: o.castShadow, geos: [] });
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone());
    for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
    g.applyMatrix4(o.matrixWorld);
    const c = o.material.color, n = g.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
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
  for (const o of loose) { o.updateMatrixWorld(true); const m = o.clone(); o.matrixWorld.decompose(m.position, m.quaternion, m.scale); out.add(m); }
  return out;
}

/** One mesh per material for a built group that is drawn from everywhere (the spire): its parts named in keep
 * (in userData, animated) stay as they are. */
function mergeByMaterial(root, keep = []) {
  root.updateMatrixWorld(true);
  const kept = new Set(keep.map((k) => root.userData[k])), byMat = new Map();
  for (const o of [...root.children]) {
    if (!o.isMesh || kept.has(o)) continue;
    const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    for (const n of Object.keys(g.attributes)) if (n !== 'position' && n !== 'normal') g.deleteAttribute(n);
    g.applyMatrix4(o.matrix);
    if (!byMat.has(o.material)) byMat.set(o.material, []);
    byMat.get(o.material).push(g);
    root.remove(o);
  }
  for (const [mat, geos] of byMat) { const m = new THREE.Mesh(mergeGeometries(geos, false), mat); root.add(m); }
  return root;
}

/** A fire: a few glowing tongues of flame that flicker (shrines, braziers). */
function makeFire(s = 1, cols = [[0xff7a2a, 3.2], [0xffb04a, 3.6], [0xffe0a0, 4]]) {
  const g = new THREE.Group();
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
/** A clump of reeds (thin blades, a few brown heads). */
function reeds(r) {
  const g = new THREE.Group(), m = toon(0x5a6a38, { flat: true }), head = toon(0x5a4030, { flat: true });
  for (let i = 0; i < 7; i++) {
    const h = 1 + Math.round(r() * 4) * 0.2, x = (r() - 0.5) * 0.9, z = (r() - 0.5) * 0.9;
    const b = mesh(AG.cone(0.05, h, 3), m, x, h / 2, z, false);
    b.rotation.set((r() - 0.5) * 0.3, 0, (r() - 0.5) * 0.3);
    g.add(b);
    if (i % 3 === 0) g.add(mesh(AG.cyl(0.05, 0.05, 0.24, 4), head, x, h * 0.85, z, false));
  }
  return g;
}
function makeEmbers(n, spread) {
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) pos.set([(Math.random() - 0.5) * spread, Math.random() * 3, (Math.random() - 0.5) * spread], i * 3);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.09, map: softDot(), color: 0xffa040, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
}

const waterMat = () => new THREE.MeshStandardMaterial({ color: 0x24363e, roughness: 0.08, metalness: 0.4, transparent: true, opacity: 0.88 });
const pondMat = () => new THREE.MeshStandardMaterial({ color: 0x4a7a84, emissive: 0x0c2428, roughness: 0.12, metalness: 0.25, transparent: true, opacity: 0.72 });

// ---- the ground's colours (linear), by region and by what the ground is ----
const PAL = {
  grass: [0x2f3d2b, 0x3d5034, 0x46593a], road: [0x6b5d4d, 0x625646], paving: [0x6a6570, 0x5e5a64], verge: 0x4e5140,
  stone: [0x5c5866, 0x55515f], flag: 0x3c3a42, meadow: [0x5e5426, 0x6e5e2c, 0x5a4f2a], meadowRoad: [0x7a6448, 0x6c5840], wood: 0x4a3a2a,
  cliff: { hub: [0x3f4c38, 0x504b56, 0x45414c], ruins: [0x3f4c38, 0x504b56, 0x45414c], library: [0x3a4a44, 0x4a4c58, 0x40424e], terraces: [0x5a5230, 0x6a4c40, 0x5c4338] },
  mud: 0x2a3332, gorge: 0x4a3c36, trail: [0x5a5040, 0x52493a],
};
/** Worn trails across the hub (painted on the grass). */
const TRAILS = [
  [[6, 46], [2, 34], [0, 26]], [[-50, 3], [-36, 4], [-30, -4], [-26, -24], [-20, -48]], [[52, 3], [38, 4], [30, -8], [24, -30], [20, -50]], [[-47, -21], [-30, -10]], [[54, 19], [36, 12]],
];
const ring = (r, n = 48) => Array.from({ length: n + 1 }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r]);
TRAILS.push(ring(26));
function trailDist(x, z) {
  let d = 99;
  for (const t of TRAILS) for (let i = 0; i < t.length - 1; i++) {
    const [ax, az] = t[i], [bx, bz] = t[i + 1], dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz;
    const u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2));
    d = Math.min(d, Math.hypot(x - ax - dx * u, z - az - dz * u));
  }
  return d;
}
const ev = { d: 0, h: 0, w: 0 };
function groundColor(x, z, h, gi, out) {
  const s = gi.shape, o = gi.o, reg = s?.region || 'hub';
  const n = noise(x * 3, z * 3), n2 = noise(x * 0.9 + 4, z * 0.9), pick = (a) => a[n > 0.3 ? 0 : n > -0.2 ? 1 : 2] ?? a[0];
  if (o > 0.35) {
    if (gi.pit < 1.5 && h < gi.f - 0.4) return out.setHex(gi.pitShape?.water !== undefined && h < (gi.pitShape.water ?? -99) + 1.2 ? PAL.mud : reg === 'terraces' ? PAL.gorge : PAL.mud);
    const c = PAL.cliff[reg];
    return out.setHex(n > 0.45 && o < 6 ? c[0] : o > 5 ? c[2] : c[1]);
  }
  const g = s.ground;
  if (g === 'flag') return out.setHex(PAL.flag);
  if (g === 'stone') return out.setHex(h < -0.25 ? PAL.mud : n > 0.3 ? PAL.stone[0] : PAL.stone[1]);
  if (s.kind === 'path' && !s.open && (g === 'road' || g === 'grass' || g === 'meadow')) {
    s.ev(x, z, ev);
    const perp = ev.w + ev.d;
    if (perp < 1.7 || (g === 'road' && ev.w < 3)) {
      if (g === 'meadow') return out.setHex(n > 0.1 ? PAL.meadowRoad[0] : PAL.meadowRoad[1]);
      return out.setHex(s.paved ? (n > 0.2 ? PAL.paving[0] : PAL.paving[1]) : n > 0.1 ? PAL.road[0] : PAL.road[1]);
    }
    if (perp < 2.3 && g !== 'meadow') return out.setHex(PAL.verge);
  }
  if (reg === 'hub' && trailDist(x, z) < 1.3) return out.setHex(n > 0.1 ? PAL.trail[0] : PAL.trail[1]);
  if (g === 'meadow') return out.setHex(n2 > 0.5 ? PAL.meadow[2] : n > 0.3 ? PAL.meadow[0] : PAL.meadow[1]);
  if (Math.abs(z - STREAM.z) < STREAM.w + 0.6 && x > STREAM.x0 && x < STREAM.x1) return out.setHex(0x4f574a);
  return out.setHex(n2 > 0.5 ? PAL.grass[0] : n > 0.3 ? PAL.grass[1] : PAL.grass[2]);
}

export class World {
  constructor(scene) {
    this.scene = scene;
    this.obstacles = []; // circles { x, z, r }
    this.camBlocks = []; // circles the camera keeps out of (outside the walkable space, e.g. the colonnade)
    this.doors = []; // lines that hold while closed: gates, bars, fog walls
    this.rand = seeded(7);
    this.tiles = new Map(); // static scenery per tile (merged), drawn when near
    this.live = []; // live things, drawn when near: { obj, x, z, r }
    this.anim = []; // things that move each frame: (dt, t) => void, only while visible
    this.buildGround();
    this.buildEdges();
    this.buildHub();
    this.buildRuins();
    this.buildLibrary();
    buildTerraces(this);
    buildTower(this);
    this.buildSites();
    this.bakeTiles();
    this.buildLive();
    this.cull(0, 30, true);
  }

  // ---------- placing ----------

  tileKey(x, z) { return `${Math.floor((x - GRID.x0) / TILE)},${Math.floor((z - GRID.z0) / TILE)}`; }
  tile(x, z) {
    const k = this.tileKey(x, z);
    let t = this.tiles.get(k);
    if (!t) { const [i, j] = k.split(',').map(Number); t = { g: new THREE.Group(), x0: GRID.x0 + i * TILE, z0: GRID.z0 + j * TILE, objs: [] }; this.tiles.set(k, t); }
    return t;
  }
  put(obj, x, z, rot = 0, y = null) { obj.position.set(x, y ?? heightAt(x, z), z); obj.rotation.y = rot; this.tile(x, z).g.add(obj); return obj; }
  /** In the ruins' frame (the old valley's coordinates): see layout.ruinsXZ. */
  rput(obj, lx, lz, rot = 0, y = null) { const [x, z] = ruinsXZ(lx, lz); return this.put(obj, x, z, rot + RUINS_YAW, y); }
  rblock(lx, lz, r) { const [x, z] = ruinsXZ(lx, lz); this.block(x, z, r); }
  rblockLine(x0, z0, x1, z1, r) { this.blockLine(...ruinsXZ(x0, z0), ...ruinsXZ(x1, z1), r); }
  /** In the library's frame (its old coordinates). */
  lput(obj, lx, lz, rot = 0, y = null) { const [x, z] = libXZ(lx, lz); return this.put(obj, x, z, rot, y); }
  lblock(lx, lz, r) { const [x, z] = libXZ(lx, lz); this.block(x, z, r); }
  /** low: you walk round it, but the camera looks over it (a shrine's fire). */
  block(x, z, r, low = false) { this.obstacles.push(low ? { x, z, r, low } : { x, z, r }); }
  /** Obstacles along a line (a wall or a fallen column) from (x0,z0) to (x1,z1). */
  blockLine(x0, z0, x1, z1, r) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / (r * 1.4)));
    for (let i = 0; i <= n; i++) this.block(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, r);
  }
  /** A live thing (it moves or changes): in the scene, drawn only when near. */
  addLive(obj, x, z, r = 4) { const h = new THREE.Group(); h.add(obj); this.scene.add(h); this.live.push({ obj: h, x, z, r, on: true }); return obj; }

  /** Whether the camera would sit in or behind solid scenery here (the camera stays in front of it). */
  camBlocked(x, z) {
    if (inTower(x)) return towerCamBlocked(x, z, this.indoors !== false);
    if (outside(x, z) > 0.6) return true;
    for (const o of this.camBlocks) if (Math.hypot(o.x - x, o.z - z) < o.r + 0.45) return true;
    for (const o of this.obstacles) if (o.r >= 0.5 && !o.low && Math.hypot(o.x - x, o.z - z) < o.r + 0.3) return true;
    return false;
  }

  /** Is the straight line from (x,y,z) to (tx,ty,tz) free of the scenery as drawn (its first `max` metres)? A ray
   * against the baked tiles: for a rare question (the first look from a shrine), not for every frame. */
  seen(x, y, z, tx, ty, tz, max = 1e9) {
    const from = new THREE.Vector3(x, y, z), dir = new THREE.Vector3(tx - x, ty - y, tz - z), L = dir.length();
    const ray = (this.ray ??= new THREE.Raycaster());
    ray.set(from, dir.divideScalar(L)); ray.far = Math.min(L, max);
    for (const t of this.tiles.values()) {
      if (Math.max(t.x0 - x, x - t.x0 - TILE, t.z0 - z, z - t.z0 - TILE) > 24) continue;
      if (ray.intersectObject(t.g, true).length) return false;
    }
    return true;
  }

  /** The wizard is at (x, z): in the tower, the vale lies under the floor (and the far ridges round it), and the
   * outside of the spire is not drawn (you are in it). */
  setTowerView(x, z) {
    const f = inTower(x) ? floorAt(x) : null;
    this.indoors = f ? indoors(x, z) : true;
    if (f === this.towerFloor) return;
    this.towerFloor = f;
    this.spire.visible = !f;
    this.ridges.position.set(f ? f.cx : 0, 0, f ? f.cz : 0); this.ridges.scale.y = f ? 0.55 : 1; // (lower, from up here)
    if (f) { this.vale ??= this.makeVale(); this.vale.position.set(f.cx, 0, f.cz); this.vale.shaft.visible = !f.crown; this.vale.shaft.scale.y = Math.max(0.5, f.y - 13.5); }
    if (this.vale) this.vale.visible = !!f;
    this.lastCull = null;
  }

  /** The vale from above, for the tower's windows and stairs: one small mesh cut from the ground's own heights and
   * colours (a point every 6 m), a scatter of trees, and what you would know from up there: the landing's fire, the
   * library's lit roofs, the ring, the standing stones, a thin light over each region. */
  makeVale() {
    const g = new THREE.Group(), S = 6, nx = Math.floor((GRID.x1 - GRID.x0) / S) + 1, nz = Math.floor((GRID.z1 - GRID.z0) / S) + 1;
    const pos = new Float32Array(nx * nz * 3), col = new Float32Array(nx * nz * 3), idx = [], c = new THREE.Color(), gi = {};
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const k = (j * nx + i) * 3, x = GRID.x0 + i * S, z = GRID.z0 + j * S, h0 = groundAt(x, z, gi), near = Math.min(1, Math.max(0, (Math.hypot(x, z) - 20) / 16)), h = Math.min(h0, 0.4 + (h0 - 0.4) * near); // (no crag inside the tower)
      pos.set([x, h - (i === 0 || j === 0 || i === nx - 1 || j === nz - 1 ? 14 : 0), z], k);
      groundColor(x, z, h0, gi, c);
      const hsl = {}; c.getHSL(hsl); c.setHSL(hsl.h, Math.min(1, hsl.s * 1.35), Math.min(0.6, hsl.l * 2));
      col.set([c.r, c.g, c.b], k);
      if (i < nx - 1 && j < nz - 1) { const a = j * nx + i, b = a + nx; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })));
    // trees: small cones along the edges of the ways
    const r = seeded(91), spots = [];
    for (let k = 0; k < 6000 && spots.length < 420; k++) {
      const x = GRID.x0 + r() * (GRID.x1 - GRID.x0), z = GRID.z0 + r() * (GRID.z1 - GRID.z0), o = outside(x, z, true);
      if (o > 0.6 && o < 9 && Math.hypot(x, z) > 34 && regionAt(x, z) !== 'library') spots.push([x, z]);
    }
    const trees = new THREE.InstancedMesh(new THREE.ConeGeometry(2.1, 7, 5).translate(0, 3.5, 0), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, flatShading: true }), spots.length), m4 = new THREE.Matrix4();
    spots.forEach(([x, z], i) => {
      const s = 0.7 + r() * 0.7; m4.makeScale(s, s, s).setPosition(x, groundAt(x, z), z); trees.setMatrixAt(i, m4);
      trees.setColorAt(i, c.setHex(regionAt(x, z) === 'terraces' ? (r() < 0.5 ? 0xc07028 : 0xa8622a) : r() < 0.5 ? 0x3c5a40 : 0x48684a));
    });
    g.add(trees);
    // buildings and marks, merged
    const parts = new THREE.Group(), stone = toon(0x9a94a8, { flat: true }), roof = toon(0x4a5470, { flat: true }), lit = toon(0xffc070, { emissive: 0xffa850, glow: 1.6, fog: false });
    const box = (w, h, d, x, y, z, m, ry = 0) => { const b = mesh(AG.box(w, h, d), m, x, y, z, false); b.rotation.y = ry; parts.add(b); };
    box(24, 9, 30, LIB.x, 4, (LIB.z0 + LIB.z1) / 2, stone); box(22, 2, 28, LIB.x, 9, (LIB.z0 + LIB.z1) / 2, roof);
    parts.add(mesh(AG.cyl(10, 11, 11, 10), stone, READ.x, 5, READ.z, false), mesh(AG.cone(11, 7, 10), roof, READ.x, 14, READ.z, false));
    for (let i = 0; i < 5; i++) box(1.6, 3, 0.6, LIB.x - 8 + i * 4, 5, LIB.z0 + 0.4, lit);
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; box(1.6, 7, 1.6, ARENA.x + Math.sin(a) * 14, RY + 3, ARENA.z + Math.cos(a) * 14, stone); box(1.8, 6, 1.2, SUMMIT.x + Math.sin(a) * 11, 17, SUMMIT.z + Math.cos(a) * 11, stone, a); }
    for (const x of [-62, -49, -36, -23]) box(2.4, 13, 2.4, x, 6, -88, stone); box(42, 1.6, 2.8, -42, 13.4, -88, stone);
    { const s = SHRINES[0]; parts.add(mesh(AG.ico(1.1, 1), lit, s.x, 1.5, s.z, false)); }
    g.add(bake(parts));
    for (const [id, x, z, y] of [['morrow', ARENA.x, ARENA.z, 0], ['quill', READ.x, READ.z, 8], ['third', SUMMIT.x, SUMMIT.z, 12]]) {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 2.6, 90, 10, 1, true), new THREE.MeshBasicMaterial({ color: RIVAL_COLORS[id], transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
      b.position.set(x, y + 45, z); g.add(b);
    }
    // the tower below the floor you are on
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(WALL, WALL + 1.6, 1, 24, 1, true).translate(0, 0.5, 0), toon(0x4c4658, { flat: true, rough: 0.95 }));
    g.add(shaft); g.shaft = shaft;
    this.scene.add(g);
    return g;
  }

  bakeTiles() {
    for (const t of this.tiles.values()) {
      const b = bake(t.g);
      t.g.clear();
      t.g = b;
      this.scene.add(b);
    }
  }

  /** Draw only what is near the camera: the ground's and the scenery's tiles, and the live things. */
  cull(cx, cz, force = false, range = DRAW) {
    if (!force && range === this.lastRange && this.lastCull && Math.hypot(cx - this.lastCull[0], cz - this.lastCull[1]) < 3) return;
    this.lastCull = [cx, cz]; this.lastRange = range;
    const near = (x0, z0, x1, z1, d) => Math.hypot(Math.max(x0 - cx, 0, cx - x1), Math.max(z0 - cz, 0, cz - z1)) < d;
    for (const t of this.tiles.values()) t.g.visible = near(t.x0, t.z0, t.x0 + TILE, t.z0 + TILE, range);
    for (const g of this.groundTiles) g.m.visible = near(g.x0, g.z0, g.x1, g.z1, range);
    const live = Math.min(LIVE_DRAW, range);
    for (const l of this.live) l.on = l.obj.visible = Math.hypot(l.x - cx, l.z - cz) < live + l.r;
  }

  // ---------- the ground ----------

  buildGround() {
    const { h, nx, nz } = gridHeights(), st = GRID.step, gi = { o: 0, shape: null, f: 0, pit: 99, pitShape: null }, c = new THREE.Color();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.97 });
    this.groundTiles = [];
    const per = Math.round(TILE / st);
    for (let tj = 0; tj < nz - 1; tj += per) for (let ti = 0; ti < nx - 1; ti += per) {
      const ni = Math.min(per, nx - 1 - ti), nj = Math.min(per, nz - 1 - tj);
      const pos = new Float32Array((ni + 1) * (nj + 1) * 3), nor = new Float32Array(pos.length), col = new Float32Array(pos.length);
      let k = 0;
      for (let j = 0; j <= nj; j++) for (let i = 0; i <= ni; i++) {
        const gi0 = ti + i, gj = tj + j, x = GRID.x0 + gi0 * st, z = GRID.z0 + gj * st, y = h[gj * nx + gi0];
        pos.set([x, y, z], k * 3);
        const hl = h[gj * nx + Math.max(0, gi0 - 1)], hr = h[gj * nx + Math.min(nx - 1, gi0 + 1)], hu = h[Math.max(0, gj - 1) * nx + gi0], hd = h[Math.min(nz - 1, gj + 1) * nx + gi0];
        const v = new THREE.Vector3(hl - hr, 2 * st, hu - hd).normalize();
        nor.set([v.x, v.y, v.z], k * 3);
        groundAt(x, z, gi);
        groundColor(x, z, y, gi, c);
        col.set([c.r, c.g, c.b], k * 3);
        k++;
      }
      const idx = [];
      for (let j = 0; j < nj; j++) for (let i = 0; i < ni; i++) {
        const a = j * (ni + 1) + i, b = (j + 1) * (ni + 1) + i, cc = b + 1, d = a + 1;
        idx.push(a, b, d, b, cc, d);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
      geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
      geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
      geo.setIndex(idx);
      geo.computeBoundingSphere();
      const m = new THREE.Mesh(geo, mat);
      m.receiveShadow = true;
      this.scene.add(m);
      this.groundTiles.push({ m, x0: GRID.x0 + ti * st, z0: GRID.z0 + tj * st, x1: GRID.x0 + (ti + ni) * st, z1: GRID.z0 + (tj + nj) * st });
    }
    // water: the stream, the pits' water, the library's standing water and the flooded quarter's
    const wm = waterMat(), pm = pondMat();
    const plane = (w, d, m, x, y, z, rot = 0) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d), m); p.rotation.set(-Math.PI / 2, 0, rot); p.position.set(x, y, z); p.receiveShadow = true; this.addLive(p, x, z, Math.max(w, d) / 2); return p; };
    {
      const cx = (STREAM.x0 + STREAM.x1) / 2, y = heightAt(cx, STREAM.z + STREAM.w + 0.6) - 0.32;
      this.water = plane(STREAM.x1 - STREAM.x0 + 8, STREAM.w * 2, wm, cx, y, STREAM.z);
      this.waterX = cx;
    }
    for (const p of PITS) {
      if (p.water === undefined) continue;
      if (p.kind === 'disc') { const m = new THREE.Mesh(new THREE.CircleGeometry(p.r + 1.5, 32).rotateX(-Math.PI / 2), p.id === 't-pool' ? pm : wm); m.position.set(p.x, p.water, p.z); this.addLive(m, p.x, p.z, p.r); }
      else {
        for (let i = 0; i < p.pts.length - 1; i++) { // a plane along each leg
          const a = p.pts[i], b = p.pts[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]) + 4;
          plane(p.w * 2 + 3, len, wm, (a[0] + b[0]) / 2, p.water, (a[1] + b[1]) / 2, Math.atan2(b[0] - a[0], b[1] - a[1]));
        }
      }
    }
    plane(LIB.hw * 2 + 1, LIB.z0 - LIB.z1 + 1, pm, LIB.x, LIB.water, (LIB.z0 + LIB.z1) / 2);
    { const q = WALK.find((s) => s.id === 'l-quarter'); const m = new THREE.Mesh(new THREE.CircleGeometry(q.r + 0.5, 40).rotateX(-Math.PI / 2), pm); m.position.set(q.x, LIB.water, q.z); this.addLive(m, q.x, q.z, q.r); }
    // the arenas' flagstones: Morrow's ring, Quill's reading hall, the summit's circle
    for (const [x, z, r, y, col] of [[ARENA.x, ARENA.z, ARENA.r + 0.4, RY + 0.005, 0xffffff], [READ.x, READ.z, READ.r + 0.4, 0.155, 0xb8c0d8], [SUMMIT.x, SUMMIT.z, SUMMIT.r + 0.3, 14.005, 0xe0c8a8]]) {
      const f = new THREE.Mesh(new THREE.CircleGeometry(r, 72).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: flagstoneTex(), color: col, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }));
      f.position.set(x, y, z);
      f.receiveShadow = true;
      this.addLive(f, x, z, r);
    }
  }

  /** Along every edge of the walkable space: rocks (the cliffs' faces) and trees, by region. */
  buildEdges() {
    const r = seeded(13), skip = [[HUB.x, HUB.z, HUB.crag + 3], [ARENA.x, ARENA.z, ARENA.r + 4], [READ.x, READ.z, READ.r + 4], [SUMMIT.x, SUMMIT.z, SUMMIT.r + 3], ...SHORTCUTS.map((s) => [s.use.x, s.use.z, 6]), [LIB.x, (LIB.z0 + LIB.z1) / 2, 18]];
    const rockCol = { hub: [0x4f4b58, 0x46424f, 0x3e3a46], ruins: [0x4f4b58, 0x46424f, 0x3e3a46], library: [0x433f4c, 0x3f4652, 0x3a3e4a], terraces: [0x6a4c40, 0x5c4036, 0x744f3a] };
    for (let z = GRID.z0 + 2; z < GRID.z1 - 2; z += 3.3) for (let x = GRID.x0 + 2; x < GRID.x1 - 2; x += 3.3) {
      const jx = x + (r() - 0.5) * 2.6, jz = z + (r() - 0.5) * 2.6, roll = r(), roll2 = r(), w0 = r(), h0 = r();
      const o = outside(jx, jz, true);
      if (o < 0.9 || o > 15) continue;
      if (skip.some(([sx, sz, sr]) => Math.hypot(jx - sx, jz - sz) < sr)) continue;
      const gi = {}; groundAt(jx, jz, gi);
      if (gi.pit < 2.5) continue; // the banks of water and gorges stay open
      const reg = gi.shape?.region || 'hub', cols = rockCol[reg];
      if (gi.shape?.fall && o < 20) { if (o > 3 && roll < 0.08) this.put(rubble(3, r, 0.8), jx, jz, r() * 3); continue; } // a lookout's view stays open
      if (o < 2.2) {
        // trees just outside the edge (their branches reach over)
        if (reg === 'library' || roll > 0.3) continue;
        if (reg === 'terraces') this.put(amberTree(0.9 + roll2 * 0.5, r), jx, jz, r() * 6);
        else this.put(pine(0.9 + roll2 * 0.6, r), jx, jz, r() * 6, heightAt(jx, jz) - 0.2);
      } else if (o < 5.5) {
        if (roll > 0.5) continue;
        const w = Math.min(4.2, (o - 0.3) / 0.9) * (0.75 + w0 * 0.25), hh = 5 + h0 * 7;
        this.put(cliffRock(w, hh, r, cols[Math.floor(roll2 * 2)]), jx, jz, 0, heightAt(jx, jz) - 1.5);
      } else if (o > 7 && roll < 0.16) {
        this.put(cliffRock(5 + w0 * 3.5, 10 + h0 * 10, r, cols[2]), jx, jz, 0, heightAt(jx, jz) - 3);
      } else if (o > 6 && roll < 0.3 && reg !== 'library') {
        if (reg === 'terraces') this.put(amberTree(1.1 + roll2 * 0.6, r), jx, jz, r() * 6, heightAt(jx, jz) - 0.3);
        else this.put(pine(1.2 + roll2 * 0.8, r), jx, jz, r() * 6, heightAt(jx, jz) - 0.3);
      }
    }
    // far ridges round the world, beyond the cliffs (dark shapes in the haze)
    const ridge = new THREE.MeshBasicMaterial({ color: 0x4a3f4f, fog: false }), ridge2 = new THREE.MeshBasicMaterial({ color: 0x3a3242, fog: false });
    this.ridges = new THREE.Group();
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2, rr = 400 + r() * 70, x = -20 + Math.cos(a) * rr, z = -70 + Math.sin(a) * rr * 0.72;
      const c = new THREE.Mesh(AG.dod(1), i % 2 ? ridge : ridge2);
      c.scale.set(50 + r() * 50, 60 + r() * 70, 50 + r() * 50);
      c.rotation.set(r() * 0.3, r() * 6, r() * 0.3);
      c.position.set(x, -12, z);
      this.ridges.add(c);
    }
    this.scene.add(this.ridges);
  }

  // ---------- the hub ----------

  buildHub() {
    const r = seeded(21);
    // the Soulspire on its crag in the middle (live: its crown turns; seen from everywhere, so never culled)
    this.spire = mergeByMaterial(soulspire(seeded(5), { crag: false, near: 2 }), ['orb', 'ring']);
    this.spire.scale.setScalar(SPIRE.scale);
    this.spire.position.set(SPIRE.x, SPIRE.base - 8 * SPIRE.scale, SPIRE.z);
    this.scene.add(this.spire);
    this.block(SPIRE.x, SPIRE.z, 9 * SPIRE.scale + 0.4);
    // the crag: rocks round the tower's foot, open to the south where the stair climbs
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2 + r() * 0.2;
      if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.42) continue;
      const rr = 13.5 + r() * 2.2, x = SPIRE.x + Math.cos(a) * rr, z = SPIRE.z + Math.sin(a) * rr;
      const rock = cliffRock(3.2 + r() * 1.8, 6 + r() * 7, r, r() < 0.5 ? 0x46424f : 0x3e3a46);
      rock.traverse((o) => { o.castShadow = false; }); // (the low sun would put the whole landing in their shade)
      this.put(rock, x, z, 0, heightAt(x, z) - 1.8);
    }
    // the sealed door: a deep pointed arch on the tower's face, the doors shut, three seals across them
    {
      const z = SPIRE.door.z + 0.2, y = SPIRE.base;
      const arch = archway(3.4, 4.2, 1.6, { pier: 1.0, rand: r, color: 0x5a5466 });
      this.put(arch, SPIRE.door.x, z, 0, y);
      // two leaves on hinges at the arch's sides: they swing in when the three seals are broken (setSpireOpen)
      const doors = new THREE.Group();
      this.spireLeaves = [-1, 1].map((sx) => {
        const pivot = new THREE.Group();
        pivot.position.set(sx * 1.7, 0, 0);
        pivot.add(mesh(AG.box(1.7, 5.6, 0.3), toon(0x2a2430, { flat: true }), -sx * 0.85, 2.8, 0));
        for (const yy of [1.2, 3.0, 4.6]) pivot.add(mesh(AG.box(1.5, 0.14, 0.1), toon(IRON, { metal: 0.6, rough: 0.5 }), -sx * 0.85, yy, 0.18));
        pivot.add(mesh(AG.box(0.04, 5.4, 0.12), toon(0x15121a), -sx * 1.68, 2.7, 0.17, false));
        doors.add(pivot);
        return pivot;
      });
      // the light inside, seen when the doors open
      this.spireGlow = mesh(AG.box(3.2, 5.4, 0.1), toon(0xfff0c0, { emissive: 0xffe0a0, glow: 2.6 }), 0, 2.7, -1.3, false);
      this.spireGlow.visible = false;
      doors.add(this.spireGlow);
      doors.position.set(SPIRE.door.x, y, z - 0.1);
      this.addLive(doors, SPIRE.door.x, z, 4);
      this.spireDoorK = 0; this.spireOpen = false;
      // the seals: one per rival, dim until the rival's altar is undone (phase 2)
      this.seals = {};
      SPIRE.seals.forEach((id, i) => {
        const g = new THREE.Group(), col = RIVAL_COLORS[id];
        const disc = mesh(AG.cyl(0.5, 0.5, 0.1, 16), toon(0x3a3444, { flat: true }), 0, 0, 0, false);
        disc.rotation.x = Math.PI / 2;
        const rune = mesh(new THREE.TorusGeometry(0.38, 0.06, 6, 20), toon(col, { emissive: col, glow: 0.7 }), 0, 0, 0.07, false);
        const mark = mesh(AG.box(0.1, 0.46, 0.05), toon(col, { emissive: col, glow: 0.7 }), 0, 0, 0.08, false);
        mark.rotation.z = i * 0.9;
        g.add(disc, rune, mark);
        g.position.set(SPIRE.door.x + (i - 1) * 1.15, y + 3.0 + (i === 1 ? 0.6 : 0), z + 0.12);
        this.addLive(g, g.position.x, g.position.z, 2);
        this.seals[id] = { g, rune, mark, col, open: false };
      });
    }
    // the stair up the crag (steps) and its walls
    this.steps(WALK.find((s) => s.id === 'spire-stair'), 0x6c6676);
    // the way you came, fallen in: a collapsed archway behind the landing
    this.put(archway(6, 4.5, 1.2, { pier: 1.2, broken: true, rand: r }), 0, 56.5, 0, heightAt(0, 56.5) - 0.3);
    this.put(rubble(9, r, 2.6), 0, 55.4, 0, heightAt(0, 55.4) - 0.2);
    // old trees (a few alone, a small grove in the west and one in the south-east), broken walls and columns of what
    // stood round the spire, glowing mushrooms in the moss
    for (const [x, z] of [[-40, 29], [37, -32], [44, 29], [-27, -40], [-42, -34], [-36, -40], [-30, -46], [30, 44], [36, 40], [41, 46], [-12, -50]]) { this.put(oldTree(1 + r() * 0.3, r), x, z, r() * 6); this.block(x, z, 0.45); }
    for (const [x, z, rot] of [[-36, -13, 1.2], [35, 37, -0.6], [-24, 46, 0.3], [46, -8, 1.5], [10, -42, 0.1]]) {
      this.put(ruinWall(4.5, 2.4, 0.7, { rand: r, windows: 1 }), x, z, rot);
      const c = Math.cos(rot), s = Math.sin(rot);
      this.blockLine(x - c * 1.95, z + s * 1.95, x + c * 1.95, z - s * 1.95, 0.45);
    }
    for (const [x, z] of [[-23, 43], [28, -23], [-45, -3], [44, -18], [-30, 34], [20, 46]]) { this.put(column(3.4, 0.45, { broken: 0.4 + r() * 0.3, rand: r, moss: true }), x, z, r() * 3); this.block(x, z, 0.65); }
    // a ring of fallen standing stones in the south-west of the hub (a quiet place to sit)
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2, x = -33 + Math.cos(a) * 5.2, z = 44 + Math.sin(a) * 5.2;
      if (i === 2) { this.put(rubble(3, r, 0.8), x, z, r() * 3); continue; }
      this.put(mesh(AG.box(0.9, 1.6 + r() * 1.1, 0.6), toon(r() < 0.5 ? 0x6c6676 : 0x5c5866, { flat: true }), 0, 0.7, 0), x, z, -a + (r() - 0.5) * 0.3, heightAt(x, z) - 0.1);
      this.block(x, z, 0.55);
    }
    for (const [x, z] of [[-16, 45], [21, 40], [-44, 16], [40, -19], [-11, -45], [48, 21], [-31, 35], [-50, -10], [12, -48], [-36, -34]]) this.mushrooms(x, z, r);
    for (const [x, z] of [[19, 27], [-24, -24], [-32, 8], [32, -3], [-16, 30], [22, -40]]) this.put(rubble(4, r, 1.1), x, z, r() * 3);
    this.buildNook(SHRINES.find((s) => s.id === 'landing'));
  }

  mushrooms(x, z, r) {
    const g = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const s = 0.5 + r() * 0.6, mx = (r() - 0.5) * 1.1, mz = (r() - 0.5) * 1.1;
      g.add(mesh(AG.cyl(0.05, 0.07, 0.4, 6), toon(0xd8d0bc), mx, 0.2 * s, mz, false));
      const cap = mesh(AG.ico(0.22, 1), toon(0x5fd8e8, { emissive: 0x3fc8e0, glow: 1.6 }), mx, 0.42 * s, mz, false);
      cap.scale.set(s, s * 0.5, s);
      g.add(cap);
    }
    this.put(g, x, z);
  }

  /** Steps along a stair path (stone slabs at each rise; you walk up the slope under them). */
  steps(s, color = STONE_D) {
    const m = toon(color, { flat: true });
    for (let i = 0; i < s.pts.length - 1; i++) {
      const [ax, az, ah] = s.pts[i], [bx, bz, bh] = s.pts[i + 1], L = Math.hypot(bx - ax, bz - az), rise = bh - ah;
      if (Math.abs(rise) < 0.3) continue;
      const n = Math.round(Math.abs(rise) / 0.3), w = Array.isArray(s.w) ? s.w[i] : s.w, yaw = Math.atan2(bx - ax, bz - az);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, top = ah + rise * (rise > 0 ? (k + 1) / n : k / n);
        const step = mesh(AG.box(w * 2 - 0.3, 0.32, L / n + 0.08), m, 0, -0.16, 0);
        const g = new THREE.Group(); g.add(step);
        this.put(g, x, z, yaw, Math.max(top, heightAt(x, z) + 0.02));
      }
    }
  }

  /** A shrine's sheltered nook (walls behind and beside the fire, an overhang), solid like the rest of the ruins. */
  buildNook(sh) {
    const nook = shrineNook(sh.style, sh.side, seeded(31 + Math.round(Math.abs(sh.z))));
    const rot = Math.atan2(sh.ox, sh.oz), c = Math.cos(rot), sn = Math.sin(rot);
    const w = (x, z) => [sh.x + x * c + z * sn, sh.z - x * sn + z * c]; // the nook's frame to the world (rotation.y)
    this.put(nook, sh.x, sh.z, rot, heightAt(sh.x, sh.z));
    for (const [x0, z0, x1, z1, r] of nook.userData.walls) this.blockLine(...w(x0, z0), ...w(x1, z1), r);
  }

  // ---------- the ruins (north) ----------

  buildRuins() {
    const r = this.rand;
    // the valley: an aqueduct high across it, the stream with stepping stones and a fallen bridge, waystones
    {
      const z = -88, piers = [-62, -49, -36, -23], base = heightAt(-44, z), top = 13 + base;
      for (let i = 0; i < piers.length - 1; i++) {
        const a = piers[i], b = piers[i + 1], span = b - a - 2;
        this.put(archway(span, top - span * 0.87 - 1, 2.2, { pier: 2, rand: r, color: 0x7d7787 }), (a + b) / 2, z, 0, base - 1.5);
        // the deck on top (broken over the middle arch)
        const deckW = i === 1 ? span * 0.45 : span + 2;
        this.put(mesh(AG.box(1, 1.2, 2.6), toon(STONE_D, { flat: true })), a + (i === 1 ? deckW / 2 + 1 : (b - a) / 2), z, 0, top + 0.2).scale.x = deckW;
      }
      for (const x of [-49, -36]) this.block(x, z, 1.3);
      this.put(rubble(7, r, 2), -42.5, z - 1.5);
      this.put(rubble(6, r, 1.6), -53.5, -89.5); // under the Thornbulb
    }
    {
      const c = -35;
      for (let i = -5; i <= 5; i++) this.put(mesh(AG.cyl(0.6, 0.7, 0.3, 7), toon(STONE, { flat: true })), c + i * 1.6 + (r() - 0.5) * 0.4, STREAM.z + (r() - 0.5) * 1.2, r() * 3, this.water.position.y - 0.02);
      for (const sd of [-1, 1]) {
        const x = c + 11, z = STREAM.z + sd * 3.4, stub = new THREE.Group();
        stub.add(mesh(AG.box(2.6, 1.6, 2.2), toon(STONE, { flat: true }), 0, 0.8, 0));
        stub.add(mesh(AG.box(0.3, 0.7, 2.2), toon(STONE_D, { flat: true }), -1.15, 1.95, 0), mesh(AG.box(0.3, 0.7, 2.2), toon(STONE_D, { flat: true }), 1.15, 1.95, 0));
        this.put(stub, x, z, 0, heightAt(x, z) - 0.4);
        this.block(x, z, 1.4);
      }
      this.put(rubble(6, r, 1.6), c + 11, STREAM.z, 0, this.water.position.y - 0.3);
    }
    for (const [x, z, rot] of [[-26, -56, 0.4], [-50, -61, -0.4], [-33, -100, 0.5], [-57, -118, 0.2], [-19, -122, -0.3], [-48, -172, 0.3], [-60, -76, 0.6], [-86, -104, 0.1], [-84, -150, -0.4]]) this.waystone(x, z, rot, 0x9fd8ff);
    for (const [x, z] of [[-40, -60], [-24, -72], [-56, -96], [-30, -104], [-72, -134], [-20, -140], [-46, -180], [-6, -220], [-34, -234], [-96, -125]]) this.mushrooms(x, z, r);
    // trees: a few in the valley, a stand on each shore, pines along the ridge
    for (const [x, z] of [[-34, -58], [-48, -78], [-20, -84], [-54, -104], [-74, -124], [-70, -140], [-60, -156], [-20, -110], [-18, -136], [-26, -154], [-16, -168]]) { this.put(oldTree(1 + r() * 0.3, r), x, z, r() * 6); this.block(x, z, 0.45); }
    for (const [x, z] of [[-74, -80], [-92, -127], [-90, -100], [-92.5, -146], [-80, -166]]) { this.put(pine(1 + r() * 0.4, r), x, z, r() * 6, heightAt(x, z) - 0.2); this.block(x, z, 0.4); }
    // reeds and stones at the lake's edge
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + r() * 0.2, x = -46 + Math.cos(a) * 16.5, z = -128 + Math.sin(a) * 16.5;
      if (outside(x, z, true) > -0.3) continue;
      if (i % 3) this.put(reeds(r), x, z, r() * 6, heightAt(x, z) - 0.1);
      else this.put(rubble(2, r, 0.6), x, z, r() * 3);
    }
    // the hidden cleft: a pine and fallen stones half hide its mouth behind the aqueduct's east pier
    this.put(pine(1.1, r), -27.2, -91.6, 1); this.block(-27.2, -91.6, 0.4);
    this.put(rubble(5, r, 1.2), -23.2, -91.8, 0.4);
    // the ridge: the old wall it follows, broken; at the lookout the stump of a watchtower
    for (const [x, z, rot, w] of [[-93, -112, 1.4, 5], [-94, -136, 1.6, 6], [-86, -160, 0.6, 4.5], [-68, -78, 2.4, 3.5]]) {
      this.put(ruinWall(w, 2.2 + r() * 1.2, 0.7, { rand: r, windows: 1 }), x, z, rot);
      const c = Math.cos(rot), sn = Math.sin(rot);
      this.blockLine(x - c * (w / 2 - 0.3), z + sn * (w / 2 - 0.3), x + c * (w / 2 - 0.3), z - sn * (w / 2 - 0.3), 0.45);
    }
    {
      const t = tower(4.2, 7, { rand: () => 0.1 });
      this.put(t, -114.5, -124, 0.3, heightAt(-114.5, -124) - 0.4);
      this.block(-114.5, -124, 2.6);
      this.put(rubble(6, r, 1.6), -110, -119.5);
    }
    // the plaza: a dry fountain in the middle, broken columns round it; the town wall's last stretch west of it
    {
      const x = -22, z = -224, g = new THREE.Group();
      for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, b = mesh(AG.box(1.3, 0.7, 0.5), toon(i % 2 ? STONE : STONE_D, { flat: true }), Math.cos(a) * 2.6, 0.35, Math.sin(a) * 2.6); b.rotation.y = -a + Math.PI / 2; g.add(b); }
      g.add(mesh(AG.cyl(0.5, 0.7, 2.2, 8), toon(STONE_L, { flat: true }), 0, 1.1, 0), mesh(AG.cyl(1.1, 0.5, 0.4, 10), toon(STONE, { flat: true }), 0, 2.3, 0));
      this.put(g, x, z);
      this.block(x, z, 3.0);
      for (const [a, b] of [[0.6, 0], [1.9, 0.5], [2.6, 0], [3.3, 0.3], [4.2, 0.6]]) { const cx = x + Math.cos(a) * 11, cz = z + Math.sin(a) * 11; this.put(column(4.2, 0.5, { broken: b, rand: r, moss: true }), cx, cz, r() * 3); this.block(cx, cz, 0.7); }
      for (const [wx, wz, rot, w] of [[-48, -232, 0.45, 5], [-58, -244, 0.15, 4], [-73, -238, 1.5, 4.5]]) {
        this.put(ruinWall(w, 3 + r() * 1.5, 0.8, { rand: r, windows: 1 }), wx, wz, rot);
        const c = Math.cos(rot), sn = Math.sin(rot);
        this.blockLine(wx - c * (w / 2 - 0.3), wz + sn * (w / 2 - 0.3), wx + c * (w / 2 - 0.3), wz - sn * (w / 2 - 0.3), 0.5);
      }
      this.put(rubble(5, r, 1.2), -66, -237);
    }
    // the old town: houses fallen in (two walls of each still standing), a street of paving up to the plaza
    for (const [x, z, rot] of [[-45, -186, 0.2], [-22, -180, -0.3], [-43, -198, 1.1], [-21, -194, 0.5], [-30, -172, 1.4]]) {
      for (const [dx, dz, w, rr] of [[0, 0, 5, 0], [2.6, 2.4, 4.2, Math.PI / 2]]) {
        const c = Math.cos(rot), sn = Math.sin(rot), wx = x + dx * c + dz * sn, wz = z - dx * sn + dz * c, a = rot + rr;
        this.put(ruinWall(w, 2.4 + r() * 1.6, 0.7, { rand: r, windows: 1 }), wx, wz, a);
        const ca = Math.cos(a), sa = Math.sin(a);
        this.blockLine(wx - ca * (w / 2 - 0.3), wz + sa * (w / 2 - 0.3), wx + ca * (w / 2 - 0.3), wz - sa * (w / 2 - 0.3), 0.45);
      }
      this.put(rubble(4, r, 1.2), x + 1.4, z + 1.2, r() * 3);
    }
    for (const [x, z] of [[-34, -194], [-26, -188]]) this.mushrooms(x, z, r);
    // the quarry: cut faces, blocks left where they were cut, a fallen hoist
    {
      for (const [x, z, w, h] of [[-4, -146, 4.5, 9], [8, -146, 5, 11], [15, -138, 4, 10], [14, -126, 4.5, 8]]) this.put(cliffRock(w, h, r, 0x6c6676), x, z, 0, heightAt(x, z) - 1.5);
      for (const [x, z, sx, sy, sz] of [[0, -143, 2.2, 1.2, 1.4], [9, -129, 1.6, 1.0, 1.6], [7, -141, 2.4, 1.4, 1.2], [9.5, -138.5, 1.2, 2.2, 1.2], [-5, -141, 1.8, 0.9, 1.2]]) {
        this.put(mesh(AG.box(sx, sy, sz), toon(STONE_L, { flat: true }), 0, sy / 2, 0), x, z, r() * 0.6);
        this.block(x, z, Math.max(sx, sz) * 0.55);
      }
      const beam = mesh(AG.box(0.35, 0.35, 7), toon(0x4a3a2e, { flat: true }), 0, 0.3, 0);
      this.put(beam, 4, -125.5, 1.2);
      this.blockLine(1, -124.4, 7, -126.6, 0.35);
    }
    // the walled garden on the lane: low walls round it, old trees, a stone bench
    {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2, x = 32 + Math.cos(a) * 12.8, z = -128 + Math.sin(a) * 12.8;
        if (Math.abs(Math.cos(a)) < 0.35 && Math.abs(Math.sin(a)) > 0.9) continue; // where the lane comes in and goes out
        this.put(ruinWall(6.6, 1.3 + r() * 0.6, 0.6, { rand: r, windows: 2 }), x, z, -a + Math.PI / 2);
      }
      for (const [x, z] of [[27, -133], [38, -122], [26, -121]]) { this.put(oldTree(0.9 + r() * 0.2, r), x, z, r() * 6); this.block(x, z, 0.45); }
      this.put(mesh(AG.box(2.2, 0.45, 0.6), toon(STONE, { flat: true }), 0, 0.22, 0), 38, -133, 0.8); this.block(38, -133, 0.9);
      this.mushrooms(35, -137, r);
    }
    // ---- the ruined chapel (the old frame: the road ran -z; now it runs east) ----
    for (const [z, broken] of [[-61, false], [-84, true]]) {
      this.rput(archway(7, 4.6, 1.1, { pier: 1.1, broken, rand: r }), 0, z);
      for (const sx of [-1, 1]) {
        this.rblock(sx * 4.05, z, 0.8);
        const [x, wz] = ruinsXZ(sx * 4.05, z + 0.62);
        this.put(banner(1.0, 2.6, sx < 0 ? 0x5a2030 : 0x2a2f5a), x, wz, RUINS_YAW, heightAt(...ruinsXZ(0, z)) + 4.2);
      }
    }
    for (const [dx, z, h, broken] of [[-4.6, -66, 4.2, 0], [4.6, -66, 4.2, 0.5], [-4.6, -72, 4.2, 0.3], [4.6, -72, 4.2, 0], [-4.6, -78, 4.2, 0], [4.6, -78, 4.2, 0.6]]) {
      this.rput(column(h, 0.45, { broken, rand: r, moss: r() < 0.4 }), dx, z, r() * 0.3);
      this.rblock(dx, z, 0.65);
    }
    // side walls with tall windows, at the nave's edge
    for (const [z0, z1] of [[-63, -71], [-74, -82]]) {
      for (const sx of [-1, 1]) {
        const zm = (z0 + z1) / 2, x = sx * 7.5;
        this.rput(ruinWall(Math.abs(z1 - z0), 5 + r() * 2, 0.8, { rand: r, windows: 3 }), x, zm, Math.PI / 2);
        this.rblockLine(x, z0, x, z1, 0.55);
      }
    }
    // low walls (cover from the Thornbulbs), a fallen column, rubble
    for (const [dx, z, w, rot] of [[-2.2, -74, 2.6, 0.25], [2.8, -68.5, 2.2, -0.3]]) {
      this.rput(ruinWall(w, 1.3, 0.6, { rand: r, windows: 1 }), dx, z, rot);
      const c = Math.cos(rot), s = Math.sin(rot);
      this.rblockLine(dx - c * (w / 2 - 0.3), z + s * (w / 2 - 0.3), dx + c * (w / 2 - 0.3), z - s * (w / 2 - 0.3), 0.45);
    }
    {
      const z = -80, x = -3.1, g = new THREE.Group();
      for (let i = 0; i < 3; i++) { const d = mesh(AG.cyl(0.42, 0.45, 1.2, 8), toon(STONE, { flat: true }), 0, 0.42, i * 1.25 - 1.25); d.rotation.x = Math.PI / 2 + (r() - 0.5) * 0.1; g.add(d); }
      this.rput(g, x, z, 0.35);
      this.rblockLine(x - 0.4, z + 1.2, x + 0.4, z - 1.2, 0.5);
    }
    for (const [dx, z] of [[6, -64], [-6.4, -69], [5.8, -80], [-5.5, -86], [3.5, -58]]) this.rput(rubble(4 + Math.floor(r() * 4), r, 1.1), dx, z, r() * 3);
    this.buildNook(SHRINES.find((s) => s.id === 'ruins'));

    // ---- the gatehouse into the ring ----
    {
      const z = -98.5, gate = archway(8.6, 5.4, 2.6, { pier: 1.4, rand: r });
      this.rput(gate, 0, z, 0, RY);
      this.gateApex = gate.userData.apex;
      for (const sx of [-1, 1]) {
        this.rblock(sx * 5.0, z, 0.9);
        this.rput(tower(3.4, 11, { rand: () => 0.1 }), sx * 8.4, z - 0.5, 0, RY - 0.5);
        const [x, wz] = ruinsXZ(sx * 5.0, z + 1.32);
        this.put(banner(1.2, 3.2, 0x4a2c6b), x, wz, RUINS_YAW, RY + 5.1);
      }
    }
    // ---- the duel ring: a colonnade with arches, the sealed way east (to Morrow's altar) ----
    const colR = ARENA.r + 0.9, nCol = 18, cols = [], O = -112;
    for (let i = 0; i < nCol; i++) {
      const a = (i / nCol) * Math.PI * 2 + Math.PI / nCol, x = Math.cos(a) * colR, z = O + Math.sin(a) * colR;
      if (Math.sin(a) > 0.9 || Math.sin(a) < -0.97) { cols.push(null); continue; } // the gate; the back gate
      const broken = r() < 0.3 ? 0.35 + r() * 0.4 : 0;
      this.rput(column(6, 0.5, { broken, rand: r, moss: r() < 0.3 }), x, z, Math.PI / 2 - a, RY - 0.05);
      cols.push({ a, x, z, broken });
      const [wx, wz] = ruinsXZ(x, z);
      this.camBlocks.push({ x: wx, z: wz, r: 0.6 });
    }
    for (let i = 0; i < nCol; i += 2) {
      const p = cols[i], q = cols[(i + 1) % nCol];
      if (!p || !q || p.broken || q.broken) continue;
      const span = Math.hypot(q.x - p.x, q.z - p.z) - 1.1, am = (p.a + q.a) / 2;
      const arch = archway(span, 6.4, 0.9, { pier: 0.9, rand: r });
      arch.children.splice(0, 6); // no piers of its own: the columns hold it
      this.rput(arch, (p.x + q.x) / 2, (p.z + q.z) / 2, Math.PI / 2 - am, RY - 0.05);
    }
    this.rput(archway(3.6, 4.2, 1.2, { pier: 1.1, rand: r }), 0, O - colR, 0, RY - 0.05);
    // the rim round the ring: rocks (lower towards the hub, so the spire shows)
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + r() * 0.1;
      if (Math.sin(a) > 0.78 || Math.sin(a) < -0.9) continue; // the gate side, the back gate's passage
      const rr = ARENA.r + 4 + r() * 3, x = Math.cos(a) * rr, z = O + Math.sin(a) * rr;
      const [wx, wz] = ruinsXZ(x, z);
      this.put(cliffRock(3.5 + r() * 2.5, 6 + r() * 6, r), wx, wz, 0, heightAt(wx, wz) - 2);
    }
    // Morrow's altar terrace past the back gate: a low parapet round it (the altar itself is a site, buildSites)
    for (let i = 0; i < 9; i++) {
      const a = -1.9 + (i / 8) * 3.8, x = 83 + Math.cos(a) * 5.2, z = -234 + Math.sin(a) * 5.2;
      this.put(rubble(3, r, 0.7), x, z, r() * 3);
    }
    // the lane back to the hub: an old gateway at its top, the gate (live) near its foot (buildSites)
    this.put(archway(4.4, 3.6, 1.0, { pier: 0.9, broken: true, rand: r }), 29.2, -225.5, 0.1);
    this.block(29.2 - 3.0, -225.6, 0.6); this.block(29.2 + 3.0, -225.2, 0.6);
    for (const [x, z] of [[33.5, -206], [35, -178], [30.5, -104], [26.5, -86]]) this.put(rubble(3, r, 0.8), x + 2.4, z, r() * 3);
    // light shafts slanting through the chapel and the aqueduct (live)
    this.shaftSpots = [[...ruinsXZ(-2, -66), 3, 16], [...ruinsXZ(3, -77), 2.4, 14], [-44, -90, 3.5, 18], [-30, -126, 3, 16]];
  }

  waystone(x, z, rot, color) {
    const g = new THREE.Group();
    g.add(mesh(AG.box(0.7, 1.9, 0.5), toon(STONE_D, { flat: true }), 0, 0.9, 0));
    g.add(mesh(AG.cone(0.5, 0.5, 4), toon(STONE_D, { flat: true }), 0, 2.1, 0));
    g.add(mesh(AG.box(0.25, 0.6, 0.04), toon(color, { emissive: color, glow: 2.2 }), 0, 1.25, 0.26, false));
    this.put(g, x, z, rot);
    this.block(x, z, 0.5);
  }

  // ---------- the Drowned Library (west) ----------

  /** The Drowned Library: shelves for walls (backed by the rising rock), shelf rows standing in the water, two great
   * broken arches over the hall, the round reading hall with its desks, and the apse behind it (Quill's altar). Before
   * it, the causeway from the hub and the flooded quarter. */
  buildLibrary() {
    const r = seeded(17), W = LIB.hw, wet = -0.5, z0 = -131, z1 = -157, RZ = -170, RR = READ.r;
    const lh = (lx, lz) => heightAt(...libXZ(lx, lz));
    // the walls: shelves along both sides and the north wall (a doorway in its middle), backs to the rock; a side
    // door on the east at the north landing (the way back), a broken shelf on the west at the cross aisle (a secret)
    for (let z = z0 - 1.6; z > z1 + 1; z -= 3.2) {
      for (const sx of [-1, 1]) {
        if (sx > 0 && Math.abs(z + 155) < 1) continue; // the side door
        if (sx < 0 && Math.abs(z + 145.4) < 1) { // the broken shelf, half fallen: a gap behind it
          const b = bookshelf(3.1, 2.6, { rand: r, broken: true });
          b.rotation.z = 0.35;
          this.lput(b, -W - 0.2, z + 1.9, Math.PI / 2, lh(-W + 0.6, z) - 0.05);
          continue;
        }
        const x = sx * (W + 0.2);
        this.lput(bookshelf(3.1, 5.2 + r() * 0.8, { rand: r, broken: r() < 0.2 }), x, z, -sx * Math.PI / 2, lh(x - sx * 0.6, z) - 0.05);
      }
    }
    for (let x = -W + 1.6; x < W - 1; x += 3.2) {
      if (Math.abs(x) < 3.2) continue;
      this.lput(bookshelf(3.1, 5.4 + r() * 0.6, { rand: r, broken: r() < 0.2 }), x, z1 - 0.2, 0, lh(x, z1 + 0.6) - 0.05);
    }
    // the way in: a heavy arch where the passage meets the hall; the doorway north to the reading hall; the side door
    this.lput(archway(3.8, 3.8, 1.4, { pier: 1.2, rand: r }), 0, z0 + 0.4, 0, 0.1);
    for (const sx of [-1, 1]) this.lblock(sx * 2.5, z0 + 0.4, 0.75);
    {
      const doorZ = READ.gateZ - LIB_O.z + 0.2, arch = archway(4.4, 4.4, 1.6, { pier: 1.3, rand: r });
      this.lput(arch, 0, doorZ, 0, 0.1);
      this.readApex = arch.userData.apex;
      for (const sx of [-1, 1]) this.lblock(sx * 2.85, doorZ, 0.8);
    }
    this.lput(archway(2.2, 3.0, 1.0, { pier: 0.8, rand: r }), W + 0.3, -155, Math.PI / 2, 0.08);
    for (const sx of [-1, 1]) this.lblock(W + 0.3, -155 + sx * 1.5, 0.5);
    // the passage from the flooded quarter: walls of old masonry
    for (const sx of [-1, 1]) { this.lput(ruinWall(11, 3.6, 0.8, { rand: r, windows: 2 }), sx * 2.9, -124.5, Math.PI / 2, 0.1); }
    this.lput(archway(3.4, 3.4, 1.2, { pier: 1.0, rand: r, broken: true }), 0, -118.5, 0, heightAt(...libXZ(0, -118.5)));
    // shelf rows standing out into the water from the side walls (the aisles between them are wet)
    for (const [z, len] of [[-139.6, 5.4], [-143.4, 4.6], [-150.2, 5.0], [-153.4, 3.6]]) {
      for (const sx of [-1, 1]) {
        if (sx > 0 && z === -143.4) continue; // a gap: one side open
        const x0 = sx * (W - 0.4), x1 = sx * (W - 0.4 - len), xm = (x0 + x1) / 2, broken = r() < 0.35;
        this.lput(bookshelf(len, broken ? 3.4 : 3.8, { rand: r, broken, d: 0.8 }), xm, z, 0, wet);
        this.lput(bookshelf(len, 3.6, { rand: r, d: 0.6 }), xm, z - 0.68, Math.PI, wet); // two cases back to back
        this.blockLine(...libXZ(x0, z - 0.34), ...libXZ(x1 + sx * 0.4, z - 0.34), 0.62);
      }
    }
    // drifts of fallen books and broken shelving on the dry stone, a few in the shallows
    for (const [x, z] of [[3.2, -134.5], [-2.6, -148.8], [6.2, -146.2], [-7.4, -136.2], [3.4, -155.4]]) this.lput(rubble(3, r, 0.8), x, z, r() * 3);
    for (const [x, z] of [[-5.8, -145.6], [5.5, -137.8], [-3.2, -141.5], [7.8, -152.2], [-8.6, -146.8]]) {
      const g = new THREE.Group();
      for (let i = 0; i < 6; i++) {
        const b = mesh(AG.box(0.42, 0.1, 0.3), toon([0x7a2e2e, 0x2e4a6a, 0x6a5a2e][i % 3], { flat: true }), (r() - 0.5) * 1.2, 0.05 + (i % 3) * 0.09, (r() - 0.5) * 1.2, false);
        b.rotation.y = r() * 3; g.add(b);
      }
      this.lput(g, x, z);
    }
    // two great arches over the hall (one broken): the roof is gone, the sky shows through
    for (const [z, broken] of [[-140.4, false], [-151.8, true]]) {
      const a = archway(2 * W + 0.6, 8, 1.4, { pier: 1.6, rand: r, broken, color: 0x77717f });
      a.scale.y = 0.55;
      this.lput(a, 0, z, 0, -0.3);
      for (const sx of [-1, 1]) this.lblock(sx * (W + 1.1), z, 1.0);
    }
    // the reading hall: shelves in a ring (doors south and north), desks
    const n = 16;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + Math.PI / n;
      if (Math.abs(Math.sin(a)) > 0.9) continue;
      const rr = RR + 0.55, x = Math.cos(a) * rr, z = RZ + Math.sin(a) * rr;
      this.lput(bookshelf(3.6, 6 + (i % 3) * 0.6, { rand: r }), x, z, -Math.PI / 2 - a, 0.1);
      const [wx, wz] = libXZ(x, z);
      this.camBlocks.push({ x: wx, z: wz, r: 0.9 });
    }
    for (const a of [0.5, 2.6, 3.7, 5.7]) {
      const x = Math.cos(a) * (RR - 1.6), z = RZ + Math.sin(a) * (RR - 1.6);
      this.lput(lectern(), x, z, -a - Math.PI / 2, 0.15);
      this.lblock(x, z, 0.5);
    }
    // the apse behind the reading hall: a small round room of shelves (Quill's altar stands in it)
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 - 1.9 + (i / 6) * 3.8, x = Math.cos(a) * 3.6, z = -183.2 + Math.sin(a) * 3.6;
      this.lput(bookshelf(2.4, 4.2, { rand: r }), x, z, -Math.PI / 2 - a, 0.1);
    }
    this.lput(archway(2.6, 3.4, 1.0, { pier: 0.9, rand: r }), 0, -179.9, 0, 0.1);
    this.buildNook(SHRINES.find((q) => q.id === 'library'));
    // the hidden reading room behind the broken shelf: a desk, a lamp, books
    {
      const [rx, rz] = libXZ(-17.2, -145.4);
      this.put(lectern(), rx - 1.2, rz - 1.8, 0.6, 0.08);
      for (let i = 0; i < 5; i++) { const a = 0.8 + i * 0.9, x = rx + Math.cos(a) * 2.9, z = rz + Math.sin(a) * 2.9; this.put(bookshelf(2.0, 3.0, { rand: r, d: 0.5 }), x, z, -Math.PI / 2 - a, 0.05); }
    }
    // the rock behind the library, high and dark (not where the side door and the hidden room are)
    for (let i = 0; i < 14; i++) {
      const z = z0 - 2 - i * 3.4 - r(), sx = i % 2 ? 1 : -1, x = sx * (W + 5 + r() * 3);
      if ((sx > 0 && Math.abs(z + 155) < 5) || (sx < 0 && Math.abs(z + 145.4) < 6)) continue;
      const [wx, wz] = libXZ(x, z);
      this.put(cliffRock(4 + r() * 2.5, 9 + r() * 6, r, 0x433f4c), wx, wz, 0, heightAt(wx, wz) - 2);
    }
    // the flooded quarter: sunken houses (their walls stand in the water), stepping stones, a fallen column
    for (const [x, z, w, rot] of [[-297, 22, 5, 0.1], [-301, 12, 4, 1.5], [-271, 23, 4.5, -0.2], [-294, -2.5, 3.2, 0.05], [-288, 25, 4, 0.3], [-269, 14, 3.6, 1.3], [-280, 21, 3, -0.4]]) {
      this.put(ruinWall(w, 2.6 + r() * 1.4, 0.7, { rand: r, windows: 1 }), x, z, rot);
      const c = Math.cos(rot), sn = Math.sin(rot);
      this.blockLine(x - c * (w / 2 - 0.3), z + sn * (w / 2 - 0.3), x + c * (w / 2 - 0.3), z - sn * (w / 2 - 0.3), 0.45);
    }
    this.put(rubble(6, r, 1.4), -296.5, 19); // the Thornbulb's perch
    for (const [x, z] of [[-276, 12.5], [-275, 15.5], [-276.6, 18.2], [-287.5, 15], [-288.4, 18], [-273, 2.6], [-271.4, 5.2]]) this.put(mesh(AG.cyl(0.55, 0.65, 0.3, 7), toon(STONE, { flat: true })), x, z, r() * 3, LIB.water - 0.02);
    {
      const g = new THREE.Group();
      for (let i = 0; i < 3; i++) { const d = mesh(AG.cyl(0.42, 0.45, 1.2, 8), toon(STONE, { flat: true }), 0, 0.42, i * 1.25 - 1.25); d.rotation.x = Math.PI / 2 + (r() - 0.5) * 0.1; g.add(d); }
      this.put(g, -282, -5, 1.1); this.blockLine(-283.1, -4.4, -280.9, -5.6, 0.5);
    }
    // the causeway: arches under the decks across the mere, a low parapet on each side; the headlands' gateways
    for (const d of DECKS.filter((q) => q.id.startsWith('l-causeway'))) {
      const [[x0, z, y], [x1]] = d.pts, dir = Math.sign(x1 - x0), n = Math.round(Math.abs(x1 - x0) / 5.6);
      // an arcade along the causeway (span plus pier is 5.6 m), its keystones just under the deck
      for (let i = 0; i < n; i++) {
        const a = archway(4.2, 1.0, 3.6, { pier: 1.4, rand: r, color: 0x6e6878 });
        a.scale.y = 0.8;
        this.put(a, x0 + dir * (2.8 + i * 5.6), z, 0, y - 5.2);
      }
      for (const sd of [-1, 1]) for (let x = x0 + dir * 1.2; (x1 - x) * dir > 0.6; x += dir * 2.4) {
        if (r() < 0.18) continue; // gaps where the parapet fell
        this.put(mesh(AG.box(2.2, 0.55, 0.35), toon(STONE_D, { flat: true }), 0, 0.27, 0), x, z + sd * 2.25, 0, y);
      }
    }
    for (const [x, rot] of [[-117, Math.PI / 2], [-239, Math.PI / 2]]) {
      this.put(archway(4.0, 3.6, 1.2, { pier: 1.0, rand: r, broken: x < -150 }), x, 6, rot, 2.6);
      for (const sd of [-1, 1]) this.block(x, 6 + sd * 2.6, 0.7);
    }
    // the island: a ring of broken columns round a sunken lantern (a quiet place on the high way)
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + 0.2, x = -160 + Math.cos(a) * 5.6, z = 6 + Math.sin(a) * 5.6;
      if (Math.abs(Math.cos(a)) > 0.85) continue; // the causeway runs through east to west
      this.put(column(3.6, 0.42, { broken: r() < 0.5 ? 0.3 + r() * 0.4 : 0, rand: r, moss: true }), x, z, r() * 3, 2.6);
      this.block(x, z, 0.6);
    }
    this.put(rubble(4, r, 1), -158, 9.5, 0, 2.6);
    // the bell isle: the stump of a bell tower, its bell fallen beside it
    {
      const t = tower(3.6, 6, { rand: () => 0.2 });
      this.put(t, -207, 0.5, 0.4, 2.4); this.block(-207, 0.5, 2.3);
      const bell = mesh(AG.cyl(0.6, 1.0, 1.3, 10), toon(0x5a6a5a, { metal: 0.5, rough: 0.6 }), 0, 0.5, 0);
      bell.rotation.z = 1.3;
      this.put(bell, -203, 10.5, 0.6, 2.6); this.block(-203, 10.5, 0.9);
      this.put(rubble(5, r, 1.3), -211, 10, 0, 2.6);
    }
    // the jetty off the south shore: planks on posts, a moored skiff at its end
    {
      const d = DECKS.find((q) => q.id === 'l-jetty'), [[x, z0, y], [, z1]] = d.pts, wood = toon(0x5e4a36, { flat: true }), dark = toon(0x3e3024, { flat: true });
      for (let zz = z0 + 0.3; zz > z1 - 0.2; zz -= 0.55) this.put(mesh(AG.box(2.3, 0.1, 0.48), r() < 0.2 ? dark : wood, 0, -0.05, 0), x + (r() - 0.5) * 0.06, zz, (r() - 0.5) * 0.04, y);
      for (let zz = z0; zz > z1 - 0.1; zz -= 3) for (const sd of [-1, 1]) this.put(mesh(AG.cyl(0.1, 0.12, 2.4, 5), dark, 0, -0.7, 0), x + sd * 1.1, zz, 0, y);
      const boat = new THREE.Group();
      boat.add(mesh(AG.box(1.2, 0.4, 3.4), wood, 0, 0.2, 0), mesh(AG.box(1.0, 0.1, 0.3), dark, 0, 0.42, 0.6));
      this.put(boat, x + 2.2, z1 + 1, 0.15, -1.25);
    }
    // the south shore's reed meadows; a reed pool in a hollow off them, two lanterns on poles (a quiet place)
    for (const [x, z] of [[-110, 30], [-130, 33], [-146, 36], [-168, 38], [-188, 36], [-216, 32], [-240, 34], [-182, 56], [-170, 46], [-120, 44], [-210, 60], [-204, 66]]) this.put(reeds(r), x, z, r() * 6, heightAt(x, z) - 0.1);
    for (const [x, z] of [[-136, 48], [-196, 46], [-164, 58]]) { this.put(oldTree(0.9 + r() * 0.3, r), x, z, r() * 6); this.block(x, z, 0.45); }
    for (const [x, z] of [[-211, 64], [-205, 59]]) {
      const post = new THREE.Group(), wood = toon(0x5e4a36, { flat: true });
      post.add(mesh(AG.cyl(0.07, 0.1, 2.2, 5), wood, 0, 1.1, 0), mesh(AG.box(0.6, 0.06, 0.06), wood, 0.25, 2.1, 0));
      this.put(post, x, z); this.block(x, z, 0.2);
    }
    this.put(mesh(AG.box(1.8, 0.4, 0.55), toon(STONE, { flat: true }), 0, 0.2, 0), -208, 66.5, 0.2); this.block(-208, 66.5, 0.8);
    // the north shore: old trees, a fallen boundary wall, the scriptorium's broken walls, desks and shelves
    for (const [x, z] of [[-262, -40], [-230, -40], [-200, -40], [-170, -20], [-144, -44], [-118, -44], [-104, -36], [-190, -36], [-132, -34]]) { this.put(oldTree(1 + r() * 0.3, r), x, z, r() * 6); this.block(x, z, 0.45); }
    for (const [x, z, w, rot] of [[-186, -59, 6, 0.2], [-176, -70, 5, 1.4], [-189, -70, 4, 1.7], [-174, -58, 3.5, 0.9]]) {
      this.put(ruinWall(w, 3.4 + r() * 1.6, 0.8, { rand: r, windows: 2 }), x, z, rot);
      const c = Math.cos(rot), sn = Math.sin(rot);
      this.blockLine(x - c * (w / 2 - 0.3), z + sn * (w / 2 - 0.3), x + c * (w / 2 - 0.3), z - sn * (w / 2 - 0.3), 0.5);
    }
    for (const [x, z, a] of [[-185, -64, 0.3], [-179, -62, -0.4]]) { this.put(lectern(), x, z, a); this.block(x, z, 0.5); }
    this.put(bookshelf(2.6, 2.4, { rand: r, broken: true }), -182, -71.5, 0.1); this.blockLine(-183.2, -71.5, -180.8, -71.3, 0.5);
    this.put(rubble(5, r, 1.3), -176, -66);
    for (const [x, z] of [[-188, -64], [-174, -64]]) this.mushrooms(x, z, r);
    this.put(archway(3, 2.8, 0.9, { pier: 0.8, broken: true, rand: r }), -268, -34.5, Math.PI / 2 + 0.25);
    this.put(rubble(4, r, 1), -96, -40);
    // reeds round the mere
    for (let i = 0; i < 56; i++) {
      const x = -176 + (r() - 0.5) * 116, z = 8 + (r() < 0.5 ? -1 : 1) * (19 + r() * 6);
      if (outside(x, z, true) > -0.2 || outside(x, z, true) < -2.5) continue;
      this.put(reeds(r), x, z, r() * 6, heightAt(x, z) - 0.1);
    }
    this.steps(WALK.find((s) => s.id === 'l-road'));
    this.steps(WALK.find((s) => s.id === 'l-steps'));
    this.shaftSpots.push([...libXZ(-3, -142), 3, 15], [...libXZ(4, -152), 2.6, 14]);
  }

  // ---------- shortcuts, secrets, wells, altars, signs ----------

  buildSites() {
    const r = seeded(41);
    // phase 2 sites: a ring of old stones round a dry well (mana wells), an altar stone (rivals' altars)
    this.wells = WELLS.map((w) => {
      const g = new THREE.Group();
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2, b = mesh(AG.box(0.5, 0.45 + (i % 3) * 0.1, 0.35), toon(i % 2 ? STONE : STONE_D, { flat: true }), Math.cos(a) * 1.25, 0.22, Math.sin(a) * 1.25);
        b.rotation.y = -a; g.add(b);
      }
      g.add(mesh(AG.cyl(1.0, 1.0, 0.06, 16), toon(0x14202a), 0, 0.03, 0, false));
      const glow = lightPool(1.6, 0x7fb8ff, 0.18); glow.position.y = 0.06; g.add(glow);
      g.position.set(w.x, heightAt(w.x, w.z), w.z);
      this.addLive(g, w.x, w.z, 2);
      this.block(w.x, w.z, 0.5);
      return { ...w, g, glow };
    });
    this.altars = ALTARS.map((a) => {
      const g = new THREE.Group(), col = RIVAL_COLORS[a.rival];
      g.add(mesh(AG.box(2.2, 0.35, 1.5), toon(STONE_D, { flat: true }), 0, 0.17, 0));
      g.add(mesh(AG.box(1.7, 0.95, 1.0), toon(STONE, { flat: true }), 0, 0.82, 0));
      g.add(mesh(AG.box(1.9, 0.18, 1.2), toon(STONE_L, { flat: true }), 0, 1.38, 0));
      g.add(mesh(AG.box(0.5, 0.5, 0.04), toon(col, { emissive: col, glow: 0.5 }), 0, 0.85, 0.52, false));
      g.position.set(a.x, heightAt(a.x, a.z), a.z);
      g.rotation.y = a.rival === 'quill' ? 0 : -Math.PI / 2;
      this.addLive(g, a.x, a.z, 2);
      this.block(a.x, a.z, 1.0);
      return { ...a, g };
    });
    // signs at each region's way in from the hub
    for (const s of SIGNS) {
      const g = new THREE.Group();
      g.add(mesh(AG.box(0.8, 2.2, 0.55), toon(STONE_D, { flat: true }), 0, 1.1, 0));
      g.add(mesh(AG.cone(0.58, 0.55, 4), toon(STONE_D, { flat: true }), 0, 2.45, 0));
      const lamp = mesh(AG.ico(0.26, 1), toon(s.color, { emissive: s.color, glow: 2.6 }), 0, 3.05, 0, false);
      g.add(lamp);
      // the region's emblem on the stone: an arch (ruins), a book (library), a leaf (terraces)
      const em = toon(s.color, { emissive: s.color, glow: 2 });
      if (s.region === 'ruins') { for (const sx of [-1, 1]) g.add(mesh(AG.box(0.08, 0.5, 0.04), em, sx * 0.16, 1.45, 0.29, false)); g.add(mesh(AG.box(0.4, 0.08, 0.04), em, 0, 1.72, 0.29, false)); }
      else if (s.region === 'library') { g.add(mesh(AG.box(0.42, 0.3, 0.04), em, 0, 1.55, 0.29, false)); g.add(mesh(AG.box(0.04, 0.32, 0.05), toon(0x15121a), 0, 1.55, 0.3, false)); }
      else { const l = mesh(AG.box(0.22, 0.46, 0.04), em, 0, 1.55, 0.29, false); l.rotation.z = 0.6; g.add(l); }
      const pool = lightPool(2.6, s.color, 0.3); pool.position.y = 0.05; g.add(pool);
      g.position.set(s.x, heightAt(s.x, s.z), s.z); g.rotation.y = s.rot;
      this.addLive(g, s.x, s.z, 3);
      this.block(s.x, s.z, 0.55);
    }
    // the secrets: an old urn of souls (a cache), a glow flask on a little stand
    this.secrets = SECRETS.map((s) => {
      const g = new THREE.Group();
      let glowMesh;
      if (s.kind === 'cache') {
        g.add(mesh(AG.cyl(0.32, 0.24, 0.7, 8), toon(0x6a5a48, { flat: true }), 0, 0.35, 0));
        g.add(mesh(AG.cyl(0.2, 0.32, 0.18, 8), toon(0x5a4a3a, { flat: true }), 0, 0.79, 0));
        glowMesh = mesh(AG.ico(0.2, 1), toon(0xd8f0ff, { emissive: 0xb8e0ff, glow: 2.4 }), 0, 0.98, 0, false);
      } else {
        g.add(mesh(AG.cyl(0.28, 0.34, 0.8, 6), toon(STONE, { flat: true }), 0, 0.4, 0));
        g.add(mesh(AG.cyl(0.12, 0.16, 0.32, 8), toon(0xc8e8ff, { transparent: true, opacity: 0.7 }), 0, 0.98, 0, false));
        glowMesh = mesh(AG.ico(0.11, 1), toon(0xffe08a, { emissive: 0xffd060, glow: 2.6 }), 0, 0.96, 0, false);
      }
      g.add(glowMesh);
      const pool = lightPool(1.4, s.kind === 'cache' ? 0xb8e0ff : 0xffd060, 0.35); pool.position.y = 0.05; g.add(pool);
      g.position.set(s.x, heightAt(s.x, s.z), s.z);
      this.addLive(g, s.x, s.z, 2);
      this.block(s.x, s.z, 0.35);
      return { ...s, g, glowMesh, pool, taken: false };
    });
    // the shortcuts
    this.shortcuts = SHORTCUTS.map((s) => {
      const sc = { ...s, open: false, k: 0 };
      if (s.kind === 'gate') {
        const [ax, az] = s.a, [bx, bz] = s.b, mx = (ax + bx) / 2, mz = (az + bz) / 2, w = Math.hypot(bx - ax, bz - az), rot = Math.atan2(bz - az, -(bx - ax));
        const y = heightAt(mx, mz);
        this.put(archway(w - 1.4, 3.4, 1.1, { pier: 0.9, rand: r }), mx, mz, rot, y - 0.05);
        // walls of rock either side, so the gate fills the lane
        const bars = new THREE.Group();
        for (let i = 0; i < 9; i++) bars.add(mesh(AG.cyl(0.06, 0.06, 3.4, 5), toon(IRON, { metal: 0.7, rough: 0.45 }), -((w - 1.6) / 2) + (i / 8) * (w - 1.6), 1.7, 0));
        for (const yy of [0.5, 2.6]) bars.add(mesh(AG.box(w - 1.4, 0.1, 0.1), toon(IRON, { metal: 0.7, rough: 0.45 }), 0, yy, 0));
        bars.position.set(mx, y, mz); bars.rotation.y = rot;
        this.addLive(bars, mx, mz, 4);
        // the lever on the far side: a post and a handle (down: shut; up: open)
        const lever = new THREE.Group(), handle = new THREE.Group();
        lever.add(mesh(AG.box(0.45, 1.0, 0.45), toon(STONE_D, { flat: true }), 0, 0.5, 0));
        handle.add(mesh(AG.cyl(0.05, 0.05, 0.9, 5), toon(IRON, { metal: 0.6 }), 0, 0.45, 0), mesh(AG.ico(0.1, 0), toon(0xb08a4a, { metal: 0.6 }), 0, 0.92, 0));
        handle.position.y = 1.0; handle.rotation.x = 0.9;
        lever.add(handle);
        lever.position.set(s.use.x, heightAt(s.use.x, s.use.z), s.use.z); lever.rotation.y = rot + Math.PI;
        this.addLive(lever, s.use.x, s.use.z, 2);
        this.block(s.use.x, s.use.z, 0.35);
        Object.assign(sc, { bars, handle, y0: y });
        this.doors.push({ a: s.a, b: s.b, r: 0.15, kind: 'bars', closed: () => sc.k < 0.6 });
      } else if (s.kind === 'tree') {
        // a dead tree on the far bank, leaning over the channel: pushed, it falls across (the bridge)
        const [p0, p1] = s.deck.pts, len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + 1.4, yaw = Math.atan2(p1[0] - p0[0], p1[1] - p0[1]);
        const tree = new THREE.Group(), trunk = new THREE.Group(), bark = toon(0x4a3d34, { flat: true }), pale = toon(0x6a5c50, { flat: true });
        trunk.add(mesh(AG.cyl(0.42, 0.62, len, 7), bark, 0, len / 2, 0));
        for (let i = 0; i < 6; i++) {
          const b = mesh(AG.cyl(0.05, 0.12, 2.2 + r() * 1.2, 5), pale, 0, 0, 0);
          const y = 3 + i * (len - 4) / 6, a = (i % 2 ? 1 : -1) * (0.7 + r() * 0.5);
          b.position.set(Math.sin(a) * 0.8, y + 0.7, Math.cos(a) * 0.2); b.rotation.z = -a;
          trunk.add(b);
        }
        for (let i = 0; i < 5; i++) { const root = mesh(AG.cyl(0.08, 0.22, 1.6, 5), bark, 0, 0.3, 0); const a = (i / 5) * Math.PI * 2; root.position.set(Math.cos(a) * 0.6, 0.2, Math.sin(a) * 0.6); root.rotation.set(Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1); tree.add(root); }
        // a crack at its foot, glowing faintly (here is where it gives)
        tree.add(mesh(AG.box(0.7, 0.12, 0.05), toon(0xffd08a, { emissive: 0xffb050, glow: 1.4 }), 0, 0.7, -0.6, false));
        tree.add(trunk);
        tree.position.set(s.base.x, heightAt(s.base.x, s.base.z), s.base.z); tree.rotation.y = yaw;
        this.addLive(tree, s.base.x, s.base.z, 14);
        this.block(s.base.x, s.base.z, 0.7);
        Object.assign(sc, { trunk, len });
        this.setTreeLean(sc, 0);
      } else if (s.kind === 'ladder') {
        // a ladder pulled up at the top of the cliff (its end sticks out over the edge); kicked, it slides down
        const [p0, p1] = s.deck.pts, len = Math.hypot(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]) + 0.8, yaw = Math.atan2(p0[0] - p1[0], p0[1] - p1[1]);
        const lad = new THREE.Group(), wood = toon(0x8a6440, { flat: true });
        for (const sx of [-1, 1]) lad.add(mesh(AG.box(0.12, 0.12, len), wood, sx * 0.45, 0, len / 2));
        for (let i = 0; i < Math.floor(len / 0.4); i++) lad.add(mesh(AG.box(0.9, 0.07, 0.09), wood, 0, 0, 0.3 + i * 0.4));
        const pivot = new THREE.Group(); pivot.add(lad);
        pivot.position.set(p1[0], p1[2] + 0.05, p1[1]); pivot.rotation.y = yaw;
        this.addLive(pivot, p1[0], p1[1], 6);
        // two posts at the top, where it hangs from
        for (const sx of [-1, 1]) { const px = p1[0] + Math.cos(yaw) * sx * 0.7, pz = p1[1] - Math.sin(yaw) * sx * 0.7; this.put(mesh(AG.cyl(0.08, 0.1, 1.2, 5), wood, 0, 0.6, 0), px, pz); }
        // at the foot of the cliff, a lantern on a post beside where the ladder comes down (lit wood, easy to find)
        {
          const fx = p0[0] - 0.6, fz = p0[1] + 2.0, post = new THREE.Group();
          post.add(mesh(AG.cyl(0.08, 0.11, 2.2, 5), wood, 0, 1.1, 0), mesh(AG.box(0.7, 0.07, 0.07), wood, 0.3, 2.1, 0));
          const lan = paperLantern(0xffb060); lan.position.set(0.6, 1.8, 0); post.add(lan);
          this.put(post, fx, fz, 0.4);
          this.block(fx, fz, 0.2);
        }
        const slope = Math.atan2(p1[2] - p0[2], Math.hypot(p1[0] - p0[0], p1[1] - p0[1]));
        Object.assign(sc, { lad, pivot, slope, len });
        this.setLadder(sc, 0);
      }
      return sc;
    });
  }

  setTreeLean(sc, k) {
    // upright (a little lean towards the channel) to lying across it
    sc.trunk.rotation.x = 0.18 + k * (Math.PI / 2 - 0.18 - 0.03);
    sc.trunk.position.y = 0.4 - k * 0.1;
  }
  setLadder(sc, k) {
    // pulled up: lying flat on the terrace, its foot sticking out over the edge; down: along the slope to the lane
    sc.lad.rotation.x = -0.02 + k * (sc.slope + 0.02);
    sc.lad.position.z = -1.6 * (1 - k);
    sc.lad.position.y = 0.12;
  }

  /** Open a shortcut (instant when loading a game). */
  setShortcut(id, on, instant = false) {
    const sc = this.shortcuts.find((s) => s.id === id);
    if (!sc) return;
    sc.open = on;
    setShortcutOpen(id, on);
    if (instant) { sc.k = on ? 1 : 0; this.poseShortcut(sc); }
  }
  poseShortcut(sc) {
    const k = sc.k, e = k * k * (3 - 2 * k);
    if (sc.kind === 'gate') { sc.bars.position.y = sc.y0 + e * 3.1; sc.handle.rotation.x = 0.9 - e * 1.8; }
    else if (sc.kind === 'tree') this.setTreeLean(sc, Math.min(1, k * k * 1.3));
    else this.setLadder(sc, e);
  }

  /** A secret found: it gives up its souls or flask (the glow goes out). */
  setSecretTaken(id, taken = true) {
    const s = this.secrets.find((q) => q.id === id);
    if (!s) return;
    s.taken = taken; s.glowMesh.visible = !taken; s.pool.visible = !taken;
  }

  /** The spire's doors: open (they swing in, light behind them) once all three seals are broken; instant on loading. */
  setSpireOpen(open, instant = false) {
    this.spireOpen = open;
    this.spireGlow.visible = open;
    if (instant) { this.spireDoorK = open ? 1 : 0; this.poseSpireDoor(); }
  }
  poseSpireDoor() { const k = this.spireDoorK, e = k * k * (3 - 2 * k); this.spireLeaves.forEach((p, i) => { p.rotation.y = (i ? -1 : 1) * e * 1.45; }); }

  /** Light a seal on the spire's door (phase 2: when a rival's altar is undone). */
  setSeal(id, open) {
    const s = this.seals[id];
    if (!s) return;
    s.open = open;
    const m = toon(s.col, { emissive: s.col, glow: open ? 2.6 : 0.7 });
    s.rune.material = m; s.mark.material = m;
  }

  // ---------- live things ----------

  /** Things that move or glow: shrine fires, braziers, the ring's runes, the fog walls, grass, light shafts. */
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
      this.addLive(g, s.x, s.z, 3);
      const L = this.live[this.live.length - 1];
      this.block(s.x, s.z, 0.95, true);
      this.fires.push(fire);
      return { ...s, g, fire, embers, pool, glowBed, lit: false, L };
    });
    // braziers round the ring (they light when the duel begins)
    this.braziers = [];
    for (const a of [Math.PI / 2 + 0.8, Math.PI / 2 - 0.8, Math.PI / 2 + 1.9, Math.PI / 2 - 1.9, -Math.PI / 2 + 0.75, -Math.PI / 2 - 0.75]) {
      const rr = ARENA.r - 0.9, [x, z] = ruinsXZ(Math.cos(a) * rr, -112 + Math.sin(a) * rr);
      const g = brazier();
      const fire = makeFire(0.8); fire.position.y = 1.15; fire.visible = false; g.add(fire);
      const pool = lightPool(3.2, 0xff8a3a, 0.45); pool.position.y = 0.03; pool.visible = false; g.add(pool);
      g.position.set(x, RY, z);
      this.addLive(g, x, z, 2);
      this.block(x, z, 0.55);
      this.fires.push(fire);
      this.braziers.push({ g, fire, pool });
    }
    // the runes in the middle of the ring
    this.runes = new THREE.Mesh(new THREE.CircleGeometry(3.4, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: runeTex(), color: new THREE.Color(0.09, 0.08, 0.13), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -6 }));
    this.runes.position.set(ARENA.x, RY + 0.02, ARENA.z);
    this.addLive(this.runes, ARENA.x, ARENA.z, 4);
    this.runeK = 0.18;
    this.duelOn = false;
    // the fog wall in the gateway: you walk through it into the ring; during the duel it holds
    const fh = (this.gateApex || 9.5) + 0.2;
    this.fogWall = makeFogWall(8.6, fh);
    this.fogWall.position.set(ARENA.gate[0], RY + fh / 2, ARENA.gate[1]);
    this.fogWall.rotation.y = RUINS_YAW;
    this.addLive(this.fogWall, ARENA.gate[0], ARENA.gate[1], 5);
    this.gateClosed = false;
    this.doors.push({ a: [ARENA.gate[0], ARENA.gate[1] - 4.3], b: [ARENA.gate[0], ARENA.gate[1] + 4.3], r: 0, kind: 'fog', inside: [1, 0], closed: () => this.gateClosed });
    // the back gate's bars (they rise into the arch when Morrow yields)
    this.bars = new THREE.Group();
    for (let i = -3; i <= 3; i++) this.bars.add(mesh(AG.cyl(0.06, 0.06, 4.6, 5), toon(IRON, { metal: 0.7, rough: 0.45 }), i * 0.5, 2.4, 0));
    this.bars.position.set(ARENA.back[0], RY, ARENA.back[1]);
    this.bars.rotation.y = RUINS_YAW;
    this.addLive(this.bars, ARENA.back[0], ARENA.back[1], 3);
    this.northOpen = false; this.barsK = 0;
    this.doors.push({ a: [ARENA.back[0], ARENA.back[1] - 2.6], b: [ARENA.back[0], ARENA.back[1] + 2.6], r: 0.1, kind: 'fog', inside: [-1, 0], band: 2, closed: () => this.barsK < 0.6 });
    // the reading hall: its fog wall, pale moon braziers round the ring, faint moon runes on the floor
    const rh = (this.readApex || 7) + 0.2;
    this.readWall = makeFogWall(4.4, rh);
    this.readWall.position.set(READ.x, 0.1 + rh / 2, READ.gateZ);
    this.addLive(this.readWall, READ.x, READ.gateZ, 3);
    this.readClosed = false;
    this.doors.push({ a: [READ.x - 3, READ.gateZ], b: [READ.x + 3, READ.gateZ], r: 0, kind: 'fog', inside: [0, -1], closed: () => this.readClosed });
    this.moonFires = [];
    for (const a of [-0.4, Math.PI + 0.4, -Math.PI / 2 - 0.9, -Math.PI / 2 + 0.9]) {
      const x = READ.x + Math.cos(a) * (READ.r - 0.9), z = READ.z + Math.sin(a) * (READ.r - 0.9);
      const g = brazier();
      const fire = makeFire(0.75, [[0x7ab0ff, 3], [0xa8d0ff, 3.4], [0xe0f0ff, 3.8]]); fire.position.y = 1.15; g.add(fire);
      const pool = lightPool(3, 0x8ab8ff, 0.4); pool.position.y = 0.03; g.add(pool);
      g.position.set(x, 0.15, z);
      this.addLive(g, x, z, 2);
      this.block(x, z, 0.55);
      this.fires.push(fire);
      this.moonFires.push({ fire, pool });
    }
    this.runes2 = new THREE.Mesh(new THREE.CircleGeometry(2.8, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: runeTex(), color: new THREE.Color(0.05, 0.07, 0.12), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -6 }));
    this.runes2.position.set(READ.x, 0.17, READ.z);
    this.addLive(this.runes2, READ.x, READ.z, 3);
    this.readK = 0.2; this.readOn = false;
    this.setReadDuel(false);
    // paper lanterns drifting over the water, each with a soft glow on the water below it
    this.lanterns = [];
    const lanterns = [[-6.5, -138, 3.8], [6.8, -141.5, 4.2], [-6, -150.5, 3.6], [5.6, -148.8, 4.0], [-4.4, -144.2, 4.6], [7.2, -155, 3.8], [-7.8, -155.6, 4.4], [4.6, -136.8, 4.8], [8, -118, 3.4], [22, -112, 3.0], [12, -100, 4.0], [26, -104, 3.6]].map(([lx, lz, y]) => [...libXZ(lx, lz), y, LIB.water]);
    // and a few over the mere, along the causeway (their glow on the water)
    for (const [x, z, y] of [[-132, 13, 3.4], [-146, -1, 3.8], [-176, 13, 3.6], [-190, 0, 3.2], [-155.5, 19, 2.8], [-220, 12, 3.6], [-230, 0, 3.2]]) lanterns.push([x, z, y, -1.2]);
    for (const [x, z, y, wy] of lanterns) {
      const l = paperLantern(); l.position.set(x, y, z);
      const pool = lightPool(1.6, 0xffb060, 0.16); pool.position.set(x, wy + 0.02, z);
      this.addLive(l, x, z, 1); this.addLive(pool, x, z, 1);
      this.lanterns.push({ l, x, y, z, ph: x * 1.7 + z });
    }
    // grass tufts on the floors (off the roads), one patch per region, drawn when near
    // (in patches of 40 m, so only the ones near are drawn)
    const green = [0x6a8a4c, 0x7a9050, 0x8a9256, 0x5f7f4a], amber = [0xb08a3c, 0xc09a48, 0x9a7a38, 0xa88440];
    this.grass = [];
    for (const [rect, region, cols, dens] of [[[-64, -66, 66, 66], 'hub', green, 0.2], [[-100, -250, 44, -44], 'ruins', green, 0.24], [[48, -100, 236, 80], 'terraces', amber, 0.16]]) {
      const [x0, z0, x1, z1] = rect, P = 40;
      for (let z = z0; z < z1; z += P) for (let x = x0; x < x1; x += P) {
        const g = this.makeGrass(Math.round(P * P * dens), [x, z, Math.min(x1, x + P), Math.min(z1, z + P)], region, cols);
        if (g) this.grass.push(g);
      }
    }
    // light shafts slanting through the ruins, the library and the terraces
    this.shafts = [];
    for (const [x, z, w, h] of this.shaftSpots) {
      const s = lightShaft(w, h, 0.05);
      s.position.set(x, heightAt(x, z) + h * 0.42, z);
      s.rotation.set(0, -0.5, 0.42);
      this.addLive(s, x, z, 3);
      this.shafts.push(s);
    }
  }

  makeGrass(n, [x0, z0, x1, z1], region, colors) {
    const r = seeded(11 + Math.abs(Math.round(x0 * 31 + z0 * 7)));
    // one blade (and one material) for all the patches
    if (!this.blade) this.blade = this.makeBlade();
    const blade = this.blade;
    const im = new THREE.InstancedMesh(blade, this.grassMat ??= new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 1 }), n);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), v = new THREE.Vector3(), sc = new THREE.Vector3(), c = new THREE.Color();
    const gi = {}, tmp = { d: 0, h: 0, w: 0 };
    let k = 0;
    for (let tries = 0; tries < n; tries++) {
      const x = x0 + r() * (x1 - x0), z = z0 + r() * (z1 - z0);
      if (outside(x, z, true) > -0.3) continue;
      groundAt(x, z, gi);
      const s0 = gi.shape;
      if (!s0 || s0.region !== region || s0.flat || s0.ground === 'stone' || s0.ground === 'road' || s0.ground === 'flag') continue;
      if (s0.kind === 'path') { s0.ev(x, z, tmp); if (tmp.w + tmp.d < 2.1) continue; }
      if (Math.abs(z - STREAM.z) < STREAM.w + 0.6 && x > STREAM.x0 - 2 && x < STREAM.x1 + 2) continue;
      if (this.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.2)) continue;
      e.set(0, r() * 6, 0); q.setFromEuler(e);
      const s = 0.6 + r() * 0.6;
      sc.set(s, s * (0.7 + r() * 0.6), s);
      m4.compose(v.set(x, heightAt(x, z) - 0.02, z), q, sc);
      im.setMatrixAt(k, m4);
      im.setColorAt(k, c.setHex(colors[Math.floor(r() * colors.length)]));
      k++;
    }
    if (k === 0) { im.dispose(); return null; }
    im.count = k;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    this.addLive(im, (x0 + x1) / 2, (z0 + z1) / 2, Math.hypot(x1 - x0, z1 - z0) / 2);
    return im;
  }

  makeBlade() {
    const blade = new THREE.BufferGeometry();
    const pos = [], col = [];
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * Math.PI, c = Math.cos(a), s = Math.sin(a), w = 0.16, w2 = 0.07, h = 0.26, lean = 0.06;
      pos.push(-c * w, 0, -s * w, c * w, 0, s * w, c * w2 + lean, h * 0.75, s * w2,
        -c * w, 0, -s * w, c * w2 + lean, h * 0.75, s * w2, -c * w2 + lean, h, -s * w2);
      col.push(0.7, 0.75, 0.6, 0.7, 0.75, 0.6, 1.25, 1.25, 1.05, 0.7, 0.75, 0.6, 1.25, 1.25, 1.05, 1.3, 1.3, 1.1);
    }
    blade.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    blade.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    blade.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(pos.length / 3).fill([0, 1, 0]).flat(), 3));
    return blade;
  }

  setShrineLit(id, lit) {
    const s = this.shrines.find((q) => q.id === id);
    if (!s) return;
    s.lit = lit;
    // unlit, the ash still smoulders: a few faint embers and a dim glow on the ground show where the shrine is
    s.fire.visible = lit; s.embers.visible = true; s.pool.visible = true;
    s.embers.material.opacity = lit ? 1 : 0.5;
    s.pool.material.opacity = lit ? 0.5 : 0.2;
    s.glowBed.material = toon(0x3a1a10, { emissive: 0xff4010, glow: lit ? 2 : 0.5 });
  }

  /** The duel: the braziers flare up and the runes glow. */
  setDuel(on) { this.duelOn = on; for (const b of this.braziers) { b.fire.visible = on; b.pool.visible = on; } }
  /** The fog wall: there while the rival waits (gone once he has yielded). */
  setFogWall(on) { this.fogWall.visible = on; this.fogOn = on; }
  setGate(closed) { this.gateClosed = closed; }
  /** The ring's back gate: open (the bars rise) once Morrow has yielded; instant when loading a game. */
  setNorthGate(open, instant = false) { this.northOpen = open; if (instant) { this.barsK = open ? 1 : 0; this.bars.position.y = RY + this.barsK * 4.3; } }
  /** The reading hall: its fog wall (gone once Quill has yielded), the wall holding during the duel, the duel's light. */
  setReadWall(on) { this.readWall.visible = on; this.readOn2 = on; }
  setReadGate(closed) { this.readClosed = closed; }
  setReadDuel(on) { this.readOn = on; for (const m of this.moonFires) { m.fire.visible = on; m.pool.visible = on; } }
  setQuality(q) { for (const g of this.grass) g.visible = q !== 'low'; for (const s of this.shafts) s.visible = q !== 'low'; }

  update(dt) {
    this.t += dt;
    const t = this.t;
    for (const f of this.fires) {
      if (!f.visible || !shown(f)) continue;
      for (const tg of f.userData.tongues) {
        const k = 0.75 + 0.35 * Math.sin(t * 11 + tg.userData.ph) + 0.15 * Math.sin(t * 23 + tg.userData.ph * 2);
        tg.scale.set(1, k, 1);
        tg.position.y = 0.3 * k;
        tg.rotation.z = Math.sin(t * 5 + tg.userData.ph) * 0.15;
      }
    }
    for (const s of this.shrines) {
      if (!s.L.on) continue;
      const p = s.embers.geometry.attributes.position, a = p.array, sp = s.lit ? 1 : 0.4;
      for (let i = 0; i < a.length; i += 3) {
        a[i + 1] += dt * (0.6 + (i % 7) * 0.08) * sp;
        a[i] += Math.sin(t * 2 + i) * dt * 0.15;
        if (a[i + 1] > 3.2) { a[i + 1] = 0.3; a[i] = (Math.random() - 0.5) * 0.8; a[i + 2] = (Math.random() - 0.5) * 0.8; }
      }
      p.needsUpdate = true;
      s.pool.material.opacity = s.lit ? 0.5 + Math.sin(t * 9) * 0.04 + Math.sin(t * 17) * 0.03 : 0.18 + Math.sin(t * 2.3) * 0.04;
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
    // the back gate's bars rise slowly into the arch
    const bk = this.northOpen ? 1 : 0;
    if (this.barsK !== bk) { this.barsK += Math.sign(bk - this.barsK) * Math.min(Math.abs(bk - this.barsK), dt * 0.4); this.bars.position.y = RY + this.barsK * 4.3; }
    this.readK += ((this.readOn ? 1 : 0.2) - this.readK) * Math.min(1, dt * 2);
    const rp = this.readOn ? 1.5 + Math.sin(t * 2.4) * 0.25 : 1;
    this.runes2.material.color.setRGB(0.4 * this.readK * rp, 0.55 * this.readK * rp, 0.9 * this.readK * rp);
    this.runes2.rotation.y -= dt * 0.04;
    if (this.readWall.visible) { this.readWall.material.uniforms.t.value = t + 7; this.readWall.material.uniforms.strength.value = this.readClosed ? 1.5 : 1; }
    for (const L of this.lanterns) { if (!shown(L.l)) continue; L.l.position.y = L.y + Math.sin(t * 0.8 + L.ph) * 0.18; L.l.rotation.y = t * 0.2 + L.ph; L.l.position.x = L.x + Math.sin(t * 0.3 + L.ph) * 0.3; }
    // the shortcuts open over a second or two
    for (const sc of this.shortcuts) {
      const want = sc.open ? 1 : 0;
      if (sc.k !== want) { sc.k += Math.sign(want - sc.k) * Math.min(Math.abs(want - sc.k), dt * (sc.kind === 'gate' ? 0.6 : 0.8)); this.poseShortcut(sc); }
    }
    for (const s of this.secrets) if (!s.taken && shown(s.g)) { s.glowMesh.position.y = (s.kind === 'cache' ? 0.98 : 0.96) + Math.sin(t * 2 + s.x) * 0.04; s.pool.material.opacity = 0.3 + Math.sin(t * 3 + s.z) * 0.06; }
    for (const a of this.anim) a(dt, t);
    if (this.towerFloor) updateTower(this, dt, t);
    const dk = this.spireOpen ? 1 : 0;
    if (this.spireDoorK !== dk) { this.spireDoorK += Math.sign(dk - this.spireDoorK) * Math.min(Math.abs(dk - this.spireDoorK), dt * 0.35); this.poseSpireDoor(); }
    const sp = this.spire.userData;
    sp.ring.rotation.z += dt * 0.15;
    sp.orb.position.y = sp.top + Math.sin(t * 0.6) * 0.8;
    this.water.position.x = this.waterX + Math.sin(t * 0.5) * 0.15;
  }

  /** Push a walker of radius r out of the obstacles, the walkable space's edge and the closed gates and fog walls. */
  collide(p, r = 0.45) {
    for (const o of this.obstacles) {
      const dx = p.x - o.x, dz = p.z - o.z;
      if (Math.abs(dx) > o.r + r || Math.abs(dz) > o.r + r) continue;
      const d = Math.hypot(dx, dz), min = o.r + r;
      if (d < min && d > 1e-4) { p.x = o.x + (dx / d) * min; p.z = o.z + (dz / d) * min; }
    }
    // the slopes: step back towards the walkable space until inside (they rise steeply: you see them)
    for (let i = 0; i < 6 && outside(p.x, p.z) > -r * 0.5; i++) {
      const e = 0.05, o = outside(p.x, p.z);
      const gx = (outside(p.x + e, p.z) - outside(p.x - e, p.z)) / (2 * e), gz = (outside(p.x, p.z + e) - outside(p.x, p.z - e)) / (2 * e);
      const gl = Math.hypot(gx, gz) || 1;
      p.x -= (gx / gl) * (o + r * 0.5 + 0.01); p.z -= (gz / gl) * (o + r * 0.5 + 0.01);
    }
    // gates and fog walls: a fog wall pushes you back in (to its inside); bars hold you on the side you are on
    for (const d of this.doors) {
      if (!d.closed()) continue;
      const [ax, az] = d.a, [bx, bz] = d.b, lx = bx - ax, lz = bz - az, L = Math.hypot(lx, lz), ux = lx / L, uz = lz / L;
      const rx = p.x - ax, rz = p.z - az, along = rx * ux + rz * uz;
      if (along < -r || along > L + r) continue;
      let nx = -uz, nz = ux; // the line's normal
      if (d.kind === 'fog') {
        if (nx * d.inside[0] + nz * d.inside[1] < 0) { nx = -nx; nz = -nz; }
        const s = rx * nx + rz * nz, lim = d.r + r + 0.2;
        if (s > -(d.band ?? 0.6) && s < lim) { p.x += nx * (lim - s); p.z += nz * (lim - s); }
      } else {
        const s = rx * nx + rz * nz, lim = d.r + r + 0.05, sg = s >= 0 ? 1 : -1;
        if (Math.abs(s) < lim) { p.x += nx * (sg * lim - s); p.z += nz * (sg * lim - s); }
      }
    }
  }
}

export { sharedGeo, smooth };
