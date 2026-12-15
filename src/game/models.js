import * as THREE from 'three';
import { toon, sharedGeo, COLORS } from '../core/palette.js';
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

/** Mossling: a squat moss creature in a stone helm and iron pauldrons, with a stone club. About 1.3 tall. */
export function makeMossling() {
  const g = new THREE.Group(), body = own(0x3d5a32), top = own(0x4f7038);
  const b = mesh(sph(0.55), body, 0, 0.6, 0); b.scale.set(1, 0.95, 0.9); b.castShadow = true;
  const cap = mesh(sph(0.5), top, 0, 0.78, -0.08); cap.scale.set(1.05, 0.55, 0.9);
  g.add(b, cap);
  // the helm: a stone dome with a brow ridge, eyes glowing under it
  const helm = mesh(sharedGeo('mhelm', () => new THREE.SphereGeometry(0.42, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)), stoneM(), 0, 0.98, 0.04);
  helm.scale.set(1, 0.9, 1); helm.castShadow = true;
  g.add(helm, mesh(box(0.72, 0.09, 0.2), stoneM(0x5e5966), 0, 0.98, 0.34));
  glowEyes(g, 0.86, 0.45, 1.1);
  for (const [x, z, r] of [[-0.3, -0.1, 0.5], [0.28, -0.2, -0.4]]) { const l = mesh(cone(0.08, 0.3, 5), 0x6a9a3a, x, 1.15, z); l.rotation.z = r; g.add(l); }
  for (const k of [-1, 1]) { const pd = mesh(sharedGeo('mpaul', () => new THREE.SphereGeometry(0.24, 8, 5, 0, Math.PI * 2, 0, Math.PI / 2)), ironM(), k * 0.5, 0.82, 0); pd.rotation.z = -k * 0.5; g.add(pd); }
  const arms = new THREE.Group(); arms.position.y = 0.55;
  for (const k of [-1, 1]) arms.add(mesh(sph(0.17), body, k * 0.58, 0, 0.12));
  const club = mesh(cyl(0.07, 0.13, 0.8, 6), stoneM(0x6a6470), 0.62, 0.3, 0.25); club.rotation.x = 0.6; club.castShadow = true;
  arms.add(club);
  g.add(arms);
  for (const k of [-1, 1]) g.add(mesh(sph(0.15), 0x2f4428, k * 0.22, 0.08, 0.05));
  g.userData = { arms, glow: [body, top] };
  return g;
}

/** Thornbulb: a thorny plant on a vine stem that puffs up and spits seeds. About 1.6 tall. */
export function makeSpitter() {
  const g = new THREE.Group(), bulbM = own(0x5a2a6a);
  const stem = mesh(cyl(0.09, 0.14, 0.8, 6), 0x3a5a2a, 0, 0.4, 0); stem.rotation.z = 0.08; g.add(stem);
  for (let i = 0; i < 5; i++) { const l = mesh(sph(0.34, 8, 6), 0x34502a, Math.cos(i * 1.26) * 0.36, 0.06, Math.sin(i * 1.26) * 0.36); l.scale.set(1, 0.22, 0.5); l.rotation.y = -i * 1.26; g.add(l); }
  const head = new THREE.Group(); head.position.y = 1.1;
  const bulb = mesh(sph(0.44, 12, 9), bulbM, 0, 0, 0); bulb.castShadow = true;
  const mouth = mesh(sharedGeo('mouthRing', () => new THREE.TorusGeometry(0.15, 0.05, 6, 12)), toon(0x3a1030), 0, -0.02, 0.4);
  const throat = mesh(sph(0.11, 8, 6), toon(0xffa040, { emissive: 0xff8020, glow: 2.4 }), 0, -0.02, 0.34);
  head.add(bulb, mouth, throat);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2, el = (i % 3) * 0.5 - 0.3;
    const th = mesh(cone(0.05, 0.26, 4), 0xd8c890, Math.cos(a) * Math.cos(el) * 0.44, Math.sin(el) * 0.44, Math.sin(a) * Math.cos(el) * 0.44 - 0.05);
    th.lookAt(th.position.clone().multiplyScalar(3)); th.rotateX(Math.PI / 2);
    head.add(th);
  }
  glowEyes(head, 0.16, 0.36, 0.9, 0xffd070);
  g.add(head);
  g.userData = { head, glow: [bulbM] };
  return g;
}

/** Stonewarden: a stone knight with a big shield that stops bolts from the front. Go round it, or break the
 * guard with a burst (Flame Ring) or a wave. About 2.3 tall. */
export function makeWarden() {
  const g = new THREE.Group(), body = own(0x6f6a78, { flat: true }), dark = stoneM(0x4f4a58);
  const legs = [-1, 1].map((k) => { const l = mesh(box(0.32, 0.7, 0.36), dark, k * 0.24, 0.35, 0); l.castShadow = true; return l; });
  g.add(...legs);
  const torso = mesh(box(0.95, 0.95, 0.6), body, 0, 1.15, 0); torso.castShadow = true;
  const belt = mesh(box(1.0, 0.14, 0.64), ironM(), 0, 0.72, 0);
  const head = mesh(box(0.5, 0.48, 0.5), body, 0, 1.86, 0.02); head.castShadow = true;
  const crest = mesh(box(0.08, 0.3, 0.5), ironM(0x6a2430), 0, 2.15, 0);
  const visor = mesh(box(0.36, 0.07, 0.04), toon(0xffb050, { emissive: 0xff9030, glow: 3 }), 0, 1.88, 0.27);
  g.add(torso, belt, head, crest, visor);
  for (const k of [-1, 1]) { const pd = mesh(box(0.42, 0.24, 0.6), ironM(), k * 0.62, 1.55, 0); pd.rotation.z = -k * 0.3; g.add(pd); }
  // the shield (left) and the maul (right) swing on their own arms
  const shield = new THREE.Group(); shield.position.set(0.55, 1.1, 0.45);
  const sh = mesh(box(0.9, 1.3, 0.12), ironM(0x55505e), 0, 0, 0); sh.castShadow = true;
  shield.add(sh, mesh(box(0.14, 1.1, 0.04), ironM(0x8a7040), 0, 0, 0.08), mesh(box(0.7, 0.14, 0.04), ironM(0x8a7040), 0, 0.15, 0.08));
  const arm = new THREE.Group(); arm.position.set(-0.62, 1.35, 0.05);
  arm.add(mesh(box(0.26, 0.7, 0.26), body, 0, -0.3, 0));
  const maul = new THREE.Group(); maul.position.set(0, -0.6, 0.2);
  maul.add(mesh(cyl(0.05, 0.05, 1.1, 5), toon(0x4a3a30), 0, 0, 0.35), mesh(box(0.38, 0.38, 0.6), stoneM(), 0, 0, 0.9));
  maul.children[0].rotation.x = Math.PI / 2;
  arm.add(maul);
  g.add(shield, arm);
  g.userData = { shield, arm, glow: [body] };
  return g;
}

/** Cinderpup: a little fire dog, the Hearth's friend. */
export function makePup() {
  const g = new THREE.Group(), fur = own(0xff8c42);
  const b = mesh(sph(0.32), fur, 0, 0.38, 0); b.scale.set(0.9, 0.85, 1.25); b.castShadow = true;
  const head = mesh(sph(0.26), fur, 0, 0.62, 0.32);
  g.add(b, head);
  for (const k of [-1, 1]) { const e = mesh(cone(0.09, 0.22, 5), 0xd9583a, k * 0.14, 0.86, 0.28); e.rotation.z = -k * 0.3; g.add(e); }
  eyes(g, 0.68, 0.52, 0.7, false);
  g.add(mesh(sph(0.06, 8, 6), COLORS.ink, 0, 0.6, 0.57));
  const tail = mesh(ico(0.18, 0), toon(0xffc93c, { emissive: 0xff8a20, glow: 3 }), 0, 0.6, -0.42);
  g.add(tail);
  for (const [x, z] of [[-0.16, 0.2], [0.16, 0.2], [-0.16, -0.2], [0.16, -0.2]]) g.add(mesh(sph(0.09, 8, 6), 0xd9583a, x, 0.08, z));
  g.userData = { tail, glow: [fur] };
  return g;
}

/** Shellguard: a big calm turtle, the Tide's friend. */
export function makeShell() {
  const g = new THREE.Group(), skin = own(0x7fd6a0);
  const shell = mesh(sharedGeo('shellDome', () => new THREE.SphereGeometry(0.7, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)), 0x2f9e7a, 0, 0.3, 0);
  shell.scale.set(1, 0.85, 1.15); shell.castShadow = true;
  g.add(shell, mesh(cyl(0.72, 0.72, 0.12, 14), 0x9ff0d0, 0, 0.3, 0));
  for (const [x, z] of [[0, 0], [0.35, 0.3], [-0.35, 0.3], [0.35, -0.3], [-0.35, -0.3]]) { const s = mesh(sph(0.16, 8, 6), 0x3fbf8f, x, 0.85 - Math.hypot(x, z) * 0.35, z * 1.1); s.scale.y = 0.4; g.add(s); }
  const head = mesh(sph(0.26), skin, 0, 0.45, 0.82);
  g.add(head);
  eyes(g, 0.55, 1.0, 0.75, false);
  for (const [x, z] of [[-0.5, 0.45], [0.5, 0.45], [-0.5, -0.45], [0.5, -0.45]]) g.add(mesh(sph(0.17, 8, 6), skin, x, 0.13, z));
  g.userData = { glow: [skin] };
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
