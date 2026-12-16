import * as THREE from 'three';
import { toon, sharedGeo, COLORS, compact } from '../core/palette.js';
import { darken } from '../core/bean.js';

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

/**
 * The foes' and friends' poses. Each model has userData.anim(s), called every frame with
 * s = { t: time, move: 0..1 (walking), wind: 0..1 or -1 (the wind-up before an attack), strike: 1..0 (just struck),
 * guardOff: the shield knocked aside (the Stonewarden) }.
 */

/** Mossling: a squat moss creature on short legs, in a stone helm, a stone chest plate and iron pauldrons, with a
 * stone club in its right fist. About 1.35 tall. */
export function makeMossling() {
  const g = new THREE.Group(), body = own(0x3d5a32), top = own(0x4f7038), limb = own(0x34502b);
  const stone = stoneM(), stoneD = stoneM(0x5e5966), iron = ironM();
  // legs: a thick thigh and a stone-shod foot
  const legs = [-1, 1].map((k) => {
    const hip = joint(g, k * 0.22, 0.36, 0);
    hip.add(mesh(hangCap(0.11, 0.12), limb));
    const foot = mesh(box(0.22, 0.12, 0.3), stoneD, 0, -0.3, 0.05);
    hip.add(foot);
    return hip;
  });
  const torso = joint(g, 0, 0.36, 0);
  const b = mesh(sph(0.52), body, 0, 0.34, 0); b.scale.set(1, 0.92, 0.88);
  const cap = mesh(sph(0.48), top, 0, 0.5, -0.1); cap.scale.set(1.05, 0.55, 0.9);
  torso.add(b, cap);
  // a stone chest plate on vine straps, a vine belt
  const plate = mesh(box(0.5, 0.28, 0.1), stone, 0, 0.16, 0.44); plate.rotation.x = 0.15; // on the belly, under the face
  const ridge = mesh(box(0.07, 0.24, 0.04), stoneD, 0, 0.17, 0.5); ridge.rotation.x = 0.15;
  torso.add(ridge);
  const belt = mesh(sharedGeo('mBelt', () => new THREE.TorusGeometry(0.47, 0.04, 5, 18)), own(0x2a3a22), 0, 0.08, 0); belt.rotation.x = Math.PI / 2;
  torso.add(plate, belt);
  for (const k of [-1, 1]) { const st = mesh(box(0.05, 0.05, 0.9), own(0x2a3a22), k * 0.2, 0.55, 0.05); st.rotation.x = 0.5; torso.add(st); }
  // the helm: a stone dome with a brow ridge and cheek guards, eyes glowing under it, sprouts on top
  const head = joint(torso, 0, 0.62, 0.04);
  const helm = mesh(sharedGeo('mhelm', () => new THREE.SphereGeometry(0.42, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)), stone, 0, 0, 0);
  helm.scale.set(1, 0.9, 1);
  head.add(helm, mesh(box(0.72, 0.09, 0.2), stoneD, 0, 0, 0.3));
  for (const k of [-1, 1]) { const ch = mesh(box(0.1, 0.24, 0.22), stoneD, k * 0.34, -0.12, 0.2); ch.rotation.y = k * 0.3; head.add(ch); }
  glowEyes(head, -0.12, 0.41, 1.1);
  const mouthM = mesh(box(0.16, 0.035, 0.03), toon(0x1e2a18), 0, -0.27, 0.43); mouthM.rotation.z = 0.1;
  head.add(mouthM);
  for (const [x, z, r] of [[-0.3, -0.1, 0.5], [0.28, -0.2, -0.4], [0.05, -0.3, 0.1]]) { const l = mesh(cone(0.07, 0.3, 5), 0x6a9a3a, x, 0.3, z); l.rotation.z = r; head.add(l); }
  // arms: pauldron, moss arm, iron bracer, a big fist; the club in the right one
  const arm = (k) => {
    const sh = joint(torso, k * 0.52, 0.46, 0.02);
    const pd = mesh(sharedGeo('mpaul', () => new THREE.SphereGeometry(0.24, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2)), iron, 0, 0.06, 0); pd.rotation.z = -k * 0.5;
    sh.add(pd, mesh(hangCap(0.1, 0.12), limb));
    const el = joint(sh, 0, -0.3, 0);
    el.add(mesh(sharedGeo('mBracer', () => new THREE.CylinderGeometry(0.11, 0.12, 0.18, 8).translate(0, -0.1, 0)), iron));
    const fist = mesh(sph(0.15, 8, 6), limb, 0, -0.27, 0.02);
    el.add(fist);
    return { sh, el };
  };
  const R = arm(-1), L = arm(1);
  const club = joint(R.el, 0, -0.27, 0.04);
  club.add(mesh(sharedGeo('mHaft', () => new THREE.CylinderGeometry(0.05, 0.06, 0.75, 6).translate(0, 0.3, 0)), own(0x4a3a2a)));
  const ch = mesh(sharedGeo('mClubHead', () => new THREE.DodecahedronGeometry(0.2, 0)), stone, 0, 0.72, 0); ch.scale.set(1, 1.35, 1);
  club.add(ch, mesh(sharedGeo('mBand', () => new THREE.TorusGeometry(0.16, 0.025, 4, 10)), iron, 0, 0.62, 0));
  for (const [x, y, z] of [[0.17, 0.8, 0], [-0.17, 0.78, 0.05], [0, 0.86, 0.17]]) club.add(mesh(cone(0.04, 0.12, 4), iron, x, y, z));
  club.rotation.x = Math.PI / 2 - 0.3;
  g.userData = {
    glow: [body, top, limb],
    anim(s) {
      const sw = Math.sin(s.t * 9) * s.move;
      legs[0].rotation.x = sw * 0.7; legs[1].rotation.x = -sw * 0.7;
      torso.position.y = 0.36 + Math.abs(sw) * 0.06;
      torso.rotation.z = sw * 0.06;
      let rS = -0.5, rE = -0.9, lS = -sw * 0.6, lz = 0.15, lean = s.move * 0.15;
      if (s.wind >= 0) { const k = Math.min(1, s.wind * 1.3); rS = lerp(-0.5, -2.9, k); rE = lerp(-0.9, -0.5, k); lz = 0.15 + k * 0.6; lean = -k * 0.3; }
      else if (s.strike > 0) { const k = Math.min(1, (1 - s.strike) * 5); rS = lerp(-2.9, 0.6, k); rE = lerp(-0.5, -0.2, k); lean = 0.4 * s.strike; }
      R.sh.rotation.x = rS; R.el.rotation.x = rE; L.sh.rotation.x = lS; L.sh.rotation.z = lz; L.el.rotation.x = -0.5;
      torso.rotation.x = lean;
      head.rotation.y = Math.sin(s.t * 1.3) * 0.15 * (1 - s.move);
    },
  };
  shadows(g);
  return g;
}

/** Thornbulb: a thorny flower on a three-jointed vine stem, rooted in a mound. It pulls back, swells, opens its
 * sepals and snaps forward to spit a seed. About 1.7 tall. */
export function makeSpitter() {
  const g = new THREE.Group(), bulbM = own(0x5a2a6a), vine = own(0x3a5a2a), leafM = own(0x34502a);
  const mound = mesh(sph(0.5, 10, 6), own(0x3a3028), 0, -0.12, 0); mound.scale.set(1, 0.4, 1);
  g.add(mound);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.3, root = mesh(sharedGeo('tRoot', () => new THREE.ConeGeometry(0.06, 0.6, 5).translate(0, -0.3, 0)), vine, Math.cos(a) * 0.2, 0.08, Math.sin(a) * 0.2);
    root.rotation.set(0, -a, -1.1, 'YXZ'); // (still: no joint of its own, so it merges with the mound)
    g.add(root);
  }
  // the stem: three joints, a leaf pair on the lower two
  const j = [joint(g, 0, 0.1, 0)];
  for (let i = 0; i < 3; i++) {
    const seg = mesh(sharedGeo('tSeg', () => new THREE.CapsuleGeometry(0.075, 0.32, 3, 6).translate(0, 0.2, 0)), vine);
    j[i].add(seg);
    if (i < 2) for (const k of [-1, 1]) {
      // a leaf on a short stalk, fixed to the segment (it sways with it)
      const e = new THREE.Euler(0.3 * k, i * 1.3, k * 1.0), off = (y) => new THREE.Vector3(0, y, 0).applyEuler(e).add(new THREE.Vector3(0, 0.28, 0));
      const leaf = mesh(sph(0.22, 8, 6), leafM); leaf.position.copy(off(0.24)); leaf.rotation.copy(e); leaf.scale.set(0.45, 1, 0.12);
      const stalk = mesh(cone(0.02, 0.25, 4), vine); stalk.position.copy(off(0.1)); stalk.rotation.copy(e);
      j[i].add(leaf, stalk);
    }
    j.push(joint(j[i], 0, 0.42, 0));
  }
  // the head: a bulb with sepals round its back, thorns, a mouth with a glowing throat, eyes
  const head = joint(j[3], 0, 0.3, 0);
  const bulb = mesh(sph(0.42, 12, 9), bulbM, 0, 0, 0);
  const mouth = mesh(sharedGeo('mouthRing', () => new THREE.TorusGeometry(0.15, 0.05, 6, 12)), toon(0x3a1030), 0, -0.02, 0.38);
  const throat = mesh(sph(0.11, 8, 6), toon(0xffa040, { emissive: 0xff8020, glow: 2.4 }), 0, -0.02, 0.32);
  head.add(bulb, mouth, throat);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2, el = (i % 3) * 0.5 - 0.3;
    const th = mesh(cone(0.045, 0.24, 4), 0xd8c890, Math.cos(a) * Math.cos(el) * 0.42, Math.sin(el) * 0.42, Math.sin(a) * Math.cos(el) * 0.42 - 0.05);
    th.lookAt(th.position.clone().multiplyScalar(3)); th.rotateX(Math.PI / 2);
    head.add(th);
  }
  const sepals = [];
  for (let i = 0; i < 5; i++) {
    const a = Math.PI + (i - 2) * 0.62, sp = joint(head, Math.sin(a) * 0.2, -0.25, Math.cos(a) * 0.2);
    sp.rotation.y = a;
    const leaf = mesh(sph(0.2, 8, 6), own(0x4a6a32), 0, 0.22, 0.02); leaf.scale.set(0.6, 1.3, 0.15);
    sp.add(leaf); sepals.push(sp);
  }
  glowEyes(head, 0.16, 0.34, 0.9, 0xffd070);
  g.userData = {
    glow: [bulbM],
    anim(s) {
      let back = 0, swell = 0, open = 0.35;
      if (s.wind >= 0) { back = s.wind; swell = s.wind * 0.3; open = 0.35 + s.wind * 0.9; }
      else if (s.strike > 0) { back = -0.8 * s.strike; open = 1.25 * s.strike + 0.35 * (1 - s.strike); }
      j[1].rotation.x = Math.sin(s.t * 1.4) * 0.08 - back * 0.45; j[1].rotation.z = Math.sin(s.t * 1.1) * 0.08;
      j[2].rotation.x = Math.sin(s.t * 1.4 + 0.8) * 0.08 - back * 0.35; j[2].rotation.z = Math.sin(s.t * 1.1 + 0.8) * 0.06;
      j[3].rotation.x = -back * 0.2 + back * 0.3;
      head.scale.setScalar(1 + swell);
      for (const sp of sepals) sp.rotation.x = -open;
    },
  };
  shadows(g, 0.15);
  return g;
}

/** Stonewarden: a stone knight in a great helm and a red tabard, a kite shield on its left arm that stops bolts from
 * the front and a maul in its right. Go round it, or knock the shield aside with a burst (Flame Ring) or a wave. About
 * 2.4 tall. */
export function makeWarden() {
  const g = new THREE.Group(), body = own(0x6f6a78, { flat: true }), dark = stoneM(0x4f4a58), iron = ironM(), gold = ironM(0x8a7040);
  const cloth = new THREE.MeshStandardMaterial({ color: 0x6a2430, roughness: 0.95, side: THREE.DoubleSide });
  // legs: thigh, knee, greave, a broad sabaton
  const legs = [-1, 1].map((k) => {
    const hip = joint(g, k * 0.24, 0.98, 0);
    hip.add(mesh(hangBox(0.28, 0.46, 0.32), dark));
    const knee = joint(hip, 0, -0.46, 0);
    knee.add(mesh(sph(0.13, 8, 6), iron, 0, 0, 0.12), mesh(hangBox(0.26, 0.42, 0.3), body));
    knee.add(mesh(box(0.3, 0.13, 0.46), iron, 0, -0.46, 0.07));
    return { hip, knee };
  });
  const pelvis = joint(g, 0, 0.98, 0);
  pelvis.add(mesh(box(0.66, 0.22, 0.44), iron, 0, 0.02, 0));
  // tassets (hanging plates) and the tabard, front and back
  for (const [x, z, ry] of [[-0.24, 0.2, 0], [0.24, 0.2, 0], [-0.36, -0.02, 1.4], [0.36, -0.02, -1.4]]) { const t = mesh(hangBox(0.26, 0.3, 0.05), body, x, -0.06, z); t.rotation.set(-0.15, ry, 0); pelvis.add(t); }
  const tabF = joint(pelvis, 0, 0.05, 0.25), tabB = joint(pelvis, 0, 0.05, -0.24);
  tabF.add(mesh(hangBox(0.3, 0.75, 0.02), cloth)); tabB.add(mesh(hangBox(0.38, 0.8, 0.02), cloth));
  tabF.add(mesh(box(0.12, 0.12, 0.03), gold, 0, -0.3, 0.02));
  // the torso: abdomen, breastplate with a ridge, a gorget
  const torso = joint(pelvis, 0, 0.12, 0);
  torso.add(mesh(box(0.7, 0.3, 0.46), dark, 0, 0.15, 0));
  // the breastplate: broad at the shoulders, narrow at the waist, a ridge down the middle
  const chest = mesh(sharedGeo('wChest', () => new THREE.CylinderGeometry(0.68, 0.44, 0.66, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.62)), body, 0, 0.6, 0);
  torso.add(chest, mesh(box(0.08, 0.6, 0.06), body, 0, 0.6, 0.27), mesh(box(0.7, 0.07, 0.48), gold, 0, 0.3, 0), mesh(cyl(0.24, 0.3, 0.18, 8), iron, 0, 0.94, 0));
  // the great helm: cheek plates, a glowing visor slit, a crest
  const head = joint(torso, 0, 1.03, 0.02);
  head.add(mesh(box(0.5, 0.52, 0.52), body, 0, 0.22, 0), mesh(box(0.54, 0.1, 0.56), iron, 0, 0.34, 0));
  head.add(mesh(box(0.38, 0.06, 0.04), toon(0xffb050, { emissive: 0xff9030, glow: 3 }), 0, 0.22, 0.27));
  head.add(mesh(box(0.05, 0.2, 0.04), dark, 0, 0.08, 0.27));
  for (let i = 0; i < 4; i++) head.add(mesh(box(0.07, 0.16 + i * 0.04, 0.12), cloth, 0, 0.52 + i * 0.02, 0.18 - i * 0.13));
  // pauldrons: two layered plates a side
  const arm = (k) => {
    const sh = joint(torso, k * 0.6, 0.78, 0);
    for (let i = 0; i < 2; i++) { const p = mesh(box(0.42 - i * 0.06, 0.12, 0.6 - i * 0.08), i ? iron : body, k * 0.06, 0.08 - i * 0.13, 0); p.rotation.z = -k * (0.35 + i * 0.15); sh.add(p); }
    sh.add(mesh(hangBox(0.22, 0.44, 0.24), dark));
    const el = joint(sh, 0, -0.44, 0);
    el.add(mesh(sph(0.11, 8, 6), iron), mesh(hangBox(0.24, 0.42, 0.26), body));
    el.add(mesh(box(0.27, 0.2, 0.27), iron, 0, -0.42, 0)); // the gauntlet
    return { sh, el };
  };
  const R = arm(-1), L = arm(1);
  // the kite shield on the left forearm, facing out
  const shield = joint(L.el, -0.28, -0.36, 0.08);
  const sh = mesh(box(0.86, 1.15, 0.1), ironM(0x55505e), 0, 0.05, 0);
  const point = mesh(sharedGeo('wKite', () => new THREE.ConeGeometry(0.61, 0.5, 4).rotateY(Math.PI / 4)), ironM(0x55505e), 0, -0.72, 0); point.rotation.x = Math.PI; point.scale.z = 0.12;
  shield.add(sh, point, mesh(box(0.12, 1.3, 0.04), gold, 0, -0.08, 0.07), mesh(box(0.72, 0.12, 0.04), gold, 0, 0.2, 0.07), mesh(sph(0.1, 8, 6), gold, 0, 0.2, 0.1));
  // the maul in the right gauntlet
  const maul = joint(R.el, 0, -0.44, 0.04);
  maul.add(mesh(sharedGeo('wHaft', () => new THREE.CylinderGeometry(0.045, 0.05, 1.3, 6).translate(0, 0.35, 0)), toon(0x4a3a30)));
  maul.add(mesh(box(0.36, 0.36, 0.62), stoneM(), 0, 1.0, 0), mesh(box(0.4, 0.08, 0.4), iron, 0, 1.0, 0.18), mesh(box(0.4, 0.08, 0.4), iron, 0, 1.0, -0.18));
  maul.rotation.x = Math.PI / 2 - 0.2;
  g.userData = {
    shield, glow: [body],
    anim(s) {
      const sw = Math.sin(s.t * 5.5) * s.move;
      for (const [i, l] of legs.entries()) { const p = i ? -sw : sw; l.hip.rotation.x = p * 0.45; l.knee.rotation.x = Math.max(0, -p) * 0.6; }
      pelvis.position.y = 0.98 - Math.abs(sw) * 0.04;
      tabF.rotation.x = -Math.abs(sw) * 0.2 - 0.05; tabB.rotation.x = Math.abs(sw) * 0.15 + 0.05;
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
    },
  };
  shadows(g, 0.15);
  return g;
}

/** Cinderpup: a little fire dog, the Hearth's friend: four trotting legs, a collar with a bell, a flame tail. */
export function makePup() {
  const g = new THREE.Group(), fur = own(0xff8c42), paw = own(0xd9583a);
  const body = joint(g, 0, 0.36, 0);
  const b = mesh(sph(0.3), fur, 0, 0, 0); b.scale.set(0.85, 0.8, 1.25);
  body.add(b);
  const head = joint(body, 0, 0.2, 0.32);
  head.add(mesh(sph(0.24), fur, 0, 0.06, 0));
  const snout = mesh(sph(0.12, 8, 6), own(0xffb27a), 0, 0, 0.2); snout.scale.set(1, 0.75, 1.1);
  head.add(snout, mesh(sph(0.05, 8, 6), COLORS.ink, 0, 0.04, 0.32));
  for (const k of [-1, 1]) { const e = mesh(cone(0.09, 0.22, 5), paw, k * 0.14, 0.27, -0.03); e.rotation.z = -k * 0.3; head.add(e); }
  eyes(head, 0.11, 0.18, 0.62, false);
  const collar = mesh(sharedGeo('pCollar', () => new THREE.TorusGeometry(0.19, 0.035, 5, 14)), own(0x6a2a2a), 0, 0.1, 0.24); collar.rotation.x = 1.2;
  body.add(collar, mesh(sph(0.05, 8, 6), toon(0xffc93c, { metal: 0.6, rough: 0.35 }), 0, -0.06, 0.42));
  const legs = [[-0.15, 0.22], [0.15, 0.22], [-0.15, -0.22], [0.15, -0.22]].map(([x, z]) => {
    const hip = joint(body, x, -0.1, z);
    hip.add(mesh(hangCap(0.06, 0.1), fur), mesh(sph(0.075, 8, 6), paw, 0, -0.23, 0.02));
    return hip;
  });
  const tail = joint(body, 0, 0.12, -0.35);
  for (let i = 0; i < 3; i++) tail.add(mesh(ico(0.15 - i * 0.035, 0), toon(i ? 0xffe070 : 0xffc93c, { emissive: 0xff8a20, glow: 3 }), 0, i * 0.13, -i * 0.08));
  tail.rotation.x = -0.6;
  g.userData = {
    tail, glow: [fur],
    anim(s) {
      const sw = Math.sin(s.t * 14) * s.move;
      legs[0].rotation.x = sw * 0.8; legs[3].rotation.x = sw * 0.8; legs[1].rotation.x = -sw * 0.8; legs[2].rotation.x = -sw * 0.8;
      body.position.y = 0.36 + Math.abs(sw) * 0.06;
      head.rotation.x = s.strike > 0 ? -0.5 * s.strike : Math.sin(s.t * 2) * 0.05;
      tail.rotation.z = Math.sin(s.t * 10) * 0.5;
    },
  };
  shadows(g, 0.1);
  return g;
}

/** Shellguard: a big calm turtle, the Tide's friend: a plated shell, four paddling flippers, a neck that reaches. */
export function makeShell() {
  const g = new THREE.Group(), skin = own(0x7fd6a0), plateM = own(0x3fbf8f);
  const shell = mesh(sharedGeo('shellDome', () => new THREE.SphereGeometry(0.7, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)), 0x2f9e7a, 0, 0.3, 0);
  shell.scale.set(1, 0.85, 1.15);
  g.add(shell, mesh(cyl(0.72, 0.72, 0.12, 14), 0x9ff0d0, 0, 0.3, 0));
  for (const [x, z] of [[0, 0], [0.35, 0.3], [-0.35, 0.3], [0.35, -0.3], [-0.35, -0.3], [0, 0.5], [0, -0.5]]) {
    const sc = mesh(sharedGeo('scute', () => new THREE.CylinderGeometry(0.17, 0.19, 0.06, 6)), plateM, x, 0.86 - Math.hypot(x, z) * 0.38, z * 1.1);
    sc.lookAt(x * 2, 2, z * 2.2); sc.rotateX(Math.PI / 2);
    g.add(sc);
  }
  const neck = joint(g, 0, 0.36, 0.7);
  neck.add(mesh(sharedGeo('sNeck', () => new THREE.CapsuleGeometry(0.12, 0.2, 4, 8).rotateX(Math.PI / 2).translate(0, 0, 0.12)), skin));
  const head = joint(neck, 0, 0.06, 0.3);
  head.add(mesh(sph(0.22), skin, 0, 0, 0.05));
  eyes(head, 0.1, 0.2, 0.7, false);
  const flips = [[-0.5, 0.45], [0.5, 0.45], [-0.5, -0.45], [0.5, -0.45]].map(([x, z]) => {
    const j = joint(g, x, 0.18, z);
    const f = mesh(sph(0.2, 8, 6), skin, Math.sign(x) * 0.12, -0.04, 0); f.scale.set(1.3, 0.45, 0.8);
    j.add(f);
    return j;
  });
  g.userData = {
    glow: [skin],
    anim(s) {
      const sw = Math.sin(s.t * 6) * s.move;
      flips.forEach((j, i) => { j.rotation.y = (i % 2 ? -1 : 1) * (i < 2 ? sw : -sw) * 0.5; });
      neck.position.z = 0.7 + (s.strike > 0 ? 0.25 * s.strike : 0);
      head.rotation.x = Math.sin(s.t * 1.5) * 0.08 - (s.strike > 0 ? 0.3 * s.strike : 0);
      head.rotation.y = Math.sin(s.t * 0.7) * 0.2 * (1 - s.move);
    },
  };
  shadows(g, 0.15);
  return g;
}

/** Inkwisp: a floating drop of living ink from the Drowned Library, in a paper ruff and a pointed hood with a quill in
 * it, small arms with glowing fingertips and a tail that curls like a pen stroke. It hops: it shrinks into a blot and
 * pops up somewhere else (s.fade 0..1), then winds up an ink bolt. About 1.7 tall, floating. */
export function makeInkwisp() {
  const g = new THREE.Group(), inkM = own(0x2c2654), ink2 = own(0x3c3470);
  const float = joint(g, 0, 0.75, 0);
  const body = mesh(sph(0.38, 14, 10), inkM, 0, 0.1, 0); body.scale.set(1, 1.15, 0.95);
  float.add(body);
  // the tail: three joints, each a smaller drop
  const tail = [joint(float, 0, -0.25, 0)];
  for (let i = 0; i < 3; i++) {
    const seg = mesh(sharedGeo(`wTail${i}`, () => new THREE.ConeGeometry(0.26 - i * 0.07, 0.4, 8).rotateX(Math.PI).translate(0, -0.18, 0)), i ? ink2 : inkM);
    tail[i].add(seg);
    tail.push(joint(tail[i], 0, -0.32, 0));
  }
  // a paper ruff (a fan of pages), the hood and its quill
  const ruff = joint(float, 0, 0.38, 0);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2, pg = mesh(box(0.2, 0.02, 0.26), toon(0xeee2c4, { rough: 1 }), Math.sin(a) * 0.28, 0, Math.cos(a) * 0.28);
    pg.rotation.set(0.35, a, 0, 'YXZ'); ruff.add(pg);
  }
  const head = joint(float, 0, 0.45, 0);
  const hood = mesh(sharedGeo('wHood', () => new THREE.ConeGeometry(0.3, 0.7, 10).translate(0, 0.32, 0)), ink2, 0, 0, -0.04);
  hood.rotation.x = -0.25;
  const face = mesh(sph(0.22, 12, 9), toon(0x15122a), 0, 0.12, 0.12); face.scale.set(1, 0.9, 0.6);
  head.add(hood, face);
  const quill = joint(head, 0.12, 0.35, -0.12);
  quill.rotation.set(-0.4, 0, -0.5);
  quill.add(mesh(cyl(0.012, 0.012, 0.5, 4), toon(0xd8c8a0), 0, 0.25, 0));
  const vane = mesh(sph(0.1, 8, 6), toon(0xf4ecd8, { rough: 1 }), 0, 0.38, 0); vane.scale.set(0.5, 2.2, 0.15);
  quill.add(vane);
  glowEyes(head, 0.15, 0.24, 0.85, 0xc8b8ff);
  // arms: small, with glowing ink fingertips
  const arms = [-1, 1].map((k) => {
    const sh = joint(float, k * 0.34, 0.2, 0.05);
    sh.rotation.z = k * 0.5;
    sh.add(mesh(hangCap(0.06, 0.24), ink2));
    sh.add(mesh(sph(0.07, 8, 6), toon(0x9a8aff, { emissive: 0x7a6aff, glow: 2.5 }), 0, -0.4, 0));
    return sh;
  });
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
      ruff.rotation.y = s.t * 0.4;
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
