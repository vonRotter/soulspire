import * as THREE from 'three';
import { toon, sharedGeo } from '../core/palette.js';

// Stone architecture for the vale, built from simple shapes: columns, pointed (gothic) arches, ruined walls with
// tall windows, a gatehouse, braziers, banners, cliff rocks, and the Soulspire itself. Each builder returns a
// Group whose origin sits on the ground at its foot (front: +z).

export const STONE = 0x8a8494, STONE_D = 0x6c6676, STONE_L = 0xa29cab, MOSS = 0x4d6b45, IRON = 0x3a3640;
const stone = (c = STONE) => toon(c, { flat: true, rough: 0.92 });
const G = {
  box: (w, h, d) => sharedGeo(`ab${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d)),
  cyl: (a, b, h, s = 8) => sharedGeo(`ac${a}|${b}|${h}|${s}`, () => new THREE.CylinderGeometry(a, b, h, s)),
  cone: (r, h, s = 8) => sharedGeo(`an${r}|${h}|${s}`, () => new THREE.ConeGeometry(r, h, s)),
  ico: (r, d = 0) => sharedGeo(`ai${r}|${d}`, () => new THREE.IcosahedronGeometry(r, d)),
  dod: (r) => sharedGeo(`ad${r}`, () => new THREE.DodecahedronGeometry(r, 0)),
};
export const AG = G;

export function mesh(geo, mt, x = 0, y = 0, z = 0, cast = true) {
  const m = new THREE.Mesh(geo, mt);
  m.position.set(x, y, z);
  m.castShadow = cast; m.receiveShadow = true;
  return m;
}

/** A column: plinth, shaft, capital. broken (0..1): the top snapped off at that share of the height. */
export function column(h = 4, r = 0.45, { broken = 0, rand = Math.random, moss = false } = {}) {
  const g = new THREE.Group();
  g.add(mesh(G.box(r * 2.6, 0.35, r * 2.6), stone(STONE_D), 0, 0.17, 0));
  g.add(mesh(G.box(r * 2.2, 0.2, r * 2.2), stone(), 0, 0.45, 0));
  const sh = broken ? h * broken : h;
  const shaft = mesh(G.cyl(r * 0.9, r, 1, 8), stone(moss ? 0x7d8578 : STONE), 0, 0.55 + sh / 2, 0);
  shaft.scale.y = sh;
  g.add(shaft);
  if (!broken) {
    g.add(mesh(G.box(r * 2.4, 0.25, r * 2.4), stone(), 0, 0.55 + h + 0.12, 0));
    g.add(mesh(G.cyl(r * 1.3, r * 0.9, 0.3, 8), stone(STONE_L), 0, 0.55 + h - 0.1, 0));
  } else {
    // a jagged break and a fallen chunk at its foot
    const tip = mesh(G.ico(r * 0.85, 0), stone(), 0, 0.55 + sh, 0);
    tip.scale.set(1, 0.5, 1); tip.rotation.set(rand(), rand(), rand());
    g.add(tip);
    const chunk = mesh(G.cyl(r * 0.9, r * 0.9, r * 2.2, 8), stone(), r * 2 + rand() * 0.6, r * 0.85, (rand() - 0.5) * 1.5);
    chunk.rotation.set(Math.PI / 2, rand() * 3, 0.2);
    g.add(chunk);
  }
  return g;
}

/**
 * A pointed (gothic) arch between two square piers. span: the opening; h: the piers' height; d: the depth.
 * broken: drop some stones from one side (a ruin). Stones are blocks set along two circle arcs.
 */
export function archway(span = 6, h = 5, d = 1, { pier = 1, broken = false, rand = Math.random, color = STONE } = {}) {
  const g = new THREE.Group();
  for (const sx of [-1, 1]) {
    g.add(mesh(G.box(pier, h, d * 1.1), stone(color), sx * (span / 2 + pier / 2), h / 2, 0));
    g.add(mesh(G.box(pier * 1.25, 0.3, d * 1.3), stone(STONE_L), sx * (span / 2 + pier / 2), h + 0.15, 0));
    g.add(mesh(G.box(pier * 1.3, 0.5, d * 1.3), stone(STONE_D), sx * (span / 2 + pier / 2), 0.25, 0));
  }
  // a pointed arch: each side is an arc centred on the other side's springing point, so they meet at a point
  const S = span, Rm = S + pier / 2, thick = pier * 0.8, amax = Math.acos(S / (2 * Rm)), n = Math.max(5, Math.round(S * 1.1));
  for (const sx of [-1, 1]) {
    for (let i = 0; i < n; i++) {
      if (broken && sx === 1 && i > n * 0.35) continue;
      const a0 = (i / n) * amax, a1 = ((i + 1) / n) * amax, a = (a0 + a1) / 2;
      const x = -sx * (S / 2) + sx * Math.cos(a) * Rm, y = h + Math.sin(a) * Rm;
      const b = mesh(G.box(thick, Rm * (a1 - a0) * 1.06, d), stone(color), x, y, 0);
      b.rotation.z = sx * a;
      g.add(b);
    }
  }
  g.userData.apex = h + Rm * Math.sin(amax);
  if (!broken) g.add(mesh(G.box(thick * 0.9, thick * 1.3, d * 1.15), stone(STONE_L), 0, g.userData.apex, 0));
  return g;
}

/** A ruined wall with tall windows: piers of uneven (broken) height, sills under the windows. */
export function ruinWall(w = 10, h = 5, d = 0.7, { rand = Math.random, windows = 3 } = {}) {
  const g = new THREE.Group();
  const n = windows, pw = 1.0, ww = (w - pw * (n + 1)) / n;
  for (let i = 0; i <= n; i++) {
    const x = -w / 2 + pw / 2 + i * (pw + ww), ph = h * (0.55 + rand() * 0.45);
    g.add(mesh(G.box(pw, ph, d), stone(), x, ph / 2, 0));
    if (rand() < 0.5) g.add(mesh(G.box(pw * 0.6, 0.5, d * 1.6), stone(STONE_D), x, ph * 0.6, d * 0.2)); // a buttress step
  }
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + pw + ww / 2 + i * (pw + ww);
    g.add(mesh(G.box(ww, h * 0.3, d), stone(STONE_D), x, h * 0.15, 0));
    // what is left of the window's pointed top on the taller windows
    if (rand() < 0.45) {
      for (const sx of [-1, 1]) {
        const b = mesh(G.box(0.35, ww * 0.62, d * 0.9), stone(), x + sx * ww * 0.27, h * 0.82, 0);
        b.rotation.z = sx * 0.5;
        g.add(b);
      }
    }
  }
  return g;
}

/** Rubble: a few fallen blocks. */
export function rubble(n = 5, rand = Math.random, spread = 1.5) {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    const s = 0.25 + rand() * 0.45;
    const b = mesh(rand() < 0.6 ? G.box(1, 1, 1) : G.dod(0.6), stone(rand() < 0.5 ? STONE : STONE_D), (rand() - 0.5) * spread * 2, s * 0.4, (rand() - 0.5) * spread * 2);
    b.scale.set(s * (1 + rand()), s, s * (1 + rand() * 0.6));
    b.rotation.set(rand() * 0.5, rand() * 3, rand() * 0.5);
    g.add(b);
  }
  return g;
}

/** A tall jagged cliff rock (the valley's walls are made of these). */
export function cliffRock(w, h, rand = Math.random, color = 0x4f4b58) {
  const g = new THREE.Group();
  const b = mesh(G.dod(1), toon(color, { flat: true, rough: 1 }), 0, h * 0.45, 0);
  b.scale.set(w * (0.8 + rand() * 0.4), h * 0.55, w * (0.7 + rand() * 0.5));
  b.rotation.set((rand() - 0.5) * 0.3, rand() * 6, (rand() - 0.5) * 0.3);
  g.add(b);
  if (rand() < 0.6) {
    const c = mesh(G.ico(1, 0), toon(rand() < 0.5 ? 0x5a5562 : 0x45414e, { flat: true, rough: 1 }), (rand() - 0.5) * w, h * (0.7 + rand() * 0.3), (rand() - 0.5) * w * 0.6);
    c.scale.set(w * 0.45, h * 0.35, w * 0.4);
    c.rotation.set(rand(), rand() * 6, rand());
    g.add(c);
  }
  // moss on top
  if (rand() < 0.5) {
    const m2 = mesh(G.ico(1, 0), toon(MOSS, { flat: true, rough: 1 }), 0, h * 0.98, 0, false);
    m2.scale.set(w * 0.5, 0.35, w * 0.45);
    g.add(m2);
  }
  return g;
}

/** A dark pine. */
export function pine(s = 1, rand = Math.random) {
  const g = new THREE.Group();
  g.add(mesh(G.cyl(0.14, 0.24, 2.2, 6), toon(0x3a2c24, { flat: true }), 0, 1.1, 0));
  const leaf = [0x2c4636, 0x334d3a, 0x3b4a32][Math.floor(rand() * 3)];
  for (let i = 0; i < 4; i++) g.add(mesh(G.cone(1.5 - i * 0.3, 1.9, 7), toon(leaf, { flat: true, rough: 0.95 }), 0, 1.9 + i * 0.95, 0));
  g.scale.setScalar(s);
  return g;
}

/** An old crooked tree with a thin crown (autumn-dark leaves). */
export function oldTree(s = 1, rand = Math.random) {
  const g = new THREE.Group();
  const bark = toon(0x3d3029, { flat: true });
  let x = 0, y = 0;
  for (let i = 0; i < 4; i++) {
    const seg = mesh(G.cyl(0.18 - i * 0.03, 0.26 - i * 0.03, 1.3, 6), bark, x, y + 0.65, 0);
    seg.rotation.z = (rand() - 0.5) * 0.5;
    g.add(seg);
    x += -Math.sin(seg.rotation.z) * 1.2; y += 1.2;
  }
  for (let i = 0; i < 3; i++) {
    const b = mesh(G.cyl(0.05, 0.1, 1.6, 5), bark, x, y - 0.6 - i * 0.4, 0);
    b.rotation.set(rand() * 0.6, 0, (i - 1) * 1.1);
    g.add(b);
  }
  const leaf = toon([0x5a4a2c, 0x4b5530, 0x6a4a32][Math.floor(rand() * 3)], { flat: true, rough: 1 });
  for (let i = 0; i < 4; i++) {
    const c = mesh(G.ico(1, 0), leaf, x + (rand() - 0.5) * 2, y + (rand() - 0.2) * 0.8, (rand() - 0.5) * 2);
    c.scale.set(1 + rand() * 0.6, 0.6 + rand() * 0.3, 1 + rand() * 0.6);
    g.add(c);
  }
  g.scale.setScalar(s);
  return g;
}

/** A brazier: a stone foot and an iron bowl. Its fire is added live (the World lights it). */
export function brazier() {
  const g = new THREE.Group();
  g.add(mesh(G.cyl(0.3, 0.45, 0.9, 6), stone(STONE_D), 0, 0.45, 0));
  g.add(mesh(G.cyl(0.55, 0.3, 0.35, 8), toon(IRON, { flat: true, metal: 0.6, rough: 0.5 }), 0, 1.05, 0));
  return g;
}

/** A hanging banner (tattered at the bottom). */
export function banner(w = 1.2, h = 3, color = 0x6a2430) {
  const shape = new THREE.Shape();
  shape.moveTo(-w / 2, 0); shape.lineTo(w / 2, 0); shape.lineTo(w / 2, -h);
  for (let i = 4; i >= 0; i--) shape.lineTo(-w / 2 + (i / 4) * w, -h + (i % 2 ? 0.35 : 0) + Math.sin(i * 2.7) * 0.12);
  shape.lineTo(-w / 2, 0);
  const geo = new THREE.ShapeGeometry(shape);
  const g = new THREE.Group();
  g.add(mesh(geo, toon(color, { side: THREE.DoubleSide, rough: 1 }), 0, 0, 0));
  const emblem = mesh(G.ico(0.18, 0), toon(0xc8a050, { metal: 0.6, rough: 0.4 }), 0, -h * 0.35, 0.03, false);
  emblem.scale.z = 0.25;
  g.add(emblem, mesh(G.cyl(0.04, 0.04, w + 0.3, 5), toon(IRON, { metal: 0.6, rough: 0.5 }), 0, 0, 0));
  g.children[2].rotation.z = Math.PI / 2;
  return g;
}

/** A square tower with a pointed roof (the gatehouse's). */
export function tower(w = 3, h = 10, { roof = 0x3c3548, rand = Math.random } = {}) {
  const g = new THREE.Group();
  g.add(mesh(G.box(w * 1.15, 1, w * 1.15), stone(STONE_D), 0, 0.5, 0));
  g.add(mesh(G.box(w, h, w), stone(), 0, h / 2, 0));
  // battlements: the corners and the middle of each side
  const e = w / 2 - 0.25;
  for (const [bx, bz] of [[-e, -e], [0, -e], [e, -e], [e, 0], [e, e], [0, e], [-e, e], [-e, 0]]) g.add(mesh(G.box(0.5, 0.7, 0.5), stone(), bx, h + 0.35, bz));
  if (rand() < 0.7) {
    const r = mesh(G.cone(w * 0.8, w * 1.6, 4), toon(roof, { flat: true }), 0, h + w * 0.8, 0);
    r.rotation.y = Math.PI / 4;
    g.add(r);
  }
  // tall slit windows, dark
  for (const s of [-1, 1]) g.add(mesh(G.box(0.3, 1.4, 0.05), toon(0x15121a), 0, h * 0.7, s * (w / 2 + 0.01), false));
  return g;
}

/**
 * The Soulspire: a great tower on a crag beyond the duel ring, seen through the fog the whole way. It is drawn
 * as a dark silhouette (no fog: it stays visible) with warm windows and a glowing crown.
 */
export function soulspire(rand = Math.random, { crag = true, near = 0 } = {}) {
  const g = new THREE.Group();
  const dark = new THREE.MeshBasicMaterial({ color: 0x2e2a3c, fog: false });
  const darker = new THREE.MeshBasicMaterial({ color: 0x252232, fog: false });
  const win = new THREE.MeshBasicMaterial({ color: 0xffb46a, fog: false });
  const crown = new THREE.MeshBasicMaterial({ color: 0xd6c4ff, fog: false });
  // near: the lowest tiers are lit stone in the fog (you stand at the foot of it); higher up, the dark silhouette
  const litA = toon(0x4c4658, { flat: true, rough: 0.95 }), litB = toon(0x3f3a4b, { flat: true, rough: 0.95 }), litWin = toon(0xffb46a, { emissive: 0xffa050, glow: 1.6 });
  // the crag
  for (let i = 0; i < (crag ? 9 : 0); i++) {
    const a = (i / 9) * Math.PI * 2, r = 10 + rand() * 6;
    const c = new THREE.Mesh(G.dod(1), darker);
    c.scale.set(9 + rand() * 6, 18 + rand() * 14, 9 + rand() * 6);
    c.position.set(Math.cos(a) * r, -6 + rand() * 4, Math.sin(a) * r);
    c.rotation.set(rand() * 0.3, rand() * 6, rand() * 0.3);
    g.add(c);
  }
  // tiers of the tower, narrowing, with buttresses and windows
  let y = 8;
  const tiers = [[9, 20], [7.5, 18], [6, 16], [4.6, 14], [3.4, 12]];
  tiers.forEach(([r, h], ti) => {
    const lit = ti < near, dark0 = lit ? litA : dark, darker0 = lit ? litB : darker, win0 = lit ? litWin : win;
    const t = new THREE.Mesh(G.cyl(r * 0.92, r, 1, 8), ti % 2 ? dark0 : darker0);
    t.scale.y = h; t.position.y = y + h / 2;
    g.add(t);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
      const b = new THREE.Mesh(G.box(1.2, h * 0.8, 2.6), darker0);
      b.position.set(Math.cos(a) * (r + 0.6), y + h * 0.4, Math.sin(a) * (r + 0.6));
      b.rotation.y = -a;
      g.add(b);
      if (rand() < 0.55) {
        const w = new THREE.Mesh(G.box(0.7, 2.2, 0.3), win0);
        const wa = a + Math.PI / 8;
        w.position.set(Math.cos(wa) * (r * 0.93), y + h * (0.35 + rand() * 0.4), Math.sin(wa) * (r * 0.93));
        w.rotation.y = -wa + Math.PI / 2;
        g.add(w);
      }
    }
    const ledge = new THREE.Mesh(G.cyl(r + 1.2, r + 0.8, 1.2, 8), dark0);
    ledge.position.y = y + h; g.add(ledge);
    y += h;
  });
  const roof = new THREE.Mesh(G.cone(3.8, 22, 8), darker);
  roof.position.y = y + 11; g.add(roof);
  // the crown: a ring and a light floating above the tip
  const orb = new THREE.Mesh(G.ico(2.2, 2), crown);
  orb.position.y = y + 27; g.add(orb);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(4.5, 0.35, 6, 32), crown);
  ring.position.y = y + 27; ring.rotation.x = Math.PI / 2.4; g.add(ring);
  g.userData.orb = orb; g.userData.ring = ring; g.userData.top = y + 27;
  return g;
}

// ---- the Drowned Library ----

const WOOD_D = 0x4a3324, WOOD_M = 0x5e4230;
const BOOKS = [0x7a2e2e, 0x2e4a6a, 0x4a5e2e, 0x6a5a2e, 0x4a2e5e, 0x8a7a5a];

/** A tall bookshelf (front: +z): a dark wooden case with shelves of books, some leaning, some gaps; the bottom rows
 * swollen and dark from the water. broken: the top corner gone and books spilled at its foot. */
export function bookshelf(w = 3, h = 5, { rand = Math.random, broken = false, d = 0.7 } = {}) {
  const g = new THREE.Group();
  const wood = toon(WOOD_D, { flat: true, rough: 0.9 }), trim = toon(WOOD_M, { flat: true, rough: 0.85 });
  const top = broken ? h * (0.55 + rand() * 0.2) : h;
  for (const sx of [-1, 1]) g.add(mesh(G.box(0.16, sx < 0 || !broken ? h : top, d), wood, sx * (w / 2 - 0.08), (sx < 0 || !broken ? h : top) / 2, 0));
  g.add(mesh(G.box(w, broken ? top : h, 0.08), wood, 0, (broken ? top : h) / 2, -d / 2 + 0.04));
  if (!broken) g.add(mesh(G.box(w + 0.3, 0.22, d + 0.2), trim, 0, h + 0.11, 0)); // the cornice
  const rows = Math.floor(h / 0.85);
  for (let i = 0; i <= rows; i++) {
    const y = 0.1 + i * ((h - 0.2) / rows);
    if (broken && y > top - 0.2) break;
    g.add(mesh(G.box(w - 0.2, 0.07, d - 0.08), trim, 0, y, 0.02));
    if (i === rows) break;
    // the books on this shelf: rows of spines with gaps, now and then one leaning
    let x = -w / 2 + 0.22;
    while (x < w / 2 - 0.3) {
      if (rand() < 0.12) { x += 0.2 + rand() * 0.3; continue; }
      const bw = 0.07 + rand() * 0.07, bh = 0.42 + rand() * 0.28, wet = i === 0;
      const b = mesh(G.box(bw, bh, d * 0.62), toon(wet ? 0x3a3432 : BOOKS[Math.floor(rand() * BOOKS.length)], { flat: true, rough: 0.95 }), x + bw / 2, y + 0.035 + bh / 2, 0.06, false);
      if (rand() < 0.08) { b.rotation.z = -0.35; b.position.x += 0.08; b.position.y -= 0.03; x += 0.12; }
      g.add(b);
      x += bw + 0.01;
    }
  }
  if (broken) for (let i = 0; i < 5; i++) {
    const b = mesh(G.box(0.4, 0.1, 0.3), toon(BOOKS[i % BOOKS.length], { flat: true, rough: 0.95 }), (rand() - 0.5) * w, 0.05 + i * 0.04, d * 0.6 + rand() * 0.6, false);
    b.rotation.y = rand() * 3;
    g.add(b);
  }
  return g;
}

/** A reading desk: a slanted top on a carved post, an open book on it. */
export function lectern() {
  const g = new THREE.Group(), wood = toon(WOOD_D, { flat: true });
  g.add(mesh(G.cyl(0.35, 0.45, 0.15, 6), wood, 0, 0.07, 0), mesh(G.cyl(0.09, 0.12, 1.0, 6), wood, 0, 0.6, 0));
  const top = mesh(G.box(0.8, 0.07, 0.55), toon(WOOD_M, { flat: true }), 0, 1.15, 0);
  top.rotation.x = -0.35;
  const book = mesh(G.box(0.7, 0.04, 0.45), toon(0xe8dcc0, { rough: 1 }), 0, 1.2, 0.02, false);
  book.rotation.x = -0.35;
  g.add(top, book);
  return g;
}

/** A floating paper lantern (live: it bobs on the air above the water). */
export function paperLantern(color = 0xffc070) {
  const g = new THREE.Group();
  const paper = mesh(G.cyl(0.2, 0.17, 0.42, 8), toon(0xfff0d0, { emissive: color, glow: 0.8, rough: 1 }), 0, 0, 0, false);
  g.add(paper, mesh(G.cyl(0.13, 0.15, 0.05, 8), toon(WOOD_D), 0, 0.23, 0, false), mesh(G.cyl(0.15, 0.13, 0.05, 8), toon(WOOD_D), 0, -0.23, 0, false));
  return g;
}

/** A sheltered nook round a shrine's fire (the fire at the origin, the open side towards +z): a back wall and a side
 * wall (side -1: on the left, -x; 1: on the right) with an overhang across their tops. 'ruin': an old masonry corner
 * with a column at the angle, a fallen lintel slab for a roof and a flagstone floor; 'rocks': boulders and a leaning
 * slab of rock. userData.walls: the solid parts as lines [x0, z0, x1, z1, r] in the nook's own frame (for collision). */
export function shrineNook(style = 'ruin', side = -1, rand = Math.random) {
  const g = new THREE.Group(), s = side, walls = [];
  if (style === 'ruin') {
    // the back wall: a stretch of masonry with a jagged top, a stone course along it, and a buttress
    g.add(mesh(G.box(4.8, 2.9, 0.7), stone(), 0, 1.45, -2.3));
    for (const [x, w, h] of [[-1.6, 1.4, 0.6], [0.2, 1.2, 0.35], [1.7, 1.0, 0.8]]) g.add(mesh(G.box(w, h, 0.7), stone(STONE_D), x * -s, 2.9 + h / 2, -2.3));
    g.add(mesh(G.box(4.9, 0.22, 0.85), stone(STONE_L), 0, 1.1, -2.3));
    g.add(mesh(G.box(0.8, 1.6, 1.0), stone(STONE_D), -s * 2.4, 0.8, -2.1));
    walls.push([-2.6, -2.3, 2.6, -2.3, 0.5]);
    // the side wall, lower, broken off towards the open side
    g.add(mesh(G.box(0.7, 2.5, 2.6), stone(), s * 2.3, 1.25, -1.0));
    g.add(mesh(G.box(0.7, 1.3, 1.1), stone(STONE_D), s * 2.3, 0.65, 0.85));
    g.add(mesh(G.box(0.85, 0.22, 3.7), stone(STONE_L), s * 2.3, 1.1, -0.45));
    walls.push([s * 2.3, -2.3, s * 2.3, 1.3, 0.5]);
    // a column in the corner, and a lintel slab fallen across the two walls: the overhang
    g.add(column(3.6, 0.42, { rand, moss: true }).translateX(s * 2.3).translateZ(-2.3));
    const slab = mesh(G.box(3.4, 0.34, 2.3), stone(STONE_D), s * 0.75, 3.05, -1.25);
    slab.rotation.set(0.12, 0, -s * 0.06);
    g.add(slab);
    const moss = mesh(G.ico(1, 0), toon(MOSS, { flat: true, rough: 1 }), s * 0.9, 3.25, -1.5, false);
    moss.scale.set(1.4, 0.18, 0.9);
    g.add(moss);
    // a flagstone floor round the fire
    g.add(mesh(G.cyl(1.75, 1.9, 0.2, 9), stone(STONE_D), 0, -0.05, 0, false));
  } else {
    // boulders behind and beside, and a flat slab of rock leaning over the fire from them
    for (const [x, z, w, h] of [[0.2, -2.5, 2.6, 3.4], [-s * 1.9, -2.1, 1.8, 2.4], [s * 2.5, -0.5, 2.2, 2.8], [s * 2.2, 1.2, 1.4, 1.5]]) {
      const r = cliffRock(w, h, rand, rand() < 0.5 ? 0x4f4b58 : 0x56515f);
      r.position.set(x, -0.3, z);
      g.add(r);
    }
    walls.push([-2.6, -2.4, 2.0, -2.4, 0.75], [s * 2.4, -2.0, s * 2.4, 1.4, 0.7]);
    const slab = mesh(G.dod(1), toon(0x5a5562, { flat: true, rough: 1 }), s * 0.8, 2.85, -1.3);
    slab.scale.set(2.0, 0.35, 1.5);
    slab.rotation.set(0.16, 0.3, -s * 0.12);
    g.add(slab);
    const moss = mesh(G.ico(1, 0), toon(MOSS, { flat: true, rough: 1 }), s * 0.8, 3.1, -1.4, false);
    moss.scale.set(1.5, 0.2, 1.1);
    g.add(moss);
  }
  g.userData.walls = walls;
  return g;
}
