import * as THREE from 'three';
import { toon, sharedGeo } from '../core/palette.js';
import { column, rubble, cliffRock, banner, bookshelf, lectern, paperLantern, mesh, AG, STONE_L, IRON } from './arch.js';
import { lightPool, makeFogWall, flagstoneTex, runeTex, softDot } from './look.js';
import { FLOORS, FLOOR, HALL, WALL, STAIR, DOORW, CROWN_R, VEIL, SCALES, LOOKS, LAMPS, TOWER_SHRINE, at, stairY } from './towermap.js';

// The inside of the Soulspire, as built (towermap.js says where, spire.js plays it): three round halls, each with its
// own look (the mossy echo hall, the amber hall, the open gallery), the stairs that wind round the tower's outside
// from one to the next, and the crown under the open sky with the great lamp over it. Static parts go into the
// world's tiles like everything else (merged, drawn when near); veils, bars, scales and lamps are live. The vale seen
// from up there is one small mesh cut from the ground's own heights (makeVale), moved under the floor you are on.

const D = Math.PI / 180;
const LOOK = {
  moss: { wall: 0x5d6b62, dark: 0x3f4a46, trim: 0x86948a, floor: 0xa9b8a6, light: 0x9cffb0 },
  amber: { wall: 0x7c6048, dark: 0x54402f, trim: 0xa88660, floor: 0xd8bc94, light: 0xffb050 },
  gallery: { wall: 0x666a86, dark: 0x454860, trim: 0x9aa0c0, floor: 0xb4bcd8, light: 0xdfe8ff },
  crown: { wall: 0x7d7892, dark: 0x4e4a60, trim: 0xb0aac8, floor: 0xd0c8dc, light: 0xffe0a0 },
};
export const LAMP_COL = { morrow: 0x9cffb0, quill: 0xdfe8ff, third: 0xffb050 };
const st = (c) => toon(c, { flat: true, rough: 0.94 });
const angd = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));

/** A curved wall round (0,0) at radius r from y0 to y1, facing in (-1) or out (1), with gaps { a, half (rad), y0, y1 }. */
function arcWall(r, y0, y1, face, gaps = [], n = 40, a0 = 0, a1 = Math.PI * 2) {
  const cuts = [];
  for (let i = 0; i <= n; i++) cuts.push(a0 + ((a1 - a0) * i) / n);
  for (const g of gaps) for (const e of [g.a - g.half, g.a + g.half]) { let q = e; while (q < a0) q += Math.PI * 2; while (q > a0 + Math.PI * 2) q -= Math.PI * 2; if (q < a1) cuts.push(q); }
  cuts.sort((p, q) => p - q);
  const pos = [];
  const quad = (p, q, lo, hi) => {
    if (hi - lo < 0.01) return;
    const A = [Math.sin(p) * r, lo, Math.cos(p) * r], B = [Math.sin(q) * r, lo, Math.cos(q) * r], C = [B[0], hi, B[2]], E = [A[0], hi, A[2]];
    if (face > 0) pos.push(...A, ...B, ...C, ...A, ...C, ...E); else pos.push(...A, ...C, ...B, ...A, ...E, ...C);
  };
  for (let i = 0; i < cuts.length - 1; i++) {
    const p = cuts[i], q = cuts[i + 1];
    if (q - p < 1e-4) continue;
    const m = (p + q) / 2, open = gaps.filter((g) => Math.abs(angd(m, g.a)) < g.half - 1e-5).sort((a, b) => a.y0 - b.y0);
    let y = y0;
    for (const g of open) { quad(p, q, y, Math.max(y, Math.min(y1, g.y0))); y = Math.max(y, g.y1); }
    quad(p, q, y, y1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** A shaft of light, bright at the top, gone at the floor. */
function shaftGeo(a, b, h) {
  const g = new THREE.CylinderGeometry(a, b, h, 24, 6, true), p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) { const k = Math.max(0, (p.getY(i) / h + 0.5)) ** 1.6; c.set([k, k, k], i * 3); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}

/** A shape turned to direction a at radius r (its front, +z, towards the outside). */
const place = (o, a, r, y) => { o.position.set(Math.sin(a) * r, y, Math.cos(a) * r); o.rotation.y = a; return o; };
const DH = 5.4; // the doorways' height

export function buildTower(W) {
  const T = W.tower = { veils: [], bars: {}, scales: [], lamps: {}, looks: [], anim: [] };
  let seed = 77; const rand = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  /** One tile per floor would be too big to merge by hand: put() sorts by where a thing's middle is. */
  const putAt = (f, o, a, r, y) => { const p = at(f, a, r); W.put(o, p.x, p.z, a, y); return o; };
  const whole = (f, geo, mat, cast = false) => W.put(mesh(geo, mat, 0, 0, 0, cast), f.cx, f.cz, 0, 0);
  const flag = flagstoneTex();

  for (const f of FLOORS) {
    const L = LOOK[f.id], y = f.y, wall = st(L.wall), dark = st(L.dark), trim = st(L.trim);
    const R = f.crown ? CROWN_R : HALL;
    // ---- the floor ----
    const fl = new THREE.Mesh(new THREE.CircleGeometry(R + 0.3, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: flag, color: L.floor, roughness: 0.92 }));
    fl.position.set(f.cx, y, f.cz); fl.receiveShadow = true;
    W.addLive(fl, f.cx, f.cz, R);
    const rune = new THREE.Mesh(new THREE.CircleGeometry(f.crown ? 5 : 3.4, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: runeTex(), color: L.light, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -4 }));
    rune.position.set(f.cx, y + 0.03, f.cz); rune.renderOrder = 1;
    W.addLive(rune, f.cx, f.cz, 4);
    T[`rune_${f.id}`] = rune;
    /** A doorway through the wall in direction a: threshold, sides, a lintel, an arch in front of each face. */
    const doorway = (a, yy, r0, r1, faces) => {
      const g = new THREE.Group(), len = r1 - r0, mid = (r0 + r1) / 2;
      g.add(mesh(AG.box(DOORW * 2 + 0.5, 0.4, len), st(L.dark), 0, -0.2, 0));
      for (const s of [-1, 1]) g.add(mesh(AG.box(0.5, DH, len), st(L.wall), s * (DOORW + 0.25), DH / 2, 0));
      g.add(mesh(AG.box(DOORW * 2 + 1.0, 0.6, len), st(L.wall), 0, DH + 0.3, 0));
      for (const z of faces) {
        for (const s of [-1, 1]) g.add(mesh(AG.box(0.55, DH + 0.2, 0.5), trim, s * (DOORW + 0.35), DH / 2, z - mid), mesh(AG.box(0.8, 0.4, 0.7), dark, s * (DOORW + 0.35), 0.2, z - mid));
        for (const s of [-1, 1]) { const b = mesh(AG.box(2.0, 0.5, 0.55), trim, s * 0.85, DH - 0.35, z - mid); b.rotation.z = -s * 0.5; g.add(b); }
        g.add(mesh(AG.box(0.6, 0.8, 0.65), trim, 0, DH + 0.3, z - mid));
      }
      putAt(f, g, a, mid, yy);
    };
    /** A curtain of light in a doorway, with the light behind it (you cannot see through to where the next floor is not). */
    const veil = (a, r, yy, away) => {
      const g = new THREE.Group(), fog = makeFogWall(DOORW * 2 + 0.2, DH);
      fog.material.uniforms.strength.value = 1.5;
      fog.position.y = DH / 2; g.add(fog);
      const back = mesh(sharedGeo('twVeil', () => new THREE.PlaneGeometry(DOORW * 2 + 0.3, DH)), toon(0xffe9c0, { emissive: 0xffdca0, glow: 0.55, side: THREE.DoubleSide, fog: false }), 0, DH / 2, away * 0.25, false);
      g.add(back);
      const pool = lightPool(2.6, 0xffd890, 0.5); pool.position.set(0, 0.05, -away * 0.8); g.add(pool);
      const p = at(f, a, r);
      g.position.set(p.x, yy, p.z); g.rotation.y = a;
      W.addLive(g, p.x, p.z, 3);
      T.veils.push(fog);
    };
    if (f.crown) { buildCrown(W, T, f, L, { putAt, whole, veil, rand }); continue; }

    // ---- the hall's walls, inside and out, with the doors cut in ----
    const half = Math.asin((DOORW + 0.1) / HALL), end = f.out + STAIR.sweep, H = 8.6;
    const inGaps = [{ a: f.in, half, y0: y, y1: y + DH }, { a: f.out, half, y0: y, y1: y + DH }];
    const outGaps = [{ a: f.out, half: half * 0.88, y0: y, y1: y + DH }, { a: end, half: half * 0.88, y0: f.top, y1: f.top + DH }];
    if (f.id === 'gallery') {
      // the open gallery: tall windows all round but where the stair starts to climb and the shrine stands
      for (let d = 5; d < 360; d += 16) {
        const a = d * D;
        if (Math.abs(angd(a, f.in)) < 0.3 || Math.abs(angd(a, f.out)) < 0.3 || (d > 282) || d < 12) continue;
        const w = { a, half: 5.6 * D, y0: y + 1.0, y1: y + 5.6 };
        inGaps.push(w); outGaps.push(w);
        // each window's sill, sides and head (the wall is thick)
        const g = new THREE.Group(), t0 = WALL - HALL, hw = Math.sin(w.half) * HALL;
        g.add(mesh(AG.box(hw * 2 + 0.7, 0.24, t0 + 0.5), trim, 0, 1.0, 0), mesh(AG.box(hw * 2 + 0.4, 0.3, t0 + 0.2), wall, 0, 5.7, 0));
        for (const s of [-1, 1]) g.add(mesh(AG.box(0.26, 4.7, t0), dark, s * (hw + 0.1), 3.35, 0));
        putAt(f, g, a, (HALL + WALL) / 2, y);
      }
    } else for (let d = 20; d < 360; d += 40) {
      // slits of light in the outer wall, seen from the stair
      const a = d * D;
      for (const yy of [y + 6.5, y + 14]) if (Math.abs(angd(a, end)) > 0.3) putAt(f, mesh(AG.box(0.5, 1.9, 0.25), toon(0xffb46a, { emissive: 0xffa050, glow: 1.4 }), 0, 0, 0, false), a, WALL + 0.02, yy);
    }
    whole(f, arcWall(HALL + 0.06, y, y + H, -1, inGaps), wall, true);
    whole(f, arcWall(WALL, Math.max(0, y - 14), Math.max(f.top + 10, 42), 1, outGaps), st(new THREE.Color(L.wall).lerp(new THREE.Color(0x4c4658), 0.55).getHex()));
    // courses of lighter stone round the wall, inside at the foot and under the ceiling, outside every few metres
    whole(f, arcWall(HALL - 0.08, y, y + 0.55, -1, inGaps), dark);
    whole(f, arcWall(HALL - 0.12, y + 6.7, y + 7.1, -1), trim);
    for (const yy of [f.y + 7, f.top + 6.2]) whole(f, arcWall(WALL + 0.22, yy, yy + 0.7, 1), st(0x5a5468));
    // the ceiling: dark vaulting, eight ribs, and an eye in the middle with the lamp's light coming down through it
    whole(f, new THREE.RingGeometry(1.5, HALL + 0.1, 32).rotateX(Math.PI / 2).translate(0, y + H, 0), st(L.dark));
    for (let i = 0; i < 8; i++) { const b = mesh(AG.box(0.5, 0.45, HALL - 1.4), trim, 0, 0, 0, false); putAt(f, b, (i / 8) * Math.PI * 2 + 0.2, (HALL + 1.4) / 2, y + H - 0.2); }
    { const eye = mesh(new THREE.CircleGeometry(1.55, 24).rotateX(Math.PI / 2), toon(0xfff0c8, { emissive: 0xffe0a0, glow: 1.6, fog: false }), 0, 0, 0, false); W.put(eye, f.cx, f.cz, 0, y + H + 0.1); }
    { const ray = new THREE.Mesh(shaftGeo(1.3, 2.8, H), new THREE.MeshBasicMaterial({ color: L.light, vertexColors: true, transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false })); ray.position.set(f.cx, y + H / 2, f.cz); W.addLive(ray, f.cx, f.cz, 4); }
    { const p = lightPool(5, L.light, 0.28); p.position.set(f.cx, y + 0.05, f.cz); W.addLive(p, f.cx, f.cz, 5); }
    doorway(f.in, y, HALL - 0.2, WALL, [HALL - 0.1]);
    doorway(f.out, y, HALL - 0.2, WALL + 0.3, [HALL - 0.1, WALL + 0.15]);
    doorway(end, f.top, WALL - 0.9, WALL + 0.3, [WALL + 0.15]);
    veil(f.in, VEIL.in, y, 1);
    veil(end, VEIL.out, f.top, -1);

    // ---- the stair round the outside: steps, a parapet with posts, corbels under it ----
    const n = STAIR.steps, step = STAIR.sweep / n, sx = STAIR.r;
    for (let i = -4; i < n + 4; i++) {
      const a = f.out + (i + 0.5) * step, yy = stairY(f, (i + 0.5) * step);
      const s = mesh(AG.box(STAIR.w * 2 + 0.7, 0.7, sx * step + 0.24), i % 2 ? st(0x7a7488) : st(0x6e687c), 0, -0.35 + 0.02, 0, false);
      const g = new THREE.Group(); s.rotation.y = Math.PI / 2; g.add(s);
      // (the slab lies across the way: its long side along the radius)
      putAt(f, g, a, sx, yy);
      if (i % 3 === 0) {
        const yb = Math.min(yy, stairY(f, (i + 1.5) * step));
        putAt(f, mesh(AG.box(sx * step * 3.45, 1.15, 0.34), st(L.wall), 0, 0.3, 0), a + step, sx + STAIR.w + 0.32, yb + 0.1);
      }
      if (i % 12 === 0 && i >= 0) {
        const g2 = new THREE.Group();
        g2.add(mesh(AG.box(0.5, 1.9, 0.5), trim, 0, 0.75, 0), mesh(AG.box(0.66, 0.2, 0.66), dark, 0, 1.75, 0));
        if (i % 24 === 0) g2.add(mesh(AG.ico(0.2, 1), toon(L.light, { emissive: L.light, glow: 1.8 }), 0, 2.05, 0, false));
        g2.add(mesh(AG.box(0.6, 2.2, 1.6), dark, 0, -1.6, -0.9, false)); // (a corbel)
        putAt(f, g2, a, STAIR.post, yy);
      }
    }
    // a parapet across each end of the stair (it goes no further)
    for (const [a, yy, s] of [[f.out - 8.5 * D, y, -1], [end + 8.5 * D, f.top, 1]]) {
      const w = mesh(AG.box(0.34, 1.15, STAIR.w * 2 + 0.7), st(L.wall), s * 0.3, 0.4, 0);
      const g = new THREE.Group(); g.add(w); putAt(f, g, a, sx, yy);
    }

    // ---- bars across the way on (they rise when the hall has had its say) ----
    if (f.id !== 'gallery') {
      const g = new THREE.Group(), iron = toon(IRON, { metal: 0.6, rough: 0.45 });
      for (let i = -3; i <= 3; i++) g.add(mesh(AG.box(0.1, DH - 0.2, 0.1), iron, i * 0.45, DH / 2, 0));
      for (const yy of [1.1, 2.6, 4.1]) g.add(mesh(AG.box(DOORW * 2, 0.12, 0.14), iron, 0, yy, 0));
      const p = at(f, f.out, HALL + 0.5), q = [at(f, f.out, HALL + 0.5)][0];
      g.position.set(p.x, y, p.z); g.rotation.y = f.out;
      const holder = new THREE.Group(); holder.add(g);
      W.addLive(holder, p.x, p.z, 3);
      const b = T.bars[f.id] = { g, k: 0, open: false, y };
      const cx = Math.cos(f.out) * (DOORW + 0.3), cz = -Math.sin(f.out) * (DOORW + 0.3);
      W.doors.push({ a: [q.x - cx, q.z - cz], b: [q.x + cx, q.z + cz], r: 0.15, kind: 'bars', closed: () => b.k < 0.7 });
    }
    HALLS[f.id](W, T, f, L, { putAt, rand });
  }
  // the shrine in the gallery (its fire is lit like the others': world.js buildLive)
  W.buildNook(TOWER_SHRINE);
}

const HALLS = {
  /** The echo hall: moss on old stone, tall broken mirrors, green light, a ring of runes for the duel. */
  moss(W, T, f, L, { putAt, rand }) {
    T.mossSeal = sealAt(W, f, 10.4);
    const y = f.y;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + 15 * D;
      const c = column(6.2, 0.36, { rand, moss: true }); putAt(f, c, a, HALL - 0.25, y);
    }
    for (let i = 0; i < 6; i++) {
      // a tall mirror in a pointed frame, cracked, a little of the hall's green in it
      const a = (i / 6) * Math.PI * 2 + 30 * D, g = new THREE.Group();
      g.add(mesh(AG.box(1.7, 3.6, 0.14), st(L.trim), 0, 2.3, 0), mesh(AG.box(1.35, 3.2, 0.06), toon(0x9ac8b8, { emissive: 0x2c5a48, glow: 0.7, rough: 0.12, metal: 0.4 }), 0, 2.3, -0.08, false));
      for (const [x, yy, r] of [[-0.2, 2.6, 0.5], [0.25, 2.0, -0.7], [0.1, 3.1, 0.2]]) { const c = mesh(AG.box(0.03, 1.2, 0.02), st(0x20302a), x, yy, -0.12, false); c.rotation.z = r; g.add(c); }
      putAt(f, g, a, HALL - 0.2, y);
    }
    for (let i = 0; i < 9; i++) { const a = (i * 40 + 12) * D; const m = mesh(AG.ico(1, 0), toon(0x4d6b45, { flat: true, rough: 1 }), 0, 0, 0, false); m.scale.set(0.9 + rand() * 0.7, 0.2, 0.5 + rand() * 0.3); putAt(f, m, a, HALL - 0.7, y + 0.05); }
    for (let i = 0; i < 5; i++) W.mushrooms(...Object.values(at(f, (i * 72 + 52) * D, HALL - 1.0)), rand);
    const b = banner(1.4, 3.6, 0x2b2340); putAt(f, b, 90 * D, HALL - 0.35, y + 6.4); b.rotation.y += Math.PI;
    const c = banner(1.4, 3.6, 0x2b2340); putAt(f, c, 270 * D, HALL - 0.35, y + 6.4); c.rotation.y += Math.PI;
  },

  /** The amber hall: walls of honeycomb with light in the cells, drips over the floor, and two scales hung on chains
   * from the bars' great wheel: a weight on both of them lifts the bars. */
  amber(W, T, f, L, { putAt, rand }) {
    const y = f.y, cellG = sharedGeo('twCell', () => new THREE.CylinderGeometry(0.52, 0.52, 0.3, 6).rotateX(Math.PI / 2));
    for (let i = 0; i < 30; i++) for (let row = 0; row < 4; row++) {
      const a = ((i + (row % 2) / 2) / 30) * Math.PI * 2;
      if (Math.abs(angd(a, f.in)) < 0.3 || Math.abs(angd(a, f.out)) < 0.3 || rand() < 0.25) continue;
      const lit = rand() < 0.3;
      putAt(f, mesh(cellG, lit ? toon(0xf0a020, { emissive: 0xc06a10, glow: 1.0, rough: 0.35 }) : st(rand() < 0.5 ? 0x9a7038 : 0x86602e), 0, 0, 0, false), a, HALL - 0.02, y + 1.3 + row * 0.96);
    }
    // the drips over the hall: long cones of amber under the ceiling
    for (let i = 0; i < 26; i++) { const a = rand() * 6.28, r = 1.8 + rand() * 7, h = 0.8 + rand() * 1.6, d = mesh(AG.cone(0.22 + rand() * 0.16, Math.round(h * 4) / 4, 7), toon(0xf0a020, { emissive: 0x9a5008, glow: 1.1, rough: 0.25 }), 0, 0, 0, false); d.rotation.x = Math.PI; const g = new THREE.Group(); g.add(d); putAt(f, g, a, r, y + 8.4 - h / 2); }
    SCALES.forEach((s) => {
      // the scale's bowl: a round stone plate on the floor under a stone canopy (no amber drips there)
      const canopy = new THREE.Group();
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; canopy.add(mesh(AG.cyl(0.13, 0.16, 3.6, 6), st(L.trim), Math.sin(a) * (s.r + 0.35), 1.8, Math.cos(a) * (s.r + 0.35))); }
      canopy.add(mesh(AG.cone(s.r + 0.9, 1.3, 8), st(L.dark), 0, 4.2, 0), mesh(AG.cyl(s.r + 0.8, s.r + 0.8, 0.2, 8), st(L.trim), 0, 3.6, 0));
      W.put(canopy, s.x, s.z, 0, y);
      for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.78; W.block(s.x + Math.sin(a) * (s.r + 0.35), s.z + Math.cos(a) * (s.r + 0.35), 0.18); }
      const g = new THREE.Group(), plate = mesh(AG.cyl(s.r, s.r + 0.1, 0.24, 18), st(0xb09468), 0, 0.02, 0);
      const ring = mesh(sharedGeo('twRing', () => new THREE.TorusGeometry(1.75, 0.09, 6, 30).rotateX(Math.PI / 2)), toon(0x6a5030, { flat: true }), 0, 0.15, 0, false);
      const pool = lightPool(s.r + 0.8, 0xffc060, 0.5); pool.position.y = 0.2; pool.visible = false;
      g.add(plate, ring, pool);
      g.position.set(s.x, y, s.z);
      W.addLive(g, s.x, s.z, 3);
      T.scales.push({ ...s, plate, ring, pool, k: 0, on: toon(0xffc850, { emissive: 0xffa020, glow: 2.2 }), off: ring.material });
    });
    // a little spring of the spire's own by the door: souls and magic for whoever comes up without a creature
    {
      const p = at(f, f.in + 38 * D, 8.6), g = new THREE.Group();
      g.add(mesh(AG.cyl(0.75, 0.6, 0.7, 10), st(L.trim), 0, 0.35, 0), mesh(AG.cyl(0.6, 0.6, 0.06, 12), toon(0xb8d8ff, { emissive: 0x6090e0, glow: 1.4, rough: 0.2 }), 0, 0.7, 0, false));
      W.put(g, p.x, p.z, 0, y); W.block(p.x, p.z, 0.75);
      T.spring = p;
    }
  },

  /** The gallery: shelves, a reading table, far-seers at the windows, paper lanterns; the shrine by the closed side. */
  gallery(W, T, f, L, { putAt, rand }) {
    const y = f.y;
    for (const d of [345, 5]) { const s = bookshelf(2.6, 4.6, { rand }); putAt(f, s, d * D, HALL - 0.6, y); s.rotation.y += Math.PI; const p = at(f, d * D, HALL - 0.5); W.block(p.x, p.z, 1.0); }
    for (const l of LOOKS) {
      // a far-seer: a brass tube on a tripod, turned to the window
      const g = new THREE.Group(), brass = toon(0xc09a50, { metal: 0.7, rough: 0.35 }), wood = st(0x5a4030);
      for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2, leg = mesh(AG.cyl(0.04, 0.05, 1.35, 5), wood, Math.sin(a) * 0.26, 0.65, Math.cos(a) * 0.26); leg.rotation.set(-Math.cos(a) * 0.36, 0, Math.sin(a) * 0.36); g.add(leg); }
      const tube = mesh(AG.cyl(0.1, 0.14, 1.3, 10), brass, 0, 1.42, 0.1); tube.rotation.x = Math.PI / 2 + 0.12; g.add(tube);
      const p = at(f, l.a, 9.5);
      putAt(f, g, l.a, 9.5, y); W.block(p.x, p.z, 0.4);
      const glow = lightPool(1.3, LAMP_COL[l.id], 0.55); glow.position.set(l.x, y + 0.04, l.z); W.addLive(glow, l.x, l.z, 2);
    }
    for (const [d, r] of [[320, 9.1], [328, 8.75]]) { const g = new THREE.Group(); for (let i = 0; i < 5; i++) g.add(mesh(AG.box(1.0 - i * 0.12, 0.42, 0.9), i % 2 ? st(L.trim) : st(0x5a4030), (i % 2) * 0.1, 0.21 + i * 0.42, 0)); putAt(f, g, d * D, r, y); const p = at(f, d * D, r); W.block(p.x, p.z, 0.75); } // (crates stacked behind the fire's nook)
    { const t = lectern(), p = at(f, 35 * D, 6.0); W.put(t, p.x, p.z, -145 * D, y); W.block(p.x, p.z, 0.5); T.desk = p; }
    T.lanterns = [60, 130, 205, 265].map((d, i) => { const l = paperLantern(0xffd9a0), p = at(f, d * D, 6.6); l.position.set(p.x, y + 4.4 + (i % 2) * 0.7, p.z); W.addLive(l, p.x, p.z, 1); return { l: l, y: l.position.y, ph: i * 1.7 }; });
  },
};

/** A curtain of fog across a floor's way in, r from the middle: shut (and seen) while a duel is on. */
function sealAt(W, f, r) {
  const fog = makeFogWall(DOORW * 2 + 0.3, DH), p = at(f, f.in, r), seal = { fog, on: false };
  fog.position.set(p.x, f.y + DH / 2, p.z); fog.rotation.y = f.in; fog.visible = false;
  W.addLive(fog, p.x, p.z, 3);
  const cx = Math.cos(f.in) * (DOORW + 0.4), cz = -Math.sin(f.in) * (DOORW + 0.4);
  W.doors.push({ a: [p.x - cx, p.z - cz], b: [p.x + cx, p.z + cz], r: 0, kind: 'fog', inside: [-Math.sin(f.in), -Math.cos(f.in)], closed: () => seal.on });
  return seal;
}

/** The crown: an open floor under the sky, a low parapet, six ribs that hold the great lamp, three small lamps. */
function buildCrown(W, T, f, L, { putAt, whole, veil, rand }) {
  const y = f.y, wall = st(L.wall), dark = st(L.dark), trim = st(L.trim);
  whole(f, new THREE.CylinderGeometry(CROWN_R + 0.75, CROWN_R - 0.6, 1.6, 40, 1, true).translate(0, y - 0.85, 0), dark);
  whole(f, new THREE.CylinderGeometry(WALL - 0.4, WALL + 0.8, y, 24, 1, true).translate(0, y / 2 - 1.4, 0), st(0x4c4658));
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2;
    if (Math.abs(angd(a, f.in)) < 0.16) continue;
    putAt(f, mesh(AG.box(3.7, 1.0, 0.5), wall, 0, 0.45, 0), a, CROWN_R + 0.4, y);
    if (i % 2 === 0) putAt(f, mesh(AG.box(0.8, 1.5, 0.8), trim, 0, 0.7, 0), a + Math.PI / 24, CROWN_R + 0.4, y);
  }
  // the ribs: each bends in over the floor to the ring the great lamp hangs in
  const LY = 10.5;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.52, g = new THREE.Group(), pts = [[0, -1], [0.3, 3.5], [-0.4, 7.4], [-2.8, 10.6], [-6.4, 12.7], [-10.6, 13.6]];
    for (let k = 0; k < pts.length - 1; k++) {
      const [z0, y0] = pts[k], [z1, y1] = pts[k + 1], len = Math.hypot(z1 - z0, y1 - y0), w = 0.95 - k * 0.13;
      const b = mesh(AG.box(w, 1, w), k % 2 ? trim : wall, 0, (y0 + y1) / 2, (z0 + z1) / 2); b.scale.y = len + 0.3; b.rotation.x = Math.atan2(z1 - z0, y1 - y0); g.add(b);
    }
    putAt(f, g, a, CROWN_R + 0.9, y);
  }
  { const r = mesh(new THREE.TorusGeometry(3.0, 0.32, 6, 24).rotateX(Math.PI / 2), trim); W.put(r, f.cx, f.cz, 0, y + 13.5); }
  // the great lamp: a cage of gold round the light of the kept souls (live: it swells, dims and opens)
  {
    const g = new THREE.Group(), gold = toon(0xc9a24a, { metal: 0.7, rough: 0.35 });
    const orb = new THREE.Mesh(new THREE.IcosahedronGeometry(1.5, 2), new THREE.MeshBasicMaterial({ color: 0xffe6b0, fog: false }));
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: softDot(), color: 0xffd890, transparent: true, opacity: 0.6, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); halo.scale.setScalar(11);
    const cage = new THREE.Group();
    for (let i = 0; i < 6; i++) { const h = mesh(sharedGeo('twCage', () => new THREE.TorusGeometry(2.1, 0.07, 5, 26)), gold, 0, 0, 0, false); h.rotation.y = (i / 6) * Math.PI; cage.add(h); }
    const eq = mesh(sharedGeo('twCage2', () => new THREE.TorusGeometry(2.12, 0.12, 6, 30).rotateX(Math.PI / 2)), gold, 0, 0, 0, false); cage.add(eq);
    const chain = mesh(AG.cyl(0.06, 0.06, 1.4, 5), gold, 0, 2.6, 0, false);
    // the souls inside: a slow swirl of small lights
    const n = 60, pos = new Float32Array(n * 3), geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const swirl = new THREE.Points(geo, new THREE.PointsMaterial({ size: 0.34, map: softDot(), color: 0xcfe6ff, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false })); swirl.frustumCulled = false;
    g.add(orb, halo, cage, chain, swirl);
    g.position.set(f.cx, y + LY, f.cz);
    W.addLive(g, f.cx, f.cz, 14);
    const pool = lightPool(CROWN_R, 0xffd890, 0.3); pool.position.set(f.cx, y + 0.06, f.cz); W.addLive(pool, f.cx, f.cz, CROWN_R);
    T.great = { g, orb, halo, cage, swirl, pool, y: y + LY, k: 1, open: 0 };
  }
  // the three small lamps, one for each seal: a stone foot, a bowl, a flame in the rival's colour, a ring to stand in
  for (const l of LAMPS) {
    const col = LAMP_COL[l.id], g = new THREE.Group();
    g.add(mesh(AG.cyl(0.42, 0.62, 0.5, 8), dark, 0, 0.25, 0), mesh(AG.cyl(0.14, 0.2, 1.5, 6), trim, 0, 1.2, 0), mesh(AG.cyl(0.62, 0.3, 0.4, 8), toon(0xc9a24a, { metal: 0.6, rough: 0.4 }), 0, 2.05, 0));
    W.put(g, l.x, l.z, 0, y); W.block(l.x, l.z, 0.55, true);
    const live = new THREE.Group();
    const flame = mesh(AG.cone(0.42, 1.3, 7), toon(col, { emissive: col, glow: 2.6 }), 0, 2.85, 0, false), core = mesh(AG.cone(0.22, 0.8, 6), toon(0xffffff, { emissive: 0xffffff, glow: 2.4 }), 0, 2.65, 0, false);
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.3, 1, 8, 1, true).translate(0, 0.5, 0), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    beam.position.y = 2.9;
    // (the beam runs up to the great lamp)
    { const v = new THREE.Vector3(f.cx - l.x, LY - 2.9, f.cz - l.z); beam.scale.y = v.length() - 1.6; beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.normalize()); }
    const ring = new THREE.Mesh(new THREE.RingGeometry(l.r - 0.16, l.r, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.6, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })); ring.position.y = 0.05;
    const fill = new THREE.Mesh(new THREE.CircleGeometry(l.r - 0.16, 36).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x1a1430, transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 })); fill.position.y = 0.045;
    const pool = lightPool(3.4, col, 0.5); pool.position.y = 0.06;
    live.add(flame, core, beam, ring, fill, pool);
    live.position.set(l.x, y, l.z);
    W.addLive(live, l.x, l.z, 3);
    T.lamps[l.id] = { ...l, flame, core, beam, ring, fill, pool, col, lit: true, k: 1 };
  }
  // the ring of light of the last part of the fight: a curtain round the middle (spire.js shows it)
  {
    // (bright at the foot, gone at the top; only its far side is drawn, so it never lies between the view and you)
    const geo = new THREE.CylinderGeometry(1, 1, 3.4, 48, 4, true), gp = geo.attributes.position, gc = new Float32Array(gp.count * 3);
    for (let i = 0; i < gp.count; i++) { const k = Math.max(0, 0.5 - gp.getY(i) / 3.4) ** 2.2; gc.set([k, k, k], i * 3); }
    geo.setAttribute('color', new THREE.BufferAttribute(gc, 3));
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffd080, vertexColors: true, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.BackSide, fog: false }));
    const foot = new THREE.Mesh(new THREE.RingGeometry(0.965, 1, 64).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xffdc90, transparent: true, opacity: 0.9, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5 })); foot.position.y = -1.66; m.add(foot);
    m.position.set(f.cx, y + 1.7, f.cz); m.visible = false;
    const h = new THREE.Group(); h.add(m); W.addLive(h, f.cx, f.cz, 10);
    T.curtain = m;
  }
  // the head of the stair: a small gatehouse at the floor's edge
  const g = new THREE.Group();
  for (const s of [-1, 1]) g.add(mesh(AG.box(0.7, DH + 0.4, 3.2), wall, s * (DOORW + 0.35), DH / 2, 0), mesh(AG.cone(0.6, 1.4, 6), dark, s * (DOORW + 0.35), DH + 0.9, -1.2));
  g.add(mesh(AG.box(DOORW * 2 + 1.6, 0.7, 3.4), trim, 0, DH + 0.35, 0), mesh(AG.box(DOORW * 2 + 0.4, 0.4, 3.4), dark, 0, -0.2, 0));
  putAt(f, g, f.in, CROWN_R + 1.4, y);
  veil(f.in, VEIL.crown, y, 1);
  // sealed while the fight is on: a second curtain at the floor's edge
  T.seal = sealAt(W, f, CROWN_R - 0.1);
  for (const d of [10, 60, 120, 180, 245, 300]) { const s = rubble(2, rand, 0.4); putAt(f, s, d * D, CROWN_R - 0.5, y); }
}

/** Each frame while the wizard is in the tower: the veils, bars and lamps. */
export function updateTower(W, dt, t) {
  const T = W.tower;
  for (const v of T.veils) v.material.uniforms.t.value = t;
  for (const s of [T.seal, T.mossSeal]) { s.fog.visible = s.on; if (s.on) s.fog.material.uniforms.t.value = t + 5; }
  for (const b of Object.values(T.bars)) { const want = b.open ? 1 : 0; if (b.k !== want) { b.k += Math.sign(want - b.k) * Math.min(Math.abs(want - b.k), dt * 0.7); b.g.position.y = b.y + b.k * 5.2; } }
  for (const L of T.lanterns) L.l.position.y = L.y + Math.sin(t * 0.8 + L.ph) * 0.15;
  const G = T.great;
  G.cage.rotation.y += dt * 0.12;
  G.orb.scale.setScalar(Math.max(0.05, G.k * (1 + Math.sin(t * 1.3) * 0.04)));
  G.halo.material.opacity = 0.6 * G.k; G.pool.material.opacity = 0.32 * G.k;
  G.swirl.visible = G.k > 0.1;
  const p = G.swirl.geometry.attributes.position;
  for (let i = 0; i < p.count; i++) { const a = t * (0.4 + (i % 7) * 0.06) + i * 2.4, r = 1.55 + 0.4 * Math.sin(i * 1.7 + t * 0.3); p.setXYZ(i, Math.sin(a) * r, Math.sin(i * 2.1 + t * 0.5) * 1.5, Math.cos(a) * r); }
  p.needsUpdate = true;
  for (const L of Object.values(T.lamps)) {
    const want = L.lit ? 1 : 0;
    L.k += (want - L.k) * Math.min(1, dt * 6);
    const s = Math.max(0.02, L.k * (1 + Math.sin(t * 9 + L.a) * 0.08));
    L.flame.scale.set(s, s, s); L.core.scale.set(s, s, s);
    L.beam.material.opacity = 0.35 * L.k * (L.beamOn ?? 1); L.pool.material.opacity = 0.12 + 0.45 * L.k;
  }
}
