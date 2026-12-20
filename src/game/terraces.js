import * as THREE from 'three';
import { toon } from '../core/palette.js';
import { mesh, AG, STONE, STONE_D, STONE_L, rubble, cliffRock, column, archway, ruinWall } from './arch.js';
import { heightAt } from './terrain.js';
import { WALK, SHRINES, SUMMIT } from './layout.js';
import { canvasTex, lightPool } from './look.js';

// The Amber Terraces (east of the hub): old orchard terraces climbing a warm hillside over a lowland, drystone walls,
// two ways up to the middle terrace (a stair, a cart track), a gorge with a plank bridge (or the low way round its
// foot), a waterfall with a ledge behind it, a switchback past a shelf up to the upper terrace (its shrine, and the
// ladder back down to the lane), and a ring of standing stones on the summit, where the third rival will wait. Off the
// ways: the old press house, the beekeeper's hut, the shelf's lookout and a bench under a tree.

function seeded(s) { return () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
const WOOD = 0x6a4a30, WOOD_D = 0x4a3424, ROCK = 0x6a4c40;
const LEAVES = [0xc8782a, 0xd8963a, 0xa8502a, 0xb8862e];

/** A tree of the terraces: a crooked trunk and round crowns of amber and rust leaves. */
export function amberTree(s = 1, rand = Math.random) {
  const g = new THREE.Group(), bark = toon(0x4a3a2e, { flat: true });
  let x = 0, y = 0;
  for (let i = 0; i < 3; i++) {
    const seg = mesh(AG.cyl(0.16 - i * 0.03, 0.24 - i * 0.03, 1.3, 6), bark, x, y + 0.65, 0);
    seg.rotation.z = (rand() - 0.5) * 0.45;
    g.add(seg);
    x += -Math.sin(seg.rotation.z) * 1.2; y += 1.2;
  }
  for (let i = 0; i < 4; i++) {
    const c = mesh(AG.ico(1, 0), toon(LEAVES[Math.floor(rand() * LEAVES.length)], { flat: true, rough: 1 }), x + (rand() - 0.5) * 1.8, y + 0.4 + (rand() - 0.2) * 0.9, (rand() - 0.5) * 1.8);
    c.scale.set(1.1 + rand() * 0.6, 0.8 + rand() * 0.4, 1.1 + rand() * 0.6);
    g.add(c);
  }
  g.scale.setScalar(s);
  return g;
}

/** A drystone wall: a row of flat stones, a little uneven. */
function dryWall(len, rand, h = 0.9) {
  const g = new THREE.Group(), n = Math.max(2, Math.round(len / 0.7));
  for (let row = 0; row < 2; row++) for (let i = 0; i < n; i++) {
    if (row === 1 && rand() < 0.25) continue;
    const b = mesh(AG.box(0.75, h * 0.5, 0.6), toon(rand() < 0.5 ? 0x8a7a6a : 0x7a6a5c, { flat: true }), -len / 2 + (i + 0.5) * (len / n) + (row ? 0.3 : 0), h * 0.25 + row * h * 0.5, (rand() - 0.5) * 0.08);
    b.rotation.y = (rand() - 0.5) * 0.15;
    g.add(b);
  }
  return g;
}

export function buildTerraces(W) {
  const r = seeded(29);
  const wall = (x0, z0, x1, z1, h = 0.9) => {
    const len = Math.hypot(x1 - x0, z1 - z0), rot = Math.atan2(-(z1 - z0), x1 - x0);
    const x = (x0 + x1) / 2, z = (z0 + z1) / 2;
    W.put(dryWall(len, r, h), x, z, rot, heightAt(x, z) - 0.05);
    W.blockLine(x0, z0, x1, z1, 0.4);
  };
  const near = (x, z, pts, d) => pts.some(([ax, az], i) => {
    if (i === pts.length - 1) return false;
    const [bx, bz] = pts[i + 1], lx = bx - ax, lz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * lx + (z - az) * lz) / (lx * lx + lz * lz)));
    return Math.hypot(x - ax - lx * t, z - az - lz * t) < d;
  });
  const tree = (x, z, s = 1) => { W.put(amberTree(s + r() * 0.3, r), x, z, r() * 6); W.block(x, z, 0.4); };
  // the way in from the hub: two old gateposts (the sign by the hub is a waystone)
  for (const sx of [-1, 1]) { W.put(column(2.2, 0.35, { rand: r, moss: true }), 62, 3 + sx * 5.1, 0); W.block(62, 3 + sx * 5.1, 0.5); }
  // the lowland under the terraces: a few trees, a broken cart, the lane along its south side
  for (const [x, z] of [[78, 8], [74, 21], [94, 26], [86, 6]]) tree(x, z, 0.9);
  {
    const cart = new THREE.Group(), wood = toon(WOOD, { flat: true }), dark = toon(WOOD_D, { flat: true });
    cart.add(mesh(AG.box(1.8, 0.5, 3.2), wood, 0, 0.7, 0));
    const wheel = mesh(AG.cyl(0.6, 0.6, 0.15, 10), dark, 1.0, 0.45, -0.8); wheel.rotation.z = Math.PI / 2; cart.add(wheel);
    const fallen = mesh(AG.cyl(0.6, 0.6, 0.15, 10), dark, -1.3, 0.1, 0.6); cart.add(fallen);
    cart.rotation.z = 0.12;
    W.put(cart, 90, 14, 0.6); W.blockLine(89.4, 12.6, 90.6, 15.4, 1.0);
  }
  // the orchard: amber trees in rows (gaps where the ways run), drystone walls along its rim
  const ways = [[[88, 2], [106, -4], [114, -20]], [[106, -4], [118, -14]], [[106, -4], [122, 4], [128, 8]], [[90, 12], [106, -4]]];
  for (let z = -20; z <= 12; z += 6.5) for (let x = 90; x <= 124; x += 6.8) {
    const tx = x + (r() - 0.5) * 1.4 + (Math.round(z) % 2 ? 2.5 : 0), tz = z + (r() - 0.5) * 1.2;
    if (Math.hypot(tx - 106, tz + 4) > 19.5 || ways.some((w) => near(tx, tz, w, 3.4))) continue;
    tree(tx, tz, 0.85);
  }
  wall(92, -18.5, 99, -23.5); wall(121, 8.5, 116, 13.5); wall(95, 12.5, 101, 15.5);
  for (const [x, z] of [[100, -20], [123, -8]]) W.put(rubble(3, r, 0.8), x, z, r() * 3);
  W.steps(WALK.find((s) => s.id === 't-stair'), 0x7a6a5c);
  // the old press house: broken walls, the great millstone, barrels
  {
    for (const [x, z, w, rot] of [[128.5, 16.5, 5, 0.6], [137.5, 16, 4.5, -0.5], [139.5, 8, 3.5, 1.5]]) {
      W.put(ruinWall(w, 2.6 + r(), 0.6, { rand: r, windows: 1 }), x, z, rot);
      const c = Math.cos(rot), sn = Math.sin(rot);
      W.blockLine(x - c * (w / 2 - 0.3), z + sn * (w / 2 - 0.3), x + c * (w / 2 - 0.3), z - sn * (w / 2 - 0.3), 0.45);
    }
    const mill = mesh(AG.cyl(1.4, 1.4, 0.5, 14), toon(0x8a7c70, { flat: true }), 0, 0.25, 0);
    W.put(mill, 131, 9); W.block(131, 9, 1.5);
    for (const [x, z] of [[136.5, 6.5], [137.3, 7.6]]) { W.put(mesh(AG.cyl(0.42, 0.38, 0.9, 8), toon(WOOD, { flat: true }), 0, 0.45, 0), x, z); W.block(x, z, 0.45); }
  }
  // the middle terrace: a broken wall the Thornbulb stands behind, a ruined arch, trees
  wall(138, -58.5, 143, -55.5, 1.2);
  W.put(archway(2.4, 2.4, 0.8, { pier: 0.7, broken: true, rand: r, color: 0x8a7a6a }), 128, -54, 0.9);
  W.block(128 + Math.cos(0.9) * 1.55, -54 - Math.sin(0.9) * 1.55, 0.5); W.block(128 - Math.cos(0.9) * 1.55, -54 + Math.sin(0.9) * 1.55, 0.5);
  for (const [x, z] of [[122, -47], [133, -34], [139, -64]]) tree(x, z, 0.9);
  // the cart track: a dry wall along its outer edge
  wall(142, -15.5, 149, -22); wall(153, -27, 154.5, -34);
  // the beekeeper's hut at the end of its path: a fallen hut, skeps on a bench
  {
    W.put(ruinWall(3.5, 2.0, 0.5, { rand: r, windows: 1 }), 118, -83.2, 0.2); W.blockLine(116.4, -82.8, 119.6, -83.5, 0.4);
    W.put(mesh(AG.box(2.6, 0.4, 0.6), toon(WOOD, { flat: true }), 0, 0.5, 0), 122.5, -82, 0.8); W.block(122.5, -82, 0.9);
    for (const dx of [-0.8, 0, 0.8]) W.put(mesh(AG.cone(0.32, 0.6, 7), toon(0xb08a4a, { flat: true }), 0, 1.0, 0), 122.5 + dx * 0.7, -82 - dx * 0.7, 0);
    tree(116, -78, 0.8);
  }
  // the plank bridge over the gorge: planks, posts, rope rails
  {
    const x0 = 163, x1 = 184, z = -50, y = 6, n = Math.round((x1 - x0) / 0.5), wood = toon(WOOD, { flat: true }), dark = toon(WOOD_D, { flat: true });
    for (let i = 0; i < n; i++) { const p = mesh(AG.box(0.44, 0.12, 3.1), i % 3 ? wood : dark, 0, -0.06, 0); const g = new THREE.Group(); g.add(p); W.put(g, x0 + (i + 0.5) * 0.5, z + (r() - 0.5) * 0.05, (r() - 0.5) * 0.04, y); }
    for (const sx of [-1, 1]) {
      for (let x = x0; x <= x1 + 0.1; x += 4.2) W.put(mesh(AG.cyl(0.09, 0.11, 1.4, 5), dark, 0, 0.5, 0), x, z + sx * 1.6, 0, y);
      const rope = mesh(AG.box(x1 - x0, 0.05, 0.05), toon(0x9a8a6a), 0, 0, 0, false);
      W.put(rope, (x0 + x1) / 2, z + sx * 1.6, 0, y + 1.05);
    }
    // beams under it, and the gorge's walls of rust rock
    for (const x of [167.5, 176.5]) W.put(mesh(AG.box(0.4, 3.5, 3.0), dark, 0, -1.8, 0), x, z, 0, y);
    for (let zz = -74; zz < -12; zz += 5) for (const sx of [-1, 1]) {
      if (Math.abs(zz - z) < 3) continue;
      const gx = 172 - (zz + 48) * (zz > -48 ? 2 / 36 : 0);
      W.put(cliffRock(2.5 + r() * 1.5, 7 + r() * 5, r, r() < 0.5 ? ROCK : 0x5c4036), gx + sx * (7 + r()), zz + r() * 2, 0, -8);
    }
  }
  // the gorge's foot (the low way): boulders and ferns along it
  for (const [x, z, w, hh] of [[160, -90, 2.4, 3], [182, -103, 3, 3.5], [210, -96, 2.6, 3], [228, -76, 3, 4]]) { W.put(cliffRock(w, hh, r, r() < 0.5 ? ROCK : 0x5c4036), x, z, 0, heightAt(x, z) - 0.6); }
  for (const [x, z] of [[176, -91], [200, -101], [218, -88]]) W.put(fern(r), x, z, r() * 6);
  W.put(rubble(4, r, 1), 196, -95);
  // the waterfall: a sheet of falling water down the cliff into the pool; a ledge runs behind it to a grotto
  {
    const x = 196, z = -75.6, top = 24, bottom = 5.1, h = top - bottom;
    const tex = canvasTex(64, (g, s) => {
      g.fillStyle = 'rgba(200,230,240,0.55)'; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 40; i++) { g.fillStyle = `rgba(255,255,255,${0.25 + Math.random() * 0.5})`; g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 6 + Math.random() * 14); }
    }, { repeat: null, srgb: true });
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(2, 4);
    const sheet = new THREE.Mesh(new THREE.PlaneGeometry(5, h), new THREE.MeshStandardMaterial({ map: tex, color: 0xc8e4ec, emissive: 0x284048, transparent: true, opacity: 0.82, roughness: 0.2, depthWrite: false, side: THREE.DoubleSide }));
    sheet.position.set(x, bottom + h / 2, z);
    W.addLive(sheet, x, z, 8);
    const foam = new THREE.Mesh(new THREE.CircleGeometry(2.4, 20).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xe8f4f8, transparent: true, opacity: 0.45, depthWrite: false }));
    foam.position.set(x, 5.25, z + 1.6);
    W.addLive(foam, x, z, 4);
    W.anim.push((dt, t) => { if (sheet.parent.visible) { tex.offset.y = (t * 1.4) % 1; foam.scale.setScalar(1 + Math.sin(t * 5) * 0.06); } });
    // the cliff it falls from, and rocks round the pool
    for (const [rx, rz, w, hh] of [[191, -81, 4.5, 19], [201.5, -81.5, 4.5, 20], [196, -84, 6, 24], [205, -80, 3.4, 14], [187, -77, 3, 13]]) W.put(cliffRock(w, hh, r, r() < 0.5 ? ROCK : 0x5c4036), rx, rz, 0, heightAt(rx, rz) - 2);
    // ferns and a boulder half hiding the ledge's start
    W.put(cliffRock(1.6, 2.2, r, 0x5c4036), 186.2, -63.8, 0, heightAt(186.2, -63.8) - 0.4); W.block(186.2, -63.8, 1.0);
    for (const [fx, fz] of [[189.8, -60.6], [187.4, -65.8]]) W.put(fern(r), fx, fz, r() * 6);
  }
  // the falls terrace: trees
  for (const [x, z] of [[188, -40], [210, -46], [183, -57]]) tree(x, z);
  // the switchback and the shelf: a dry wall on the shelf's east rim; at the lookout east a cairn and a bench of stone
  wall(212, -4, 213.5, 3.5); wall(208.5, 10.5, 202, 11.5);
  for (const [x, z] of [[198, -2], [209, 6]]) tree(x, z, 0.9);
  {
    const cairn = rubble(6, r, 0.7);
    W.put(cairn, 233, 5.5); W.block(233, 5.5, 0.9);
    W.put(mesh(AG.box(1.8, 0.45, 0.55), toon(0x8a7c70, { flat: true }), 0, 0.22, 0), 229.5, 12, 0.2); W.block(229.5, 12, 0.9);
  }
  // the upper terrace: the shrine's nook, trees, a wall along the drop to the lane
  W.buildNook(SHRINES.find((s) => s.id === 'terraces'));
  for (const [x, z] of [[144, 26], [155, 25.5]]) tree(x, z, 1.1);
  W.put(rubble(3, r, 0.8), 147, 32, r() * 3);
  wall(137, 27.2, 134, 30.8, 0.8); wall(134, 30.8, 133.1, 34.6, 0.8); // (the ladder's top is left open, north of it)
  W.put(cliffRock(2.2, 3.5, r, ROCK), 131.8, 41.4, 0, heightAt(131.8, 41.4) - 1); W.block(131.8, 41.4, 1.0); // (the cliff's foot north of the ladder)
  W.steps(WALK.find((s) => s.id === 't-climb'), 0x7a6a5c);
  // off it, north: an old bench under a tree, looking out (a quiet place)
  tree(146, 73, 1.2);
  W.put(mesh(AG.box(2.0, 0.42, 0.55), toon(WOOD, { flat: true }), 0, 0.45, 0), 149.5, 71.5, 0.1); W.block(149.5, 71.5, 0.9);
  // the lane below: a fence of posts along its narrow part, trees
  for (let x = 102; x < 125; x += 3.1) { const z = laneZ(x) - 2.4; W.put(mesh(AG.cyl(0.08, 0.1, 1.1, 5), toon(WOOD_D, { flat: true }), 0, 0.55, 0), x, z); }
  for (const [x, z] of [[98, 41], [110, 45.5], [121, 43.5]]) W.put(amberTree(0.9 + r() * 0.3, r), x, z, r() * 6);
  // the summit: a ring of standing stones (open west, where you come up, and east, to the altar)
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + 0.1, ca = Math.cos(a);
    if (ca < -0.93 || ca > 0.95) continue;
    const rr = SUMMIT.r + 0.9, x = SUMMIT.x + ca * rr, z = SUMMIT.z + Math.sin(a) * rr, hh = 3 + r() * 2.2;
    const st = new THREE.Group();
    const m = mesh(AG.box(1.3, hh, 0.8), toon(r() < 0.5 ? 0x8a7c70 : 0x7a6c62, { flat: true }), 0, hh / 2, 0);
    m.rotation.z = (r() - 0.5) * 0.12;
    st.add(m);
    if (r() < 0.4) st.add(mesh(AG.ico(0.6, 0), toon(0x5a6a3a, { flat: true }), 0, hh, 0, false));
    W.put(st, x, z, -a + Math.PI / 2, 14 - 0.1);
    W.block(x, z, 0.75);
    W.camBlocks.push({ x, z, r: 0.8 });
  }
  // two tall stones flank the way in (the third rival's fog wall will stand between them)
  for (const sx of [-1, 1]) {
    const { x, z, yaw } = SUMMIT.gate, px = x + Math.cos(yaw) * sx * 2.9, pz = z - Math.sin(yaw) * sx * 2.9;
    W.put(mesh(AG.box(1.1, 5.6, 1.1), toon(0x7a6c62, { flat: true }), 0, 2.8, 0), px, pz, yaw);
    W.block(px, pz, 0.7);
  }
  for (const [x, z] of [[224.5, 71.5], [225, 62.6], [231.5, 70.4], [232, 64]]) W.put(rubble(3, r, 0.6), x, z, r() * 3);
  W.shaftSpots.push([140, -46, 3, 14], [197, -44, 3.2, 16], [106, -6, 3, 14]);
}

function laneZ(x) {
  const pts = WALK.find((s) => s.id === 't-lane').pts;
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i], [bx, bz] = pts[i + 1];
    if ((x - ax) * (x - bx) <= 0) return az + ((x - ax) / (bx - ax)) * (bz - az);
  }
  return pts[pts.length - 1][1];
}

function fern(r) {
  const g = new THREE.Group(), m = toon(0x6a7a34, { flat: true, side: THREE.DoubleSide });
  for (let i = 0; i < 6; i++) {
    const f = mesh(AG.cone(0.18, 1.1, 3), m, 0, 0.45, 0, false);
    f.rotation.set(0.9 + r() * 0.3, (i / 6) * Math.PI * 2, 0);
    g.add(f);
  }
  return g;
}
