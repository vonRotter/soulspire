import * as THREE from 'three';
import { toon, sharedGeo, COLORS, compact } from '../core/palette.js';
import { darken } from '../core/bean.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// The vale's foes and friends: moss, stone and old iron, with faces (no gore). A foe that is about to attack glows
// (its own material, so one foe can glow alone): setGlow(group, 0..1).

const sph = (r, w = 14, h = 10) => sharedGeo(`sph${r}|${w}|${h}`, () => new THREE.SphereGeometry(r, w, h));
const cyl = (a, b, h, s = 8) => sharedGeo(`cyl${a}|${b}|${h}|${s}`, () => new THREE.CylinderGeometry(a, b, h, s));
const cone = (r, h, s = 8) => sharedGeo(`cone${r}|${h}|${s}`, () => new THREE.ConeGeometry(r, h, s));
const ico = (r, d = 0) => sharedGeo(`ico${r}|${d}`, () => new THREE.IcosahedronGeometry(r, d));

function own(color, opts = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.85, flatShading: !!opts.flat, metalness: opts.metal || 0 }); }
const box = (w, h, d) => sharedGeo(`mbox${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d));
const stoneM = (c = 0x77717f) => toon(c, { flat: true, rough: 0.95 });
const ironM = (c = 0x3c3840) => toon(c, { metal: 0.65, rough: 0.45, flat: true });
/** Glowing eyes (amber), for the vale's foes. */
function glowEyes(g, y, z, s = 1, color = 0xffc060) {
  for (const k of [-1, 1]) { const e = mesh(sph(0.065 * s, 8, 6), toon(color, { emissive: color, glow: 3 }), k * 0.13 * s, y, z); e.scale.set(1.2, 0.8, 0.5); g.add(e); }
}
function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, typeof mat === 'number' ? toon(mat) : mat);
  m.position.set(x, y, z);
  return m;
}
function eyes(g, y, z, s = 1, brow = true) {
  for (const k of [-1, 1]) {
    const w = mesh(sph(0.11 * s), COLORS.white, k * 0.14 * s, y, z);
    w.scale.set(1, 1.1, 0.6);
    g.add(w, mesh(sph(0.055 * s, 8, 6), COLORS.ink, k * 0.14 * s, y - 0.01, z + 0.06 * s));
    if (brow) { const b = mesh(sharedGeo('brow', () => new THREE.BoxGeometry(0.16, 0.035, 0.04)), COLORS.ink, k * 0.14 * s, y + 0.13 * s, z + 0.03); b.rotation.z = k * -0.35; g.add(b); }
  }
}

/** Glow 0..1: the warning before an attack (yellow-white, brighter as the attack comes). */
export function setGlow(g, k, color = 0xfff0a0) {
  for (const m of g.userData.glow || []) { m.emissive.setHex(color); m.emissiveIntensity = k * 0.9; }
}
/** A short white flash when hit. */
export function setFlash(g, on) {
  for (const m of g.userData.glow || []) if (on) { m.emissive.setHex(0xffffff); m.emissiveIntensity = 0.8; }
}

const joint = (parent, x, y, z) => { const j = new THREE.Group(); j.position.set(x, y, z); parent.add(j); return j; };
/** A capsule or box hanging from its top (limbs that swing from a joint). */
const hangCap = (r, len) => sharedGeo(`hcap${r}|${len}`, () => new THREE.CapsuleGeometry(r, len, 4, 8).translate(0, -len / 2 - r * 0.6, 0));
const hangBox = (w, h, d) => sharedGeo(`hbox${w}|${h}|${d}`, () => new THREE.BoxGeometry(w, h, d).translate(0, -h / 2, 0));
const lerp = (a, b, k) => a + (b - a) * k;
/** Only the bigger parts cast shadows; then the parts on each joint are merged (fewer draws). */
const shadows = (g, min = 0.12) => { g.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingSphere?.(); o.castShadow = (o.geometry.boundingSphere?.radius || 0) > Math.max(min, 0.2); } }); compact(g, { protect: g.userData.glow || [] }); };

// ---- shapes for more detailed models (all shared, so a second foe of a kind costs no new geometry) ----
/** A small seeded random: the same lumps and chips every time. */
function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Moves every vertex by f (vertices at the same place move together, so no cracks open), then fresh normals. */
function displace(geo, f) {
  const p = geo.attributes.position, seen = new Map(), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`;
    let o = seen.get(k);
    if (!o) { o = f(v.clone()); seen.set(k, o); }
    p.setXYZ(i, o.x, o.y, o.z);
  }
  geo.computeVertexNormals();
  return geo;
}
/** A rock: a chipped ball (with flat-shaded stone it looks chiselled). */
const rock = (r, seed, [sx, sy, sz] = [1, 1, 1], det = 1, amt = 0.24) => sharedGeo(`rock${r}|${seed}|${sx}|${sy}|${sz}|${det}|${amt}`, () => {
  const rnd = seeded(seed), s = new THREE.Vector3(sx, sy, sz);
  return displace(new THREE.IcosahedronGeometry(r, det), (v) => v.multiplyScalar(1 + (rnd() - 0.5) * amt).multiply(s));
});
/** A soft lumpy ball (moss, a body): gentle bumps from a few crossing waves. */
const lumpy = (r, seed, [sx, sy, sz] = [1, 1, 1], amt = 0.08, w = 18, h = 14) => sharedGeo(`lumpy${r}|${seed}|${sx}|${sy}|${sz}|${amt}|${w}|${h}`, () => {
  const rnd = seeded(seed), ph = [rnd() * 6, rnd() * 6, rnd() * 6], fq = [3 + rnd() * 3, 3 + rnd() * 3, 3 + rnd() * 3], s = new THREE.Vector3(sx, sy, sz);
  return displace(new THREE.SphereGeometry(r, w, h), (v) => {
    const n = v.clone().normalize(), b = Math.sin(n.x * fq[0] + ph[0]) + Math.sin(n.y * fq[1] + ph[1]) + Math.sin(n.z * fq[2] + ph[2]);
    return v.multiplyScalar(1 + (b / 3) * amt).multiply(s);
  });
});
/** A ribbed ball (a bud): n ridges from top to bottom, flatter at the front where the mouth is. */
const ribbed = (r, n, amt, w = 24, h = 16) => sharedGeo(`ribbed${r}|${n}|${amt}|${w}|${h}`, () => displace(new THREE.SphereGeometry(r, w, h), (v) => {
  const a = Math.atan2(v.x, v.z), side = Math.hypot(v.x, v.z) / r;
  return v.multiplyScalar(1 + Math.abs(Math.cos((a * n) / 2)) * amt * side * (0.4 + 0.6 * (1 - Math.max(0, Math.cos(a)))));
}));
/** A rounded box (bevelled plates read as forged or cut, not as blocks). */
const rbox = (w, h, d, r = 0.035) => sharedGeo(`rbox${w}|${h}|${d}|${r}`, () => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.2, h / 2.2, d / 2.2)));
const hangRbox = (w, h, d, r = 0.035) => sharedGeo(`hrbox${w}|${h}|${d}|${r}`, () => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.2, h / 2.2, d / 2.2)).translate(0, -h / 2, 0));
/** A turned shape from [radius, height] points (helms, cups, drops); the points are put bottom to top, so it faces out. */
const lathe = (key, pts, segs = 14) => sharedGeo(`lathe-${key}`, () => {
  const p = pts[0][1] > pts[pts.length - 1][1] ? [...pts].reverse() : pts;
  return new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), segs);
});
/** Turns a blade so it points along dir with its face (cupped side) towards up. */
function aim(m, dir, up = new THREE.Vector3(0, 1, 0)) {
  const y = dir.clone().normalize(), x = new THREE.Vector3().crossVectors(y, up).normalize(), z = new THREE.Vector3().crossVectors(x, y);
  m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  return m;
}
/** A blade along +y (a leaf, petal, feather vane or flipper): pointed at the tip, cupped across, curled forward (+z). */
const blade = (len, wid, { curl = 0.25, cup = 0.3, base = 0.18, seg = 6 } = {}) => sharedGeo(`blade${len}|${wid}|${curl}|${cup}|${base}|${seg}`, () => {
  const geo = new THREE.PlaneGeometry(1, 1, 4, seg), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = p.getY(i) + 0.5, w = (wid / 2) * Math.pow(Math.sin(Math.PI * (base + v * (1 - base))), 0.75);
    p.setXYZ(i, u * w, v * len, cup * wid * Math.abs(u) ** 1.6 * 0.5 + curl * len * v * v);
  }
  geo.computeVertexNormals();
  return geo;
});
const twoSided = (color, rough = 0.85) => new THREE.MeshStandardMaterial({ color, roughness: rough, side: THREE.DoubleSide });
/** Points a part along its outward direction from a centre (thorns, tufts, spikes). */
function outward(m, cx = 0, cy = 0, cz = 0) { m.lookAt(m.position.x * 2 - cx, m.position.y * 2 - cy, m.position.z * 2 - cz); m.rotateX(Math.PI / 2); return m; }
/** Moves the parts of a still group (built on its own for easy placing) onto parent, where they merge with the rest. */
function bake(parent, grp) {
  grp.updateMatrix();
  for (const c of [...grp.children]) { c.applyMatrix4(grp.matrix); parent.add(c); }
  return parent;
}
/** A clump of grass or moss: a few thin blades. */
function tuft(parent, x, y, z, color, n = 4, h = 0.16, seed = 1, spread = 0.5) {
  const rnd = seeded(seed);
  for (let i = 0; i < n; i++) {
    const c = mesh(cone(0.025, h * (0.7 + rnd() * 0.5), 3), color, x + (rnd() - 0.5) * 0.06, y, z + (rnd() - 0.5) * 0.06);
    c.rotation.set((rnd() - 0.5) * spread, rnd() * 3, (rnd() - 0.5) * spread);
    c.position.y += c.geometry.parameters.height * 0.4;
    parent.add(c);
  }
}


/**
 * The foes' and friends' poses. Each model has userData.anim(s), called every frame with
 * s = { t: time, move: 0..1 (walking), wind: 0..1 or -1 (the wind-up before an attack), strike: 1..0 (just struck),
 * guardOff: the shield knocked aside (the Stonewarden) }.
 */

/** Mossling: a squat moss creature on short legs, under a carved stone helm with a glowing rune and little glowing
 * mushrooms, a stone chest plate on vine straps, iron pauldrons, moss strands that sway, and a moss-grown rock club in
 * its right fist. About 1.35 tall. */
export function makeMossling() {
  const g = new THREE.Group(), body = own(0x3d5a32), top = own(0x4f7038), limb = own(0x34502b);
  const stone = stoneM(), stoneD = stoneM(0x5e5966), stoneL = stoneM(0x9a94a4), iron = ironM(), bark = toon(0x4a3a2a, { flat: true });
  const mossL = toon(0x76a04a), mossD = toon(0x2a3f22), vineM = toon(0x2a3a22);
  const rune = toon(0xffb050, { emissive: 0xff9030, glow: 1.8 }), shroom = toon(0x8fe8d8, { emissive: 0x3aa890, glow: 0.9 });
  // legs: a thick thigh and a stone-shod foot with three claws
  const legs = [-1, 1].map((k) => {
    const hip = joint(g, k * 0.22, 0.36, 0);
    hip.add(mesh(lumpy(0.14, 11 + k, [1, 1.15, 1], 0.12, 10, 8), limb, 0, -0.06, 0), mesh(hangCap(0.1, 0.1), limb));
    hip.add(mesh(rock(0.15, 20 + k, [1, 0.55, 1.3], 0, 0.2), stoneD, 0, -0.29, 0.04));
    for (const t of [-1, 0, 1]) { const c = mesh(cone(0.032, 0.1, 4), stoneL, t * 0.07, -0.31, 0.22); c.rotation.x = Math.PI / 2 - 0.3; hip.add(c); }
    return hip;
  });
  const torso = joint(g, 0, 0.36, 0);
  torso.add(mesh(lumpy(0.52, 3, [1, 0.92, 0.88], 0.07), body, 0, 0.34, 0), mesh(lumpy(0.48, 4, [1.05, 0.55, 0.9], 0.14), top, 0, 0.5, -0.1));
  // moss over the back and shoulders: tufts of blades and soft clumps
  const rnd = seeded(7);
  for (let i = 0; i < 14; i++) {
    const a = Math.PI * 0.45 + rnd() * Math.PI * 1.1, el = 0.15 + rnd() * 1.1;
    const x = Math.sin(a) * Math.cos(el) * 0.5, y = 0.5 + Math.sin(el) * 0.27, z = -0.1 + Math.cos(a) * Math.cos(el) * 0.45;
    if (i % 3 === 0) torso.add(mesh(lumpy(0.09, 40 + i, [1, 0.6, 1], 0.2, 8, 6), i % 2 ? mossL : top, x, y, z));
    else { const tf = new THREE.Group(); tf.position.set(x, y, z); tuft(tf, 0, 0, 0, i % 2 ? mossL : 0x5f8a3e, 4, 0.15, i, 0.7); tf.lookAt(x * 2, y * 2 - 0.5, z * 2 + 0.1); tf.rotateX(Math.PI / 2); bake(torso, tf); }
  }
  // a stone chest plate with a carved rune, on vine straps; a vine belt; lichen spots on the belly
  const plate = mesh(rock(0.28, 31, [0.95, 0.55, 0.22], 1, 0.14), stone, 0, 0.16, 0.42); plate.rotation.x = 0.15;
  torso.add(plate);
  for (const [x, y, rz] of [[-0.06, 0.2, 0.5], [0.06, 0.2, -0.5], [0, 0.1, 0]]) { const r = mesh(box(rz ? 0.025 : 0.1, rz ? 0.14 : 0.025, 0.02), rune, x, y, 0.5); r.rotation.set(0.15, 0, rz); torso.add(r); }
  const belt = mesh(sharedGeo('mBelt', () => new THREE.TorusGeometry(0.47, 0.04, 5, 18)), vineM, 0, 0.08, 0); belt.rotation.x = Math.PI / 2;
  torso.add(belt);
  for (const k of [-1, 1]) { const st = mesh(box(0.05, 0.05, 0.9), vineM, k * 0.2, 0.55, 0.05); st.rotation.x = 0.5; torso.add(st); }
  for (const [x, y, z] of [[-0.3, 0.3, 0.35], [0.33, 0.15, 0.33], [-0.2, -0.02, 0.44]]) { const sp = mesh(sph(0.05, 8, 6), 0x9ab86a, x, y, z); sp.scale.set(1, 1, 0.3); outward(sp, 0, 0.34, 0); torso.add(sp); }
  // moss strands hanging from the belt (they sway)
  const strands = [];
  for (const [x, z] of [[-0.3, 0.33], [0.12, 0.46], [0.38, 0.26], [-0.4, -0.15]]) {
    const s0 = joint(torso, x, 0.06, z);
    s0.add(mesh(hangCap(0.028, 0.08), mossD), mesh(hangCap(0.022, 0.07), mossL, 0.01, -0.13, 0.005));
    strands.push(s0);
  }
  // the helm: a chipped stone dome with a rim and a brow ridge, cheek guards, a glowing rune; eyes under it; tusks
  const head = joint(torso, 0, 0.62, 0.04);
  const helm = mesh(lathe('mHelm', [[0.001, 0.42], [0.18, 0.4], [0.32, 0.32], [0.41, 0.16], [0.44, 0.02], [0.47, -0.01], [0.46, -0.05], [0.4, -0.05]], 12), stone);
  helm.scale.set(1, 0.9, 1);
  head.add(helm, mesh(rock(0.2, 33, [1.85, 0.42, 0.6], 1, 0.16), stoneD, 0, 0.01, 0.3));
  for (const k of [-1, 1]) { const ch = mesh(rock(0.13, 34 + k, [0.7, 1.05, 0.95], 0, 0.2), stoneD, k * 0.34, -0.12, 0.2); ch.rotation.y = k * 0.3; head.add(ch); }
  const gem = mesh(sharedGeo('mRune', () => new THREE.OctahedronGeometry(0.06, 0)), rune, 0, 0.2, 0.39); gem.scale.set(0.8, 1.3, 0.4);
  head.add(gem);
  glowEyes(head, -0.12, 0.41, 1.1);
  const mouthM = mesh(box(0.18, 0.035, 0.03), toon(0x1e2a18), 0, -0.27, 0.43); mouthM.rotation.z = 0.1;
  head.add(mouthM);
  for (const k of [-1, 1]) { const tk = mesh(cone(0.03, 0.09, 5), 0xe8dcc0, k * 0.1, -0.24, 0.44); tk.rotation.z = -k * 0.25; head.add(tk); }
  // little glowing mushrooms and sprouts on the helm
  for (const [x, z, s, tilt] of [[-0.22, -0.12, 1, 0.3], [-0.12, -0.24, 0.7, 0.1], [0.24, -0.18, 0.85, -0.3]]) {
    const m = new THREE.Group(); m.position.set(x, 0.3 - Math.hypot(x, z) * 0.3, z); m.rotation.z = tilt;
    m.add(mesh(cyl(0.022 * s, 0.03 * s, 0.14 * s, 6), 0xe8e0c8, 0, 0.07 * s, 0));
    const capM = mesh(sharedGeo('mShroom', () => new THREE.SphereGeometry(0.08, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2)), shroom, 0, 0.13 * s, 0); capM.scale.set(s, s * 0.8, s);
    m.add(capM);
    bake(head, m);
  }
  for (const [x, z, r] of [[0.08, -0.3, 0.2], [0.3, 0.0, -0.5]]) { const l = mesh(blade(0.24, 0.1, { curl: 0.3 }), twoSided(0x6a9a3a), x, 0.32, z); l.rotation.set(0, r * 3, r); head.add(l); }
  // arms: an iron pauldron with rivets and moss on it, a lumpy arm, a bracer bound with vine, a knuckled fist
  const arm = (k) => {
    const sh = joint(torso, k * 0.52, 0.46, 0.02);
    const pd = mesh(sharedGeo('mpaul', () => new THREE.SphereGeometry(0.24, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2)), iron, 0, 0.06, 0); pd.rotation.z = -k * 0.5;
    const pd2 = mesh(sharedGeo('mpaul2', () => new THREE.SphereGeometry(0.2, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2)), ironM(0x4a4650), k * 0.06, -0.02, 0); pd2.rotation.z = -k * 0.7;
    sh.add(pd, pd2, mesh(lumpy(0.08, 50 + k, [1.3, 0.5, 1.1], 0.25, 8, 6), mossL, -k * 0.05, 0.24, -0.04));
    for (const z of [-0.12, 0, 0.12]) sh.add(mesh(sph(0.022, 6, 4), stoneL, k * 0.17, 0.16, z));
    sh.add(mesh(hangCap(0.1, 0.12), limb));
    const el = joint(sh, 0, -0.3, 0);
    el.add(mesh(sharedGeo('mBracer', () => new THREE.CylinderGeometry(0.11, 0.12, 0.18, 8).translate(0, -0.1, 0)), iron));
    for (const y of [-0.05, -0.15]) { const w = mesh(sharedGeo('mWrap', () => new THREE.TorusGeometry(0.12, 0.018, 4, 10)), vineM, 0, y, 0); w.rotation.x = Math.PI / 2 + 0.2; el.add(w); }
    el.add(mesh(lumpy(0.15, 60 + k, [1, 0.95, 1], 0.1, 10, 8), limb, 0, -0.27, 0.02));
    for (const x of [-0.07, 0, 0.07]) el.add(mesh(sph(0.045, 6, 5), limb, x, -0.24, 0.14));
    return { sh, el };
  };
  const R = arm(-1), L = arm(1);
  // the club: a wrapped haft with a pommel stone; a chipped rock head with an iron band, spikes and moss
  const club = joint(R.el, 0, -0.27, 0.04);
  club.add(mesh(sharedGeo('mHaft', () => new THREE.CylinderGeometry(0.045, 0.06, 0.75, 6).translate(0, 0.3, 0)), bark), mesh(rock(0.07, 70, [1, 1, 1], 0), stoneD, 0, -0.1, 0));
  for (const y of [0.05, 0.12, 0.19]) { const w = mesh(sharedGeo('mGrip', () => new THREE.TorusGeometry(0.058, 0.016, 4, 8)), toon(0x5a4630), 0, y, 0); w.rotation.x = Math.PI / 2 + 0.25; club.add(w); }
  club.add(mesh(rock(0.21, 71, [1, 1.35, 1], 1, 0.3), stone, 0, 0.72, 0), mesh(sharedGeo('mBand', () => new THREE.TorusGeometry(0.17, 0.028, 4, 10)), iron, 0, 0.6, 0));
  club.add(mesh(lumpy(0.11, 72, [1.4, 0.5, 1.2], 0.25, 8, 6), mossL, 0.04, 0.95, -0.05));
  for (const [x, y, z] of [[0.19, 0.78, 0], [-0.19, 0.74, 0.05], [0, 0.84, 0.18], [0.05, 0.68, -0.19]]) club.add(outward(mesh(cone(0.04, 0.13, 4), iron, x, y, z), 0, 0.72, 0));
  club.rotation.x = Math.PI / 2 - 0.3;
  g.userData = {
    glow: [body, top, limb],
    anim(s) {
      const sw = Math.sin(s.t * 9) * s.move, breathe = Math.sin(s.t * 2.1) * 0.02 * (1 - s.move);
      legs[0].rotation.x = sw * 0.7; legs[1].rotation.x = -sw * 0.7;
      torso.position.y = 0.36 + Math.abs(sw) * 0.06;
      torso.rotation.z = sw * 0.06;
      torso.scale.set(1 + breathe, 1 - breathe * 0.5, 1 + breathe);
      let rS = -0.5, rE = -0.9, lS = -sw * 0.6, lz = 0.15, lean = s.move * 0.15;
      if (s.wind >= 0) { const k = Math.min(1, s.wind * 1.3); rS = lerp(-0.5, -2.9, k); rE = lerp(-0.9, -0.5, k); lz = 0.15 + k * 0.6; lean = -k * 0.3; }
      else if (s.strike > 0) { const k = Math.min(1, (1 - s.strike) * 5); rS = lerp(-2.9, 0.6, k); rE = lerp(-0.5, -0.2, k); lean = 0.4 * s.strike; }
      R.sh.rotation.x = rS; R.el.rotation.x = rE; L.sh.rotation.x = lS; L.sh.rotation.z = lz; L.el.rotation.x = -0.5;
      torso.rotation.x = lean;
      head.rotation.y = Math.sin(s.t * 1.3) * 0.15 * (1 - s.move);
      // the strands trail behind a step and swing back after a blow
      strands.forEach((a, i) => { a.rotation.x = Math.sin(s.t * 3 + i * 1.7) * 0.15 + s.move * 0.45 - lean * 0.8; a.rotation.z = Math.sin(s.t * 2.3 + i) * 0.1 + sw * 0.15; });
    },
  };
  shadows(g);
  return g;
}

/** Thornbulb: a thorny ribbed bud on a three-jointed thorned vine stem, rooted in a mound of soil, pebbles and grass. It
 * pulls back, swells, opens its sepals and snaps forward to spit a seed from its toothed, glowing mouth. About 1.7
 * tall. */
export function makeSpitter() {
  const g = new THREE.Group(), bulbM = own(0x5a2a6a), vine = own(0x3a5a2a), leafM = twoSided(0x3f5e2c), sepalM = twoSided(0x4a6a32);
  const thornM = toon(0xd8c890), soil = toon(0x3a3028, { flat: true }), pebble = stoneM(0x6a6470);
  const glowM = toon(0xffa040, { emissive: 0xff8020, glow: 2.4 });
  g.add(mesh(lumpy(0.55, 81, [1, 0.38, 1], 0.12, 14, 8), soil, 0, -0.1, 0));
  const rnd = seeded(82);
  for (let i = 0; i < 7; i++) { const a = rnd() * 6.28, d = 0.3 + rnd() * 0.25; g.add(mesh(rock(0.05 + rnd() * 0.05, 83 + i, [1, 0.7, 1], 0), pebble, Math.cos(a) * d, 0.03, Math.sin(a) * d)); }
  for (let i = 0; i < 5; i++) { const a = i * 1.3 + 0.4, d = 0.42; tuft(g, Math.cos(a) * d, 0.0, Math.sin(a) * d, i % 2 ? 0x56703a : 0x6a8a40, 5, 0.22, 90 + i, 0.8); }
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.3, root = mesh(sharedGeo('tRoot', () => new THREE.ConeGeometry(0.06, 0.6, 5).translate(0, -0.3, 0)), vine, Math.cos(a) * 0.2, 0.08, Math.sin(a) * 0.2);
    root.rotation.set(0, -a, -1.1, 'YXZ');
    g.add(root);
  }
  // the stem: three joints with thorns; a leaf pair on the lower two
  const j = [joint(g, 0, 0.1, 0)];
  for (let i = 0; i < 3; i++) {
    j[i].add(mesh(sharedGeo('tSeg', () => new THREE.CapsuleGeometry(0.075, 0.32, 3, 8).translate(0, 0.2, 0)), vine));
    for (let t = 0; t < 3; t++) { const a = t * 2.1 + i, th = mesh(cone(0.022, 0.09, 4), thornM, Math.sin(a) * 0.075, 0.1 + t * 0.09, Math.cos(a) * 0.075); outward(th, 0, th.position.y, 0); j[i].add(th); }
    if (i < 2) for (const k of [-1, 1]) {
      const lf = new THREE.Group(); lf.position.set(0, 0.28, 0); lf.rotation.set(0.15, i * 1.3 + (k < 0 ? Math.PI : 0), 0);
      const stalk = mesh(cone(0.02, 0.18, 4), vine, 0, 0, 0.08); stalk.rotation.x = Math.PI / 2;
      const l = mesh(blade(0.5, 0.26, { curl: -0.2, cup: 0.35 }), leafM, 0, 0.02, 0.14); l.rotation.x = Math.PI / 2 - 0.5;
      const rib = mesh(cone(0.008, 0.36, 3), toon(0x2e4a22), 0, 0.06, 0.3); rib.rotation.x = Math.PI / 2 - 0.5;
      lf.add(stalk, l, rib);
      bake(j[i], lf);
    }
    j.push(joint(j[i], 0, 0.42, 0));
  }
  // the head: a ribbed bud with thorns, a lip, a ring of teeth round a glowing throat with the seed in it, eyes
  const head = joint(j[3], 0, 0.3, 0);
  const bulb = mesh(ribbed(0.42, 8, 0.15), bulbM);
  const lip = mesh(sharedGeo('tLip', () => new THREE.TorusGeometry(0.17, 0.055, 8, 16)), toon(0x7a3a7e), 0, -0.02, 0.37);
  const inner = mesh(sph(0.16, 10, 8), toon(0x2a0820), 0, -0.02, 0.3);
  const throat = mesh(sph(0.1, 8, 6), glowM, 0, -0.02, 0.29);
  head.add(bulb, lip, inner, throat);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, t = mesh(cone(0.025, 0.08, 4), 0xf0e6c8, Math.cos(a) * 0.15, -0.02 + Math.sin(a) * 0.15, 0.38); t.lookAt(0, -0.02, 0.4); t.rotateX(Math.PI / 2); head.add(t); }
  const tr = seeded(85);
  for (let i = 0; i < 14; i++) {
    const a = Math.PI * 0.35 + tr() * Math.PI * 1.3, el = (tr() - 0.4) * 1.6, l = 0.16 + tr() * 0.14;
    head.add(outward(mesh(cone(0.04, l, 4), thornM, Math.sin(a) * Math.cos(el) * 0.43, Math.sin(el) * 0.42, Math.cos(a) * Math.cos(el) * 0.43)));
  }
  const sepals = [];
  for (let i = 0; i < 6; i++) {
    const a = Math.PI + (i - 2.5) * 0.55, sp = joint(head, Math.sin(a) * 0.2, -0.25, Math.cos(a) * 0.2);
    sp.rotation.y = a;
    const l = mesh(blade(0.42, 0.24, { curl: -0.12, cup: 0.5 }), sepalM, 0, 0, 0.02); l.rotation.x = -0.1;
    sp.add(l); sepals.push(sp);
  }
  // a crown of three curled tendrils on top
  for (let i = 0; i < 3; i++) { const c = mesh(sharedGeo('tCurl', () => new THREE.TorusGeometry(0.06, 0.014, 4, 10, Math.PI * 1.4)), vine, (i - 1) * 0.08, 0.44, -0.05 - Math.abs(i - 1) * 0.04); c.rotation.set(0, Math.PI / 2 + (i - 1) * 0.5, 0); head.add(c); }
  glowEyes(head, 0.18, 0.34, 0.9, 0xffd070);
  g.userData = {
    glow: [bulbM],
    anim(s) {
      let back = 0, swell = 0, open = 0.35;
      if (s.wind >= 0) { back = s.wind; swell = s.wind * 0.3; open = 0.35 + s.wind * 0.9; }
      else if (s.strike > 0) { back = -0.8 * s.strike; open = 1.25 * s.strike + 0.35 * (1 - s.strike); }
      j[1].rotation.x = Math.sin(s.t * 1.4) * 0.08 - back * 0.45; j[1].rotation.z = Math.sin(s.t * 1.1) * 0.08;
      j[2].rotation.x = Math.sin(s.t * 1.4 + 0.8) * 0.08 - back * 0.35; j[2].rotation.z = Math.sin(s.t * 1.1 + 0.8) * 0.06;
      j[3].rotation.x = -back * 0.2 + back * 0.3;
      head.scale.setScalar(1 + swell + Math.sin(s.t * 2.4) * 0.015);
      throat.scale.setScalar(1 + swell * 1.5 + Math.sin(s.t * 6) * 0.08);
      for (const sp of sepals) sp.rotation.x = -open;
    },
  };
  shadows(g, 0.15);
  return g;
}

/** Stonewarden: a stone knight in bevelled plate with rivets, a rounded great helm with a glowing visor and a red crest,
 * a red tabard with a tower, a cape, moss on one shoulder and ember cracks in the stone; a kite shield on its left arm
 * that stops bolts from the front, and a maul in its right. Go round it, or knock the shield aside with a burst (Flame
 * Ring) or a wave. About 2.4 tall. */
export function makeWarden() {
  const g = new THREE.Group(), body = own(0x6f6a78, { flat: true }), dark = stoneM(0x4f4a58), iron = ironM(), gold = ironM(0x8a7040);
  const cloth = twoSided(0x6a2430, 0.95), clothD = twoSided(0x4a1822, 0.95), leather = toon(0x4a3426);
  const ember = toon(0xffa040, { emissive: 0xff7a20, glow: 2.2 }), moss = toon(0x4d6b45), mossL = toon(0x6f8a4a), rivet = ironM(0x8a8494);
  const rivets = (parent, pts) => { for (const [x, y, z] of pts) parent.add(mesh(sph(0.024, 6, 4), rivet, x, y, z)); };
  // legs: thigh plate, knee cop with a fin, greave, a sabaton of lames with a pointed toe
  const legs = [-1, 1].map((k) => {
    const hip = joint(g, k * 0.24, 0.98, 0);
    hip.add(mesh(hangRbox(0.28, 0.46, 0.32, 0.05), dark), mesh(hangRbox(0.3, 0.2, 0.06, 0.02), body, 0, -0.08, 0.16));
    const knee = joint(hip, 0, -0.46, 0);
    knee.add(mesh(lathe('wCop', [[0.001, 0.12], [0.1, 0.1], [0.15, 0.03], [0.16, -0.05]], 10), iron, 0, 0, 0.1).rotateX(Math.PI / 2));
    knee.add(mesh(rbox(0.04, 0.14, 0.1, 0.015), iron, k * 0.12, 0, 0.12), mesh(hangRbox(0.26, 0.42, 0.3, 0.05), body));
    rivets(knee, [[0.09, -0.12, 0.155], [-0.09, -0.12, 0.155], [0.09, -0.34, 0.155], [-0.09, -0.34, 0.155]]);
    for (let i = 0; i < 3; i++) knee.add(mesh(rbox(0.3 - i * 0.02, 0.07, 0.3, 0.02), i ? iron : body, 0, -0.44 + i * 0.03, 0.06 + i * 0.07));
    const toe = mesh(cone(0.09, 0.18, 4), iron, 0, -0.45, 0.29); toe.rotation.set(Math.PI / 2, 0, Math.PI / 4); toe.scale.set(1, 1, 0.6);
    knee.add(toe);
    return { hip, knee };
  });
  const pelvis = joint(g, 0, 0.98, 0);
  pelvis.add(mesh(rbox(0.66, 0.22, 0.44, 0.06), iron, 0, 0.02, 0), mesh(rbox(0.16, 0.14, 0.06, 0.02), gold, 0, 0.03, 0.23));
  // a mail skirt under hanging plates (tassets) and the tabard, front and back, with a ragged hem
  pelvis.add(mesh(sharedGeo('wMail', () => new THREE.CylinderGeometry(0.34, 0.4, 0.34, 14, 1, true).translate(0, -0.2, 0)), twoSided(0x4a4652, 0.5)));
  for (const [x, z, ry] of [[-0.24, 0.2, 0], [0.24, 0.2, 0], [-0.36, -0.02, 1.4], [0.36, -0.02, -1.4]]) { const t = mesh(hangRbox(0.26, 0.3, 0.05, 0.02), body, x, -0.06, z); t.rotation.set(-0.15, ry, 0); pelvis.add(t); }
  const tabF = joint(pelvis, 0, 0.05, 0.25), tabB = joint(pelvis, 0, 0.05, -0.24);
  tabF.add(mesh(hangBox(0.3, 0.75, 0.02), cloth)); tabB.add(mesh(hangBox(0.38, 0.8, 0.02), cloth));
  for (const [tab, w, h] of [[tabF, 0.3, 0.75], [tabB, 0.38, 0.8]]) for (let i = 0; i < 3; i++) { const f = mesh(cone(w / 6, 0.1, 3), clothD, (i - 1) * w / 3, -h - 0.04, 0); f.rotation.x = Math.PI; f.scale.z = 0.15; tab.add(f); }
  // the tower on the tabard
  tabF.add(mesh(box(0.1, 0.16, 0.02), gold, 0, -0.32, 0.015), mesh(box(0.14, 0.03, 0.02), gold, 0, -0.23, 0.015));
  for (const x of [-0.05, 0, 0.05]) tabF.add(mesh(box(0.03, 0.04, 0.02), gold, x, -0.2, 0.015));
  // the torso: three lames over the belly, a rounded breastplate with a ridge, ember cracks, a gorget
  const torso = joint(pelvis, 0, 0.12, 0);
  for (let i = 0; i < 3; i++) torso.add(mesh(rbox(0.66 - i * 0.03, 0.12, 0.46, 0.04), i % 2 ? dark : body, 0, 0.06 + i * 0.1, 0.01));
  const chest = mesh(lathe('wChest', [[0.42, 0], [0.58, 0.18], [0.68, 0.42], [0.66, 0.56], [0.48, 0.68], [0.26, 0.72]], 12), body, 0, 0.3, 0);
  chest.scale.set(1, 1, 0.64);
  torso.add(chest, mesh(rbox(0.07, 0.6, 0.06, 0.02), body, 0, 0.62, 0.42), mesh(rbox(0.72, 0.07, 0.5, 0.025), gold, 0, 0.3, 0));
  for (const [x, y, rz, l] of [[-0.24, 0.62, 0.7, 0.16], [-0.3, 0.5, -0.4, 0.12], [-0.22, 0.42, 0.9, 0.1], [0.26, 0.7, -0.6, 0.12]]) { const c = mesh(box(l, 0.022, 0.02), ember, x, y, 0.415); c.rotation.z = rz; torso.add(c); }
  rivets(torso, [[-0.5, 0.36, 0.2], [0.5, 0.36, 0.2], [-0.3, 0.36, 0.3], [0.3, 0.36, 0.3]]);
  torso.add(mesh(lathe('wGorget', [[0.32, 0], [0.3, 0.1], [0.25, 0.2], [0.22, 0.22]], 12), iron, 0, 0.86, 0));
  // the cape hangs from the shoulders behind
  const cape = joint(torso, 0, 0.9, -0.12);
  cape.add(mesh(sharedGeo('wCape', () => new THREE.CylinderGeometry(0.5, 0.72, 1.45, 14, 2, true, Math.PI * 0.62, Math.PI * 0.76).translate(0, -0.72, 0)), cloth));
  for (let i = 0; i < 4; i++) { const f = mesh(cone(0.09, 0.14, 3), clothD, Math.sin(Math.PI * (0.65 + i * 0.235)) * 0.7, -1.48, Math.cos(Math.PI * (0.65 + i * 0.235)) * 0.7); f.rotation.x = Math.PI; f.scale.z = 0.2; cape.add(f); }
  // the great helm: a rounded bucket with a reinforcing cross, a glowing visor slit, breaths, a crest
  const head = joint(torso, 0, 1.03, 0.02);
  head.add(mesh(lathe('wHelm', [[0.001, 0.52], [0.16, 0.51], [0.25, 0.46], [0.29, 0.36], [0.29, 0.05], [0.31, -0.02], [0.29, -0.04]], 12), body));
  head.add(mesh(rbox(0.06, 0.5, 0.06, 0.02), gold, 0, 0.26, 0.285), mesh(rbox(0.6, 0.06, 0.6, 0.02), iron, 0, 0.34, 0));
  head.add(mesh(box(0.4, 0.055, 0.04), toon(0xffb050, { emissive: 0xff9030, glow: 3 }), 0, 0.24, 0.29));
  for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) head.add(mesh(sph(0.016, 5, 4), toon(0x1a1620), 0.1 + c * 0.05, 0.12 - r * 0.05, 0.285));
  for (let i = 0; i < 6; i++) { const h = mesh(rbox(0.06, 0.2 + Math.sin((i / 5) * Math.PI) * 0.1, 0.13, 0.02), cloth, 0, 0.56 + Math.sin((i / 5) * Math.PI) * 0.06, 0.2 - i * 0.09); h.rotation.x = -0.3 + i * 0.12; head.add(h); }
  // pauldrons: three layered curved lames a side with rivets; moss on the left one
  const arm = (k) => {
    const sh = joint(torso, k * 0.6, 0.78, 0);
    for (let i = 0; i < 3; i++) {
      const p = mesh(sharedGeo(`wLame${i}`, () => new THREE.SphereGeometry(0.34 - i * 0.04, 12, 4, 0, Math.PI * 2, 0, Math.PI * 0.42)), i % 2 ? iron : body, k * (0.04 + i * 0.02), 0.02 - i * 0.1, 0);
      p.scale.set(1, 0.7, 1.05); p.rotation.z = -k * (0.4 + i * 0.12); sh.add(p);
    }
    rivets(sh, [[k * 0.25, 0.06, 0.12], [k * 0.25, 0.06, -0.12], [k * 0.29, -0.06, 0]]);
    if (k > 0) { sh.add(mesh(lumpy(0.16, 101, [1.2, 0.45, 1], 0.2, 10, 6), moss, 0.05, 0.13, -0.02)); tuft(sh, 0.1, 0.15, 0.06, 0x6f8a4a, 4, 0.12, 102, 0.6); sh.add(mesh(lumpy(0.07, 103, [1, 0.5, 1], 0.2, 8, 6), mossL, -0.08, 0.14, 0.1)); }
    sh.add(mesh(hangRbox(0.22, 0.44, 0.24, 0.04), dark));
    const el = joint(sh, 0, -0.44, 0);
    el.add(mesh(sph(0.12, 8, 6), iron), mesh(rbox(0.04, 0.12, 0.1, 0.015), iron, 0, 0, -0.12), mesh(hangRbox(0.24, 0.42, 0.26, 0.04), body));
    el.add(mesh(lathe('wCuff', [[0.13, 0], [0.17, -0.08], [0.18, -0.1]], 10), iron, 0, -0.3, 0));
    el.add(mesh(rbox(0.25, 0.18, 0.26, 0.05), iron, 0, -0.42, 0));
    for (const x of [-0.07, 0, 0.07]) el.add(mesh(rbox(0.06, 0.1, 0.08, 0.02), dark, x, -0.52, 0.08));
    return { sh, el };
  };
  const R = arm(-1), L = arm(1);
  // the kite shield on the left forearm, facing out: a bevelled kite with a gold rim cross, a boss, rivets, a tower
  const shield = joint(L.el, -0.28, -0.36, 0.08);
  const kite = new THREE.Shape();
  kite.moveTo(-0.43, 0.6); kite.quadraticCurveTo(0, 0.7, 0.43, 0.6); kite.lineTo(0.43, -0.05); kite.quadraticCurveTo(0.35, -0.6, 0, -0.98); kite.quadraticCurveTo(-0.35, -0.6, -0.43, -0.05); kite.closePath();
  const kiteGeo = sharedGeo('wKiteX', () => new THREE.ExtrudeGeometry(kite, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1, curveSegments: 6 }).translate(0, 0, -0.05));
  shield.add(mesh(kiteGeo, ironM(0x55505e)));
  shield.add(mesh(rbox(0.1, 1.42, 0.04, 0.015), gold, 0, -0.12, 0.06), mesh(rbox(0.8, 0.1, 0.04, 0.015), gold, 0, 0.26, 0.06), mesh(sph(0.11, 10, 8), gold, 0, 0.26, 0.08));
  shield.add(mesh(box(0.14, 0.2, 0.02), dark, 0.2, -0.1, 0.05), mesh(box(0.14, 0.2, 0.02), dark, -0.2, -0.1, 0.05));
  rivets(shield, [[-0.36, 0.55, 0.05], [0.36, 0.55, 0.05], [-0.38, 0.0, 0.05], [0.38, 0.0, 0.05], [-0.22, -0.55, 0.05], [0.22, -0.55, 0.05]]);
  const crack = mesh(box(0.22, 0.018, 0.02), toon(0x2a2630), 0.18, 0.45, 0.06); crack.rotation.z = -0.7; shield.add(crack);
  // the maul in the right gauntlet: a leather-wrapped haft with a pommel; a chipped stone head with iron bands, an
  // ember crack and spikes
  const maul = joint(R.el, 0, -0.44, 0.04);
  maul.add(mesh(sharedGeo('wHaft', () => new THREE.CylinderGeometry(0.045, 0.05, 1.3, 6).translate(0, 0.35, 0)), toon(0x4a3a30)), mesh(sph(0.07, 8, 6), iron, 0, -0.32, 0));
  for (const y of [-0.15, -0.05, 0.05]) { const w = mesh(sharedGeo('wGrip', () => new THREE.TorusGeometry(0.052, 0.018, 4, 8)), leather, 0, y, 0); w.rotation.x = Math.PI / 2 + 0.25; maul.add(w); }
  maul.add(mesh(rock(0.24, 104, [1.1, 1, 1.5], 1, 0.16), stoneM(), 0, 1.0, 0));
  for (const z of [0.2, -0.2]) maul.add(mesh(rbox(0.42, 0.08, 0.08, 0.02), iron, 0, 1.0, z));
  maul.add(mesh(box(0.02, 0.2, 0.02), ember, 0.25, 1.02, 0.05));
  for (const z of [0.36, -0.36]) { const sp = mesh(cone(0.06, 0.14, 4), iron, 0, 1.0, z); sp.rotation.x = Math.sign(z) * Math.PI / 2; maul.add(sp); }
  maul.rotation.x = Math.PI / 2 - 0.2;
  g.userData = {
    shield, glow: [body],
    anim(s) {
      const sw = Math.sin(s.t * 5.5) * s.move;
      for (const [i, l] of legs.entries()) { const p = i ? -sw : sw; l.hip.rotation.x = p * 0.45; l.knee.rotation.x = Math.max(0, -p) * 0.6; }
      pelvis.position.y = 0.98 - Math.abs(sw) * 0.04;
      tabF.rotation.x = -Math.abs(sw) * 0.2 - 0.05; tabB.rotation.x = Math.abs(sw) * 0.15 + 0.05;
      cape.rotation.x = 0.06 + s.move * 0.25 + Math.sin(s.t * 1.7) * 0.03;
      // the shield held across the front; knocked out to the side when the guard breaks
      const off = Math.min(1, (s.guardOff || 0) * 2);
      L.sh.rotation.set(lerp(-0.9, -0.2, off), 0, lerp(0.15, 1.2, off)); L.el.rotation.x = lerp(-1.1, -0.3, off);
      shield.rotation.set(-(L.sh.rotation.x + L.el.rotation.x), -0.15, -L.sh.rotation.z * 0.7); // kept upright, facing out
      let rS = -0.2 + sw * 0.3, rE = -0.6, twist = 0, lean = 0;
      if (s.wind >= 0) { const k = Math.min(1, s.wind * 1.15); rS = lerp(-0.2, -3.0, k); rE = lerp(-0.6, -0.3, k); twist = -k * 0.35; lean = -k * 0.15; }
      else if (s.strike > 0) { const k = Math.min(1, (1 - s.strike) * 5); rS = lerp(-3.0, 0.3, k); rE = lerp(-0.3, -0.1, k); twist = 0.25 * s.strike; lean = 0.3 * s.strike; }
      R.sh.rotation.x = rS; R.el.rotation.x = rE;
      torso.rotation.y = twist; torso.rotation.x = lean;
      head.rotation.y = -twist * 0.6;
      cape.rotation.x -= lean * 0.8;
    },
  };
  shadows(g, 0.15);
  return g;
}

/** Cinderpup: a little fire dog, the Hearth's friend: a fluffy chest and cheeks, ears with flame tips, a tongue, four
 * trotting legs with darker paws, a collar with a bell and a tag, embers along the back, and a flickering flame tail. */
export function makePup() {
  const g = new THREE.Group(), fur = own(0xff8c42), paw = own(0xd9583a), cream = toon(0xffd2a0), inner = toon(0xc0403a);
  const flame = toon(0xffc93c, { emissive: 0xff8a20, glow: 3 }), flame2 = toon(0xffe070, { emissive: 0xffa030, glow: 3 });
  const body = joint(g, 0, 0.36, 0);
  const belly = mesh(sph(0.2, 12, 8), cream, 0, -0.08, 0.12); belly.scale.set(0.9, 0.7, 1.1);
  body.add(mesh(lumpy(0.3, 111, [0.85, 0.8, 1.25], 0.05, 16, 12), fur), belly);
  // chest fluff under the chin
  for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.35, f = mesh(sph(0.075, 8, 6), cream, Math.sin(a) * 0.13, 0.0 - Math.abs(i - 2) * 0.025, 0.3 + Math.cos(a) * 0.02); f.scale.set(0.8, 1.3, 0.7); f.rotation.set(0.5, 0, -a * 0.6); body.add(f); }
  // embers along the back
  for (let i = 0; i < 4; i++) body.add(mesh(sph(0.03, 6, 4), flame, (i % 2 ? 0.06 : -0.06), 0.22, 0.12 - i * 0.12));
  const head = joint(body, 0, 0.2, 0.32);
  head.add(mesh(sph(0.24, 16, 12), fur, 0, 0.06, 0));
  for (const k of [-1, 1]) for (let i = 0; i < 2; i++) { const t = mesh(sph(0.06, 8, 6), cream, k * (0.19 + i * 0.01), -0.03 - i * 0.06, 0.06); t.scale.set(1.5, 0.75, 0.8); t.rotation.z = k * (0.4 + i * 0.3); head.add(t); }
  const snout = mesh(sph(0.12, 10, 8), cream, 0, -0.01, 0.2); snout.scale.set(1, 0.75, 1.1);
  head.add(snout, mesh(sph(0.05, 8, 6), toon(COLORS.ink, { rough: 0.25 }), 0, 0.04, 0.32));
  const tongue = mesh(sph(0.045, 8, 6), toon(0xff6a7a), 0, -0.09, 0.27); tongue.scale.set(1, 0.4, 1.3);
  head.add(tongue, mesh(box(0.08, 0.015, 0.02), COLORS.ink, 0, -0.06, 0.3));
  const tips = [];
  for (const k of [-1, 1]) {
    const ear = joint(head, k * 0.14, 0.25, -0.03); ear.rotation.z = -k * 0.3;
    ear.add(mesh(cone(0.09, 0.22, 5), paw, 0, 0.02, 0), mesh(cone(0.055, 0.15, 5), inner, 0, 0.0, 0.03));
    const tip = joint(ear, 0, 0.08, 0.01); tip.add(mesh(cone(0.05, 0.12, 5), flame, 0, 0.04, 0)); tips.push(tip);
  }
  eyes(head, 0.11, 0.18, 0.62, false);
  for (const k of [-1, 1]) { const b = mesh(box(0.07, 0.02, 0.02), 0x8a3a1a, k * 0.09, 0.22, 0.2); b.rotation.z = -k * 0.2; head.add(b); }
  const collar = mesh(sharedGeo('pCollar', () => new THREE.TorusGeometry(0.19, 0.035, 5, 14)), own(0x6a2a2a), 0, 0.1, 0.24); collar.rotation.x = 1.2;
  body.add(collar, mesh(sph(0.05, 8, 6), toon(0xffc93c, { metal: 0.6, rough: 0.35 }), 0.05, -0.06, 0.42), mesh(cyl(0.035, 0.035, 0.012, 8), toon(0xc8d0d8, { metal: 0.7, rough: 0.3 }), -0.05, -0.05, 0.42).rotateX(Math.PI / 2));
  const legs = [[-0.15, 0.22], [0.15, 0.22], [-0.15, -0.22], [0.15, -0.22]].map(([x, z]) => {
    const hip = joint(body, x, -0.1, z);
    hip.add(mesh(hangCap(0.065, 0.1), fur), mesh(lumpy(0.08, 120, [1, 0.75, 1.15], 0.06, 8, 6), paw, 0, -0.23, 0.02));
    for (const t of [-1, 0, 1]) hip.add(mesh(box(0.008, 0.03, 0.02), 0x8a2a1a, t * 0.03, -0.23, 0.1));
    return hip;
  });
  // the tail: a flame of layered tongues that flicker
  const tail = joint(body, 0, 0.12, -0.35);
  const flames = [];
  for (let i = 0; i < 5; i++) {
    const f = joint(tail, (i % 2 ? 0.04 : -0.04) * (i > 0), i * 0.1, -i * 0.06);
    f.add(mesh(cone(0.13 - i * 0.02, 0.26 - i * 0.02, 6), i % 2 ? flame2 : flame));
    flames.push(f);
  }
  tail.rotation.x = -0.6;
  g.userData = {
    tail, glow: [fur],
    anim(s) {
      const sw = Math.sin(s.t * 14) * s.move;
      legs[0].rotation.x = sw * 0.8; legs[3].rotation.x = sw * 0.8; legs[1].rotation.x = -sw * 0.8; legs[2].rotation.x = -sw * 0.8;
      body.position.y = 0.36 + Math.abs(sw) * 0.06;
      head.rotation.x = s.strike > 0 ? -0.5 * s.strike : Math.sin(s.t * 2) * 0.05;
      tail.rotation.z = Math.sin(s.t * 10) * 0.5;
      tongue.position.y = -0.09 - Math.abs(Math.sin(s.t * 7)) * 0.015;
      flames.forEach((f, i) => { const k = 1 + Math.sin(s.t * 17 + i * 2.1) * 0.15; f.scale.set(k, 1 + Math.sin(s.t * 13 + i) * 0.25, k); f.rotation.z = Math.sin(s.t * 9 + i) * 0.2; });
      tips.forEach((t, i) => t.scale.setScalar(1 + Math.sin(s.t * 15 + i * 3) * 0.25));
    },
  };
  shadows(g, 0.1);
  return g;
}

/** Shellguard: a big calm turtle, the Tide's friend: a domed shell of raised plates with a rim of edge plates,
 * barnacles and seaweed, a pale belly plate, a beaked head with heavy-lidded eyes, a wrinkled neck, four shaped
 * paddling flippers with spots, and a short tail. */
export function makeShell() {
  const g = new THREE.Group(), skin = own(0x7fd6a0), plateM = toon(0x3fbf8f, { flat: true }), plateD = toon(0x2a8a66, { flat: true });
  const shellM = toon(0x2f9e7a), pale = toon(0x9ff0d0), spot = toon(0x4fa878), beak = toon(0xd8d0a0), weed = twoSided(0x3a6a3a), barn = toon(0xd8d4c8, { flat: true });
  const dome = mesh(lathe('sDome', [[0.001, 0.6], [0.3, 0.57], [0.52, 0.45], [0.66, 0.27], [0.72, 0.1], [0.74, 0]], 18), shellM, 0, 0.3, 0);
  dome.scale.set(1, 0.95, 1.15);
  g.add(dome, mesh(cyl(0.75, 0.7, 0.12, 18), pale, 0, 0.3, 0));
  // raised plates: three down the spine, four a side, each a hexagon on a darker seam
  const onDome = (x, z) => { const d = Math.min(0.72, Math.hypot(x, z / 1.15)), y = 0.3 + Math.sqrt(Math.max(0, 0.74 * 0.74 - d * d)) * 0.82; return [x, y, z]; };
  for (const [x, z, s] of [[0, 0, 1], [0, 0.42, 0.9], [0, -0.42, 0.9], [0.34, 0.2, 0.85], [-0.34, 0.2, 0.85], [0.34, -0.2, 0.85], [-0.34, -0.2, 0.85], [0.5, 0.52, 0.65], [-0.5, 0.52, 0.65], [0.5, -0.52, 0.65], [-0.5, -0.52, 0.65]]) {
    const [px, py, pz] = onDome(x, z), n = new THREE.Vector3(x * 1.4, 1, z * 1.1).normalize();
    for (const [r, h, m, lift] of [[0.2, 0.04, plateD, 0], [0.17, 0.07, plateM, 0.01]]) {
      const sc = mesh(sharedGeo(`scute${r}|${h}`, () => new THREE.CylinderGeometry(r, r * 1.08, h, 6)), m, px + n.x * lift, py + n.y * lift, pz + n.z * lift);
      sc.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); sc.scale.set(s, 1, s); g.add(sc);
    }
  }
  // the rim: small edge plates all round
  for (let i = 0; i < 20; i++) { const a = (i / 20) * Math.PI * 2, e = mesh(rbox(0.2, 0.06, 0.12, 0.02), i % 2 ? plateM : plateD, Math.sin(a) * 0.77, 0.33, Math.cos(a) * 0.86); e.rotation.y = a; e.rotation.x = 0.25; g.add(e); }
  // barnacles and seaweed
  for (const [x, z] of [[0.45, -0.1], [0.38, 0.05], [-0.3, -0.55], [-0.2, 0.62]]) { const [px, py, pz] = onDome(x, z); const b = mesh(cyl(0.035, 0.05, 0.06, 6), barn, px, py + 0.02, pz); g.add(b, mesh(sph(0.02, 6, 4), toon(0x2a3a3a), px, py + 0.05, pz)); }
  const weeds = [];
  for (const [a, l] of [[2.6, 0.32], [3.4, 0.4], [-2.2, 0.28]]) {
    const w = joint(g, Math.sin(a) * 0.76, 0.32, Math.cos(a) * 0.86); w.rotation.y = a;
    const bl = mesh(blade(l, 0.08, { curl: 0.2, cup: 0.4 }), weed); bl.rotation.x = Math.PI; w.add(bl); weeds.push(w);
  }
  // neck with wrinkles, the head: beak, nostrils, lidded eyes, cheek spots
  const neck = joint(g, 0, 0.36, 0.7);
  neck.add(mesh(sharedGeo('sNeck', () => new THREE.CapsuleGeometry(0.12, 0.2, 4, 10).rotateX(Math.PI / 2).translate(0, 0, 0.12)), skin));
  for (const z of [0.04, 0.12]) { const r = mesh(sharedGeo('sWrinkle', () => new THREE.TorusGeometry(0.125, 0.012, 4, 12)), skin, 0, 0, z); neck.add(r); }
  const head = joint(neck, 0, 0.06, 0.3);
  head.add(mesh(sph(0.22, 16, 12), skin, 0, 0, 0.05));
  const upper = mesh(sph(0.11, 10, 8), beak, 0, -0.03, 0.24); upper.scale.set(1.2, 0.55, 0.9);
  const lower = mesh(sph(0.09, 10, 8), beak, 0, -0.09, 0.2); lower.scale.set(1.1, 0.45, 0.9);
  head.add(upper, lower);
  for (const k of [-1, 1]) head.add(mesh(sph(0.012, 5, 4), COLORS.ink, k * 0.03, -0.0, 0.31));
  eyes(head, 0.1, 0.2, 0.7, false);
  for (const k of [-1, 1]) { const lid = mesh(sharedGeo('sLid', () => new THREE.SphereGeometry(0.085, 10, 5, 0, Math.PI * 2, 0, Math.PI / 2)), skin, k * 0.098, 0.115, 0.2); lid.rotation.x = 0.5; head.add(lid); }
  for (const [x, y, z] of [[-0.16, -0.03, 0.12], [0.16, -0.03, 0.12], [0.08, 0.17, -0.05], [-0.1, 0.16, -0.08]]) { const sp = mesh(sph(0.035, 6, 4), spot, x, y, z); outward(sp, 0, 0, 0.05); sp.scale.set(1, 0.3, 1); head.add(sp); }
  // flippers: shaped blades with spots and a claw
  const flips = [[-0.5, 0.45, 0.5], [0.5, 0.45, 0.5], [-0.5, -0.45, 0.36], [0.5, -0.45, 0.36]].map(([x, z, len]) => {
    const j = joint(g, x, 0.2, z), k = Math.sign(x);
    const f = mesh(blade(len, len * 0.72, { curl: 0.1, cup: 0.12, base: 0.3 }), skin, k * 0.05, -0.04, 0);
    aim(f, new THREE.Vector3(k, -0.12, z > 0 ? 0.45 : -0.4));
    j.add(f);
    j.add(mesh(cone(0.02, 0.06, 4), beak, k * (len * 0.55), -0.05, z > 0 ? 0.1 : -0.06).rotateZ(-k * Math.PI / 2));
    for (const d of [0.25, 0.45]) { const sp = mesh(sph(0.03, 6, 4), spot, k * len * d, -0.0, 0); sp.scale.set(1, 0.25, 1); j.add(sp); }
    return j;
  });
  const tailM = mesh(cone(0.07, 0.22, 6), skin, 0, 0.24, -0.86); tailM.rotation.x = -Math.PI / 2 - 0.3; g.add(tailM);
  g.userData = {
    glow: [skin],
    anim(s) {
      const sw = Math.sin(s.t * 6) * s.move;
      flips.forEach((j, i) => { j.rotation.y = (i % 2 ? -1 : 1) * (i < 2 ? sw : -sw) * 0.5; j.rotation.z = (i % 2 ? -1 : 1) * Math.sin(s.t * 6 + i) * 0.15 * s.move; });
      neck.position.z = 0.7 + (s.strike > 0 ? 0.25 * s.strike : 0);
      head.rotation.x = Math.sin(s.t * 1.5) * 0.08 - (s.strike > 0 ? 0.3 * s.strike : 0);
      head.rotation.y = Math.sin(s.t * 0.7) * 0.2 * (1 - s.move);
      lower.position.y = -0.09 - (s.strike > 0 ? 0.04 * s.strike : 0);
      weeds.forEach((w, i) => { w.rotation.x = Math.sin(s.t * 1.8 + i * 2) * 0.2 - s.move * 0.3; });
    },
  };
  shadows(g, 0.15);
  return g;
}

/** Inkwisp: a floating glossy drop of living ink from the Drowned Library with swirls in it, in a two-layer ruff of
 * written pages that drips ink, a pointed hood with a bent tip, stitches and a feather quill in it, small arms with
 * glowing claws, glowing letters that circle it, and a tail that curls like a pen stroke. It hops: it shrinks into a
 * blot and pops up somewhere else (s.fade 0..1), then winds up an ink bolt. About 1.7 tall, floating. */
export function makeInkwisp() {
  const g = new THREE.Group(), inkM = own(0x2c2654), ink2 = own(0x3c3470);
  inkM.roughness = 0.3; inkM.metalness = 0.1;
  const paper = toon(0xeee2c4, { rough: 1 }), paperD = toon(0xd8c8a0, { rough: 1 }), script = toon(0x3a3050), glowV = toon(0x9a8aff, { emissive: 0x7a6aff, glow: 2.5 });
  const swirlM = toon(0x6a5ac8, { emissive: 0x3a2a90, glow: 1.2 });
  const float = joint(g, 0, 0.75, 0);
  float.add(mesh(lathe('kDrop', [[0.001, -0.3], [0.2, -0.24], [0.34, -0.06], [0.39, 0.12], [0.34, 0.32], [0.2, 0.44], [0.001, 0.48]], 16), inkM, 0, 0.02, 0));
  for (const [rx, rz, y] of [[1.2, 0.4, 0.05], [1.9, -0.5, 0.15]]) { const sw = mesh(sharedGeo('kSwirl', () => new THREE.TorusGeometry(0.37, 0.014, 4, 24, Math.PI * 1.1)), swirlM, 0, y, 0); sw.rotation.set(rx, 0, rz); float.add(sw); }
  // the tail: three joints, each a smaller drop, the last one curled
  const tail = [joint(float, 0, -0.25, 0)];
  for (let i = 0; i < 3; i++) {
    tail[i].add(mesh(sharedGeo(`wTail${i}`, () => new THREE.ConeGeometry(0.26 - i * 0.07, 0.4, 10).rotateX(Math.PI).translate(0, -0.18, 0)), i ? ink2 : inkM));
    tail.push(joint(tail[i], 0, -0.32, 0));
  }
  const curl = mesh(sharedGeo('kCurl', () => new THREE.TorusGeometry(0.08, 0.03, 5, 12, Math.PI * 1.5)), ink2, 0.06, 0.02, 0); curl.rotation.y = Math.PI / 2;
  tail[3].add(curl);
  // the ruff: two layers of pages, the top one written on; ink drips from its edge
  const ruff = joint(float, 0, 0.38, 0);
  for (let i = 0; i < 9; i++) { const a = ((i + 0.5) / 9) * Math.PI * 2, pg = mesh(rbox(0.2, 0.015, 0.24, 0.005), paperD, Math.sin(a) * 0.27, -0.03, Math.cos(a) * 0.27); pg.rotation.set(0.6, a, 0, 'YXZ'); ruff.add(pg); }
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, pg = new THREE.Group(); pg.position.set(Math.sin(a) * 0.28, 0, Math.cos(a) * 0.28);
    pg.rotation.set(0.35, a, 0, 'YXZ');
    pg.add(mesh(rbox(0.2, 0.015, 0.26, 0.005), paper));
    for (let l = 0; l < 3; l++) pg.add(mesh(box(0.12 - (l === 2) * 0.05, 0.004, 0.012), script, -0.01, 0.01, -0.07 + l * 0.05));
    bake(ruff, pg);
  }
  const drips = [];
  for (const a of [0.6, 2.5, 4.3]) { const d = joint(float, Math.sin(a) * 0.36, 0.3, Math.cos(a) * 0.36); const drop = mesh(sph(0.04, 8, 6), inkM, 0, -0.04, 0); drop.scale.set(0.8, 1.4, 0.8); d.add(drop); drips.push(d); }
  // the hood: a brim, a cone with a bent tip, a stitched seam and a patch; the face in its shadow
  const head = joint(float, 0, 0.45, 0);
  const hood = mesh(lathe('kHood', [[0.34, -0.04], [0.32, 0.02], [0.26, 0.2], [0.18, 0.4], [0.1, 0.54], [0.06, 0.6]], 14), ink2, 0, 0, -0.04);
  hood.rotation.x = -0.25;
  const tipJ = joint(head, 0, 0.55, -0.18); tipJ.rotation.x = -0.7;
  tipJ.add(mesh(sharedGeo('kTip', () => new THREE.ConeGeometry(0.07, 0.3, 10).translate(0, 0.14, 0)), ink2));
  const face = mesh(sph(0.22, 12, 9), toon(0x15122a), 0, 0.12, 0.12); face.scale.set(1, 0.9, 0.6);
  head.add(hood, face);
  for (let i = 0; i < 5; i++) { const st = mesh(box(0.04, 0.008, 0.01), paperD, 0.17 - i * 0.012, 0.08 + i * 0.09, 0.06 - i * 0.04); st.rotation.set(-0.25, -0.5, 0.4); head.add(st); }
  head.add(mesh(rbox(0.12, 0.1, 0.02, 0.01), toon(0x4a3a6a), -0.2, 0.22, -0.02).rotateY(-0.9));
  // the quill: a shaft, a feather vane with a darker tip, an ink drop at the nib
  const quill = joint(head, 0.12, 0.35, -0.12);
  quill.rotation.set(-0.4, 0, -0.5);
  quill.add(mesh(cyl(0.012, 0.008, 0.62, 4), toon(0xd8c8a0), 0, 0.26, 0));
  const vane = mesh(blade(0.42, 0.13, { curl: 0.1, cup: 0.1, base: 0.3 }), twoSided(0xf4ecd8, 1), 0, 0.15, 0); vane.rotation.y = Math.PI / 2;
  const vaneTip = mesh(blade(0.14, 0.09, { curl: 0.05, cup: 0.1 }), twoSided(0x6a5a8a, 1), 0, 0.5, 0); vaneTip.rotation.y = Math.PI / 2;
  quill.add(vane, vaneTip);
  glowEyes(head, 0.15, 0.24, 0.85, 0xc8b8ff);
  // arms: small, with three glowing claws
  const arms = [-1, 1].map((k) => {
    const sh = joint(float, k * 0.34, 0.2, 0.05);
    sh.rotation.z = k * 0.5;
    sh.add(mesh(hangCap(0.06, 0.24), ink2), mesh(sph(0.065, 8, 6), ink2, 0, -0.38, 0));
    for (const a of [-0.5, 0, 0.5]) { const c = mesh(cone(0.022, 0.1, 4), glowV, Math.sin(a) * 0.04, -0.45, Math.cos(a) * 0.03); c.rotation.set(Math.PI + 0.3, a, 0); sh.add(c); }
    return sh;
  });
  // glowing letters that circle it
  const orbit = joint(float, 0, 0.1, 0);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2, L = new THREE.Group(); L.position.set(Math.sin(a) * 0.62, Math.sin(i * 2.3) * 0.2, Math.cos(a) * 0.62); L.rotation.y = a;
    const shapes = [[[0, 0, 0.02, 0.14, 0], [0.04, 0.05, 0.08, 0.02, 0]], [[0, 0, 0.1, 0.02, 0.7], [0, 0, 0.1, 0.02, -0.7]], [[-0.03, 0, 0.02, 0.12, 0], [0.03, 0, 0.02, 0.12, 0], [0, 0, 0.08, 0.02, 0]], [[0, 0.03, 0.08, 0.02, 0], [0, -0.03, 0.08, 0.02, 0], [0, 0, 0.02, 0.08, 0]]][i];
    for (const [x, y, w, h, r] of shapes) { const s = mesh(box(w, h, 0.01), glowV, x, y, 0); s.rotation.z = r; L.add(s); }
    L.scale.setScalar(1.7);
    bake(orbit, L);
  }
  g.userData = {
    glow: [inkM],
    anim(s) {
      float.position.y = 0.75 + Math.sin(s.t * 2.2) * 0.12;
      for (let i = 0; i < 3; i++) { tail[i].rotation.x = Math.sin(s.t * 3 - i * 0.9) * 0.25; tail[i].rotation.z = Math.sin(s.t * 2.2 - i * 0.7) * 0.22; }
      let aS = Math.sin(s.t * 2.2) * 0.15, back = 0;
      if (s.wind >= 0) { aS = -1.5 - s.wind * 0.9; back = s.wind * 0.3; }
      else if (s.strike > 0) { aS = -1.6 * s.strike; back = -0.3 * s.strike; }
      for (const a of arms) a.rotation.x = aS;
      head.rotation.x = -back; float.rotation.x = -back * 0.5;
      tipJ.rotation.z = Math.sin(s.t * 2.6) * 0.15;
      ruff.rotation.y = s.t * 0.4;
      orbit.rotation.y = -s.t * 0.9;
      orbit.scale.setScalar(1 + (s.wind >= 0 ? -s.wind * 0.35 : 0));
      drips.forEach((d, i) => { const k = (s.t * 0.6 + i * 0.37) % 1; d.position.y = 0.3 - k * 0.25; d.scale.setScalar(k < 0.85 ? 0.6 + k * 0.6 : (1 - k) * 6); });
      const f = s.fade || 0;
      float.scale.set(1 + f * 0.4, 1 - f * 0.85, 1 + f * 0.4); // squashes into a blot
    },
  };
  shadows(g, 0.15);
  return g;
}


/** A soul: a small glowing wisp with a soft halo. */
export function makeSoul() {
  const g = new THREE.Group();
  g.add(mesh(sph(0.14, 10, 8), toon(0xe8f6ff, { emissive: 0x9ac0ff, glow: 3 })));
  const halo = mesh(sph(0.32, 10, 8), new THREE.MeshBasicMaterial({ color: 0x9fc8ff, transparent: true, opacity: 0.22, depthWrite: false, blending: THREE.AdditiveBlending }));
  g.add(halo);
  return g;
}

/** The souls you left where you faded: a little cluster of wisps round a lantern light. */
export function makeSoulPile() {
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) { const s = makeSoul(); s.position.set(Math.cos(i * 1.26) * 0.45, 0.6 + (i % 2) * 0.3, Math.sin(i * 1.26) * 0.45); g.add(s); }
  return g;
}

export { darken };
