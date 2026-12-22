import { WALK, DECKS, PITS, STREAM, POOLS, HUB, hubR, LIB, READ, LIB_O, SHORTCUTS, ARENA, REGIONS } from './layout.js';
import { inTower, towerAt } from './towermap.js';

// The ground of the whole map, from the layout's shapes. The walkable space is the union of the WALK shapes (and
// the decks, and any opened shortcut); outside(x, z) is how far outside it a point is (0 or less: inside). Outside it
// the ground rises into cliffs you can see, or falls into a pit (water, a gorge). Heights are worked out once on a
// 1 m grid (the ground's mesh is drawn from the same grid, so feet stand on what you see); decks (bridges, the tree,
// the ladder) lie over it.

export function noise(x, z) { return Math.sin(x * 0.31 + z * 0.17) * 0.5 + Math.sin(x * 0.13 - z * 0.29) * 0.6 + Math.sin(x * 0.7 + z * 0.5) * 0.12; }
export function smooth(a, b, x) { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

/** The grid the heights are kept on (and the ground's tiles are cut from). */
export const GRID = { x0: -330, x1: 320, z0: -270, z1: 100, step: 1 };
const CAP = { hub: 6, ruins: 6, library: 8, terraces: 5 };

// ---- shapes: each evaluates to { d: signed distance (negative inside), h: its floor there } ----

const lib = { d: 0, h: 0, depth: 0 };

/** A polyline with a half width (per point or one for all) and a height per point; flat ends. */
function makePath(s) {
  const pts = s.pts, n = pts.length, ws = Array.isArray(s.w) ? s.w : pts.map(() => s.w);
  const segs = [];
  for (let i = 0; i < n - 1; i++) {
    const [ax, az, ah = 0] = pts[i], [bx, bz, bh = 0] = pts[i + 1], dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz) || 1e-6;
    segs.push({ ax, az, ah, bh, dx: dx / L, dz: dz / L, L, wa: ws[i], wb: ws[i + 1], first: i === 0, last: i === n - 2 });
  }
  return (x, z, out) => {
    let best = Infinity, bh = 0, bw = 0;
    for (const g of segs) {
      const rx = x - g.ax, rz = z - g.az, u = rx * g.dx + rz * g.dz, t = Math.min(1, Math.max(0, u / g.L));
      const w = g.wa + (g.wb - g.wa) * t, perp = Math.abs(rx * g.dz - rz * g.dx);
      let d;
      if (u < 0 && g.first) d = Math.max(perp - w, -u);
      else if (u > g.L && g.last) d = Math.max(perp - w, u - g.L);
      else { const cx = g.ax + g.dx * g.L * t, cz = g.az + g.dz * g.L * t; d = Math.hypot(x - cx, z - cz) - w; }
      if (d < best) { best = d; bh = g.ah + (g.bh - g.ah) * t; bw = w; }
    }
    out.d = best; out.h = bh; out.w = bw;
    return out;
  };
}

function makeDisc(s) {
  return (x, z, out) => { out.d = Math.hypot(x - s.x, z - s.z) - s.r; out.h = s.h; out.w = s.r; return out; };
}

function makeHub(s) {
  return (x, z, out) => {
    const r = Math.hypot(x - HUB.x, z - HUB.z), a = Math.atan2(z - HUB.z, x - HUB.x);
    out.d = Math.max(r - hubR(a), HUB.crag - r); out.h = s.h; out.w = 20;
    return out;
  };
}

// The Drowned Library (in its old frame: x across, z from the way in at -124 north to the apse behind the reading hall).
// The way in, the middle aisle, one cross aisle and the north landing are dry; between them the floor sank and the
// water stands knee deep.
const L0 = { z0: -131, z1: -157, hw: 10, rz: -170, rr: 9.5 };
function dryness(x, z) { return Math.max(z + 136.5, 1.9 - Math.abs(x), 1.7 - Math.abs(z + 146.5), -153.5 - z); }
function libLocal(x, z) { return [x - LIB_O.x, z - LIB_O.z]; }
function libSdf(lx, lz) {
  return Math.min(
    lz < -117 && lz > -132 ? Math.max(Math.abs(lx) - 2.0, lz + 117) : 99, // the way in from the flooded quarter
    Math.max(Math.abs(lx) - L0.hw, lz - L0.z0, L0.z1 - lz), // the hall
    Math.max(Math.abs(lx) - 2.0, lz - L0.z1 - 1, L0.rz + L0.rr - 0.6 - lz), // the doorway to the reading hall
    Math.hypot(lx, lz - L0.rz) - L0.rr, // the reading hall
    Math.max(Math.abs(lx) - 1.5, lz - (L0.rz - L0.rr + 0.8), -181 - lz), // the north door of the reading hall
    Math.hypot(lx, lz + 183.2) - 2.9); // the apse behind it (the altar)
}
function libFloorLocal(lx, lz) {
  if (Math.hypot(lx, lz - L0.rz) < L0.rr + 0.4 || lz < L0.rz) return 0.15;
  if (Math.abs(lx) < 2.4 && lz <= L0.z1 + 0.5) return 0.15;
  if (lz > L0.z0) return 0.15; // the way in
  const d = dryness(lx, lz);
  return d >= 0 ? 0.08 : 0.08 - 0.58 * smooth(0, 0.7, -d);
}
function makeLib() {
  return (x, z, out) => { const [lx, lz] = libLocal(x, z); out.d = libSdf(lx, lz); out.h = libFloorLocal(lx, lz); out.w = 3; return out; };
}
/** The flooded quarter's floor: dry stone, and the wading pools sunk into it. */
function poolDepth(x, z) {
  let d = -99;
  for (const p of POOLS) d = Math.max(d, p.r - Math.hypot(x - p.x, z - p.z));
  return d; // >0: inside a pool, by this much
}

function makeShape(s) {
  const ev = s.kind === 'path' ? makePath(s) : s.kind === 'disc' ? makeDisc(s) : s.kind === 'hub' ? makeHub(s) : makeLib(s);
  let fn = ev;
  if (s.quarter) fn = (x, z, out) => { ev(x, z, out); const p = poolDepth(x, z); if (p > 0) out.h = 0.08 - 0.58 * smooth(0, 0.7, p); return out; };
  // a bounding box for the buckets (a disc or the points' box, grown by the widest width)
  let bb;
  if (s.kind === 'disc') bb = [s.x - s.r, s.z - s.r, s.x + s.r, s.z + s.r];
  else if (s.kind === 'path') { const w = Math.max(...[].concat(s.w)); bb = [Math.min(...s.pts.map((p) => p[0])) - w, Math.min(...s.pts.map((p) => p[1])) - w, Math.max(...s.pts.map((p) => p[0])) + w, Math.max(...s.pts.map((p) => p[1])) + w]; }
  else if (s.kind === 'hub') bb = [HUB.x - HUB.r - 5, HUB.z - HUB.r - 5, HUB.x + HUB.r + 5, HUB.z + HUB.r + 5];
  else bb = [LIB_O.x - 12, LIB_O.z - 190, LIB_O.x + 12, LIB_O.z - 115];
  return { ...s, ev: fn, bb, cap: s.cap ?? CAP[s.region] ?? 6 };
}

export const SHAPES = WALK.map(makeShape);
const DECK_SHAPES = DECKS.map((d) => ({ ...makeShape({ ...d, kind: 'path', ground: 'wood' }), deck: true }));
/** The shortcuts' own walkable shapes (open: walkable, and their deck's floor). */
const SC_SHAPES = SHORTCUTS.filter((s) => s.deck).map((s) => ({ id: s.id, kind: s.kind, ...makeShape({ ...s.deck, kind: 'path', region: s.region, ground: 'wood' }) }));
const PIT_SHAPES = PITS.map((p) => ({ ...p, ev: p.kind === 'disc' ? makeDisc({ ...p, h: p.bottom }) : makePath({ ...p, pts: p.pts.map(([x, z]) => [x, z, p.bottom]) }) }));
// the decks carve a trench under themselves (the ground falls away below a bridge)
for (const d of DECK_SHAPES) PIT_SHAPES.push({ id: d.id, ev: makePath({ ...d, w: d.w + 0.8 }), bottom: (d.pts[0][2] + d.pts[d.pts.length - 1][2]) / 2 - 3.5, deck: true });

// ---- buckets: for each 8 m cell, the shapes that can be the nearest (or near it) anywhere in the cell ----
const CELL = 8, BX = Math.ceil((GRID.x1 - GRID.x0) / CELL), BZ = Math.ceil((GRID.z1 - GRID.z0) / CELL);
const tmp = { d: 0, h: 0, w: 0 };
function bucketsFor(list, margin) {
  const out = new Array(BX * BZ);
  const half = CELL * 0.7072;
  for (let j = 0; j < BZ; j++) for (let i = 0; i < BX; i++) {
    const cx = GRID.x0 + (i + 0.5) * CELL, cz = GRID.z0 + (j + 0.5) * CELL;
    const ds = list.map((s) => s.ev(cx, cz, tmp).d);
    const up = Math.min(...ds) + half;
    out[j * BX + i] = list.filter((s, k) => ds[k] - half <= up + margin);
  }
  return out;
}
const WALK_B = bucketsFor([...SHAPES, ...DECK_SHAPES], 2);
const TERR_B = bucketsFor(SHAPES, 14);
const cellOf = (x, z) => {
  const i = Math.floor((x - GRID.x0) / CELL), j = Math.floor((z - GRID.z0) / CELL);
  if (i < 0 || j < 0 || i >= BX || j >= BZ) return null;
  return j * BX + i;
};

// ---- the shortcuts' state (open: their decks are walkable) ----
const open = new Set();
export function setShortcutOpen(id, on) { if (on) open.add(id); else open.delete(id); }
export function shortcutOpen(id) { return open.has(id); }

/** A smooth union: where two shapes meet, the corner between them is filled (no notch to snag on). */
const SK = 1.2;
function smin(a, b) { const h = Math.max(SK - Math.abs(a - b), 0) / SK; return Math.min(a, b) - h * h * SK * 0.25; }
/** How far outside the walkable space (0 or less: inside). static: without the opened shortcuts. */
export function outside(x, z, stat = false) {
  if (inTower(x)) return towerAt(x, z).d; // (inside the Soulspire: towermap.js)
  const c = cellOf(x, z);
  let d = 60;
  if (c !== null) for (const s of WALK_B[c]) d = smin(d, s.ev(x, z, tmp).d);
  if (!stat) for (const s of SC_SHAPES) if (open.has(s.id)) d = smin(d, s.ev(x, z, tmp).d);
  return d;
}
const TOWER_SHAPE = { region: 'spire', kind: 'tower', ground: 'stone', flat: true };
/** The walkable shape nearest (x, z) (the one you are in). */
export function shapeAt(x, z) {
  if (inTower(x)) return TOWER_SHAPE;
  const c = cellOf(x, z);
  let d = Infinity, best = null;
  if (c !== null) for (const s of TERR_B[c]) { const v = s.ev(x, z, tmp).d; if (v < d) { d = v; best = s; } }
  return best;
}
export function regionAt(x, z) { return shapeAt(x, z)?.region ?? 'hub'; }

// ---- the ground's height (worked out from the shapes; kept on the grid) ----
const ev2 = { d: 0, h: 0, w: 0 };
function cliff(o, cap, x, z) {
  const oc = Math.min(o, cap);
  return oc * oc * 0.35 + oc * 0.9 + noise(x * 2, z * 2) * Math.min(1, o) * 0.8 + (o > cap ? noise(x * 0.5, z * 0.5) * 2.5 * smooth(cap, cap + 6, o) : 0);
}
const info = { o: 0, shape: null, f: 0, pit: 99, pitShape: null };
/** The ground as built (no shortcuts): height, and what it is (for its colour). */
export function groundAt(x, z, out = info) {
  const c = cellOf(x, z), list = c === null ? SHAPES : TERR_B[c];
  let dmin = Infinity, best = null, du = 60;
  const ds = [];
  for (const s of list) { s.ev(x, z, ev2); ds.push([ev2.d, ev2.h, s]); du = smin(du, ev2.d); if (ev2.d < dmin) { dmin = ev2.d; best = s; } }
  const k = 1 + Math.min(3, 0.4 * Math.max(0, dmin));
  let sw = 0, f = 0, cap = 0, bump = 0, fall = 0;
  for (const [d, h, s] of ds) {
    if (d > dmin + 6 * k) continue;
    const w = Math.exp(-(d - dmin) / k);
    sw += w; f += w * h; cap += w * s.cap; bump += w * (s.flat ? 0 : 1); fall += w * (s.fall || 0);
  }
  f /= sw; cap /= sw; bump /= sw; fall /= sw;
  let h = f + noise(x, z) * 0.35 * bump * (dmin < 0 ? 1 : 1);
  // the stream across the ruins' valley: a shallow bed
  if (x > STREAM.x0 - 4 && x < STREAM.x1 + 4 && Math.abs(z - STREAM.z) < STREAM.w + 1) h -= Math.max(0, 1 - Math.abs(z - STREAM.z) / (STREAM.w + 1)) * 0.55;
  // pits (and the trenches under the decks)
  let pd = 99, pit = null;
  for (const p of PIT_SHAPES) { const v = p.ev(x, z, ev2).d; if (v < pd) { pd = v; pit = p; } }
  if (du > 0) {
    // (a lookout's ground falls away below it, so you see out over the land, before the far hills rise)
    const up = h + cliff(du, cap, x, z) - (fall ? fall * smooth(0.4, 7, du) * (1 - smooth(40, 90, du)) : 0);
    if (pd < 3) {
      const down = Math.max(pit.bottom + noise(x * 1.7, z * 1.7) * 0.25, f - 0.25 - du * 2.6);
      // next to the walkable space the ground always falls first (a pit's edge never reads as flat ground you cannot
      // step on); farther out it may rise again into the cliff
      const kk = 1 - Math.min(1, (1 - smooth(-0.3, 3, pd)) * (1 + 3 * (1 - smooth(1.2, 3.2, du))));
      h = down + (up - down) * kk;
    } else h = up;
  }
  out.o = du; out.shape = best; out.f = f; out.pit = pd; out.pitShape = pit;
  return h;
}

// the grid of heights (worked out the first time it is needed)
const NX = Math.round((GRID.x1 - GRID.x0) / GRID.step) + 1, NZ = Math.round((GRID.z1 - GRID.z0) / GRID.step) + 1;
let HG = null;
function grid() {
  if (HG) return HG;
  HG = new Float32Array(NX * NZ);
  for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) HG[j * NX + i] = groundAt(GRID.x0 + i * GRID.step, GRID.z0 + j * GRID.step);
  return HG;
}
export function gridHeights() { return { h: grid(), nx: NX, nz: NZ }; }

/** The ground's height on the grid, on the same two triangles per square the mesh is drawn with. */
function gridAt(x, z) {
  const g = grid(), fx = (x - GRID.x0) / GRID.step, fz = (z - GRID.z0) / GRID.step;
  const i = Math.floor(fx), j = Math.floor(fz);
  if (i < 0 || j < 0 || i >= NX - 1 || j >= NZ - 1) return groundAt(x, z);
  const u = fx - i, v = fz - j, a = g[j * NX + i], b = g[(j + 1) * NX + i], c = g[(j + 1) * NX + i + 1], d = g[j * NX + i + 1];
  // squares split from (i, j+1) to (i+1, j): triangles a-b-d and b-c-d
  return u + v <= 1 ? a + (d - a) * u + (b - a) * v : c + (b - c) * (1 - u) + (d - c) * (1 - v);
}

/** The height of the ground (or of the deck you stand on) at (x, z). */
export function heightAt(x, z) {
  if (inTower(x)) return towerAt(x, z).h;
  for (const s of DECK_SHAPES) { const e = s.ev(x, z, tmp); if (e.d < 0.3) return e.h; }
  for (const s of SC_SHAPES) if (open.has(s.id)) { const e = s.ev(x, z, tmp); if (e.d < 0.3) return e.h; }
  return gridAt(x, z);
}

/** On a bridge, a jetty, a fallen tree or a ladder (wood under your feet). */
export function onDeck(x, z) {
  if (inTower(x)) return false;
  for (const s of DECK_SHAPES) if (s.ev(x, z, tmp).d < 0.3) return true;
  for (const s of SC_SHAPES) if (open.has(s.id) && s.ev(x, z, tmp).d < 0.3) return true;
  return false;
}

// ---- places ----
export function inArena(x, z) { return Math.hypot(x - ARENA.x, z - ARENA.z) < ARENA.r; }
export function inRead(x, z) { return Math.hypot(x - READ.x, z - READ.z) < READ.r; }
/** In the library hall (its walls, not the way in or the reading hall). */
export function inLibrary(x, z) { return Math.abs(x - LIB.x) < LIB.hw && z < LIB.z0 && z > LIB.z1; }
/** In knee-deep water (wading: slower): the library's sunken aisles and the flooded quarter's pools. */
export function inWater(x, z) {
  const [lx, lz] = libLocal(x, z);
  if (Math.abs(lx) < L0.hw + 0.5 && lz < L0.z0 && lz > L0.z1 && dryness(lx, lz) < -0.45) return true;
  return poolDepth(x, z) > 0.45;
}
export { REGIONS };
