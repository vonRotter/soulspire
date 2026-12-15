import * as THREE from 'three';
import { toon, sharedGeo, COLORS } from '../core/palette.js';
import { darken } from '../core/bean.js';

// The vale's foes and friends: soft toon shapes, no gore. A foe that is about to attack glows (its own material,
// so one foe can glow alone): setGlow(group, 0..1).

const sph = (r, w = 14, h = 10) => sharedGeo(`sph${r}|${w}|${h}`, () => new THREE.SphereGeometry(r, w, h));
const cyl = (a, b, h, s = 8) => sharedGeo(`cyl${a}|${b}|${h}|${s}`, () => new THREE.CylinderGeometry(a, b, h, s));
const cone = (r, h, s = 8) => sharedGeo(`cone${r}|${h}|${s}`, () => new THREE.ConeGeometry(r, h, s));
const ico = (r, d = 0) => sharedGeo(`ico${r}|${d}`, () => new THREE.IcosahedronGeometry(r, d));

function own(color) { return new THREE.MeshToonMaterial({ color, gradientMap: toon(0xffffff).gradientMap }); }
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

/** Mossling: a grumpy round lump of moss with stubby arms. About 1.2 tall. */
export function makeMossling() {
  const g = new THREE.Group(), body = own(0x5f9e4a), top = own(0x477d3a);
  const b = mesh(sph(0.55), body, 0, 0.6, 0); b.scale.set(1, 0.95, 0.9); b.castShadow = true;
  const cap = mesh(sph(0.5), top, 0, 0.82, -0.04); cap.scale.set(1.05, 0.6, 0.95);
  g.add(b, cap);
  for (const [x, z, r] of [[-0.2, 0.1, 0.4], [0.18, -0.12, -0.3], [0.02, 0.2, 0.1]]) { const l = mesh(cone(0.1, 0.32, 5), 0x8ac926, x, 1.18, z); l.rotation.z = r; g.add(l); }
  eyes(g, 0.72, 0.42, 1.1);
  const arms = new THREE.Group(); arms.position.y = 0.55;
  for (const k of [-1, 1]) arms.add(mesh(sph(0.17), body, k * 0.58, 0, 0.12));
  g.add(arms);
  for (const k of [-1, 1]) g.add(mesh(sph(0.15), 0x3f6a32, k * 0.22, 0.08, 0.05));
  g.userData = { arms, glow: [body, top] };
  return g;
}

/** Thornbulb: a plant on a short stem that puffs up and spits seeds. About 1.5 tall. */
export function makeSpitter() {
  const g = new THREE.Group(), bulbM = own(0xc06ad8);
  g.add(mesh(cyl(0.09, 0.13, 0.7, 6), 0x4f8f3a, 0, 0.35, 0));
  for (let i = 0; i < 4; i++) { const l = mesh(sph(0.3, 8, 6), 0x5fae4a, Math.cos(i * 1.57) * 0.32, 0.06, Math.sin(i * 1.57) * 0.32); l.scale.set(1, 0.25, 0.55); l.rotation.y = -i * 1.57; g.add(l); }
  const head = new THREE.Group(); head.position.y = 1.0;
  const bulb = mesh(sph(0.42), bulbM, 0, 0, 0); bulb.castShadow = true;
  const mouth = mesh(sharedGeo('mouthRing', () => new THREE.TorusGeometry(0.15, 0.05, 6, 12)), 0x6a2f80, 0, -0.02, 0.38);
  head.add(bulb, mouth);
  for (const k of [-1, 1]) { const p = mesh(cone(0.06, 0.2, 4), 0xffe08a, k * 0.3, 0.3, 0); p.rotation.z = -k * 0.6; head.add(p); }
  eyes(head, 0.14, 0.36, 0.9, false);
  g.add(head);
  g.userData = { head, glow: [bulbM] };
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
  const tail = mesh(ico(0.16, 0), toon(0xffc93c, { emissive: 0x8a4a00 }), 0, 0.6, -0.42);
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
  g.add(mesh(sph(0.14, 10, 8), toon(0xe8f6ff, { emissive: 0x7aa8ff })));
  const halo = mesh(sph(0.3, 10, 8), new THREE.MeshBasicMaterial({ color: 0x9fc8ff, transparent: true, opacity: 0.3, depthWrite: false }));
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
