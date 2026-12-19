import * as THREE from 'three';
import { toon } from '../core/palette.js';
import { mesh, AG, STONE, STONE_D, STONE_L, rubble, cliffRock, column, archway } from './arch.js';
import { heightAt } from './terrain.js';
import { WALK, SHRINES, SUMMIT } from './layout.js';
import { canvasTex, lightPool } from './look.js';

// The Amber Terraces (east of the hub): old orchard terraces climbing a warm hillside, drystone walls, a gorge with a
// plank bridge, a waterfall with a ledge behind it, a switchback up to the upper terrace (its shrine, and the ladder
// back down to the hub's lane), and a ring of standing stones on the summit, where the third rival will wait.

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
  // the way in from the hub: two old gateposts and a lantern on a pole (the sign by the hub is a waystone)
  for (const sx of [-1, 1]) { W.put(column(2.2, 0.35, { rand: r, moss: true }), 50.5, 3 + sx * 3.9, 0); W.block(50.5, 3 + sx * 3.9, 0.5); }
  // the lower orchard: amber trees in rows, a wall along its rim
  for (const [x, z] of [[66, -8], [70, 5], [78, 3], [80, -6], [67, 1.5], [75, -10]]) { W.put(amberTree(1 + r() * 0.3, r), x, z, r() * 6); W.block(x, z, 0.4); }
  wall(64.5, 7.2, 72, 8.6); wall(79.6, 5, 81.4, -2.5);
  for (const [x, z] of [[70, -9], [76, 7]]) W.put(rubble(3, r, 0.8), x, z, r() * 3);
  W.steps(WALK.find((s) => s.id === 't-stair'), 0x7a6a5c);
  // the middle terrace: a broken wall the Thornbulb stands behind, a ruined hut
  wall(98, -34.5, 103, -31.5, 1.2);
  W.put(archway(2.4, 2.4, 0.8, { pier: 0.7, broken: true, rand: r, color: 0x8a7a6a }), 90, -31, 0.9);
  W.block(90 + Math.cos(0.9) * 1.55, -31 - Math.sin(0.9) * 1.55, 0.5); W.block(90 - Math.cos(0.9) * 1.55, -31 + Math.sin(0.9) * 1.55, 0.5);
  for (const [x, z] of [[94, -18.5], [101, -21]]) { W.put(amberTree(0.9 + r() * 0.3, r), x, z, r() * 6); W.block(x, z, 0.4); }
  // the plank bridge over the gorge: planks, posts, rope rails
  {
    const x0 = 103, x1 = 121, z = -27, y = 6, n = Math.round((x1 - x0) / 0.5), wood = toon(WOOD, { flat: true }), dark = toon(WOOD_D, { flat: true });
    for (let i = 0; i < n; i++) { const p = mesh(AG.box(0.44, 0.12, 3.1), i % 3 ? wood : dark, 0, -0.06, 0); const g = new THREE.Group(); g.add(p); W.put(g, x0 + (i + 0.5) * 0.5, z + (r() - 0.5) * 0.05, (r() - 0.5) * 0.04, y); }
    for (const sx of [-1, 1]) {
      for (let x = x0; x <= x1 + 0.1; x += 4.5) W.put(mesh(AG.cyl(0.09, 0.11, 1.4, 5), dark, 0, 0.5, 0), x, z + sx * 1.6, 0, y);
      const rope = mesh(AG.box(x1 - x0, 0.05, 0.05), toon(0x9a8a6a), 0, 0, 0, false);
      W.put(rope, (x0 + x1) / 2, z + sx * 1.6, 0, y + 1.05);
    }
    // beams under it, and the gorge's walls of rust rock
    for (const x of [107.5, 116.5]) W.put(mesh(AG.box(0.4, 3.5, 3.0), dark, 0, -1.8, 0), x, z, 0, y);
    for (let zz = -50; zz < -8; zz += 5) for (const sx of [-1, 1]) {
      if (Math.abs(zz + 27) < 3) continue;
      W.put(cliffRock(2.5 + r() * 1.5, 7 + r() * 5, r, r() < 0.5 ? ROCK : 0x5c4036), 112 + sx * (5.6 + r()), zz + r() * 2, 0, -8);
    }
  }
  // the waterfall: a sheet of falling water down the cliff into the pool; a ledge runs behind it to a grotto
  {
    const x = 131, z = -46.6, top = 24, bottom = 5.1, h = top - bottom;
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
    for (const [rx, rz, w, hh] of [[126, -52, 4.5, 19], [136.5, -52.5, 4.5, 20], [131, -55, 6, 24], [140, -51, 3.4, 14], [122, -48, 3, 13]]) W.put(cliffRock(w, hh, r, r() < 0.5 ? ROCK : 0x5c4036), rx, rz, 0, heightAt(rx, rz) - 2);
    // ferns and a boulder half hiding the ledge's start
    W.put(cliffRock(1.6, 2.2, r, 0x5c4036), 121.2, -34.8, 0, heightAt(121.2, -34.8) - 0.4); W.block(121.2, -34.8, 1.0);
    for (const [fx, fz] of [[124.8, -31.6], [122.4, -36.8]]) W.put(fern(r), fx, fz, r() * 6);
  }
  // the falls terrace: trees and a fallen column
  for (const [x, z] of [[124, -20], [139, -31], [137, -18]]) { W.put(amberTree(1 + r() * 0.3, r), x, z, r() * 6); W.block(x, z, 0.4); }
  // the upper terrace: the shrine's nook, trees, a wall along the drop to the lane
  W.buildNook(SHRINES.find((s) => s.id === 'terraces'));
  for (const [x, z] of [[108, 7.5], [104, 22.5], [111, 14]]) { W.put(amberTree(1.1 + r() * 0.3, r), x, z, r() * 6); W.block(x, z, 0.4); }
  for (const [x, z] of [[98, 7]]) W.put(rubble(3, r, 0.8), x, z, r() * 3);
  wall(96.4, 6.2, 93.4, 9.8, 0.8); wall(93.4, 9.8, 92.5, 13.6, 0.8); // (the ladder's top is left open, north of it)
  W.steps(WALK.find((s) => s.id === 't-climb'), 0x7a6a5c);
  // the lane below: a fence of posts along it, trees; at its end the cliff with the ladder (live: buildSites)
  for (let x = 48; x < 86; x += 3.1) { const z = laneZ(x) - 2.4; W.put(mesh(AG.cyl(0.08, 0.1, 1.1, 5), toon(WOOD_D, { flat: true }), 0, 0.55, 0), x, z); }
  for (const [x, z] of [[56, 22], [70, 22], [82, 21]]) { W.put(amberTree(0.9 + r() * 0.3, r), x, z, r() * 6); }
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
  for (const [x, z] of [[164.5, 41.5], [165, 32.6], [171.5, 40.4], [172, 34]]) W.put(rubble(3, r, 0.6), x, z, r() * 3);
  W.shaftSpots.push([100, -24, 3, 14], [132, -22, 3.2, 16]);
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
