import * as THREE from 'three';
import { toon, sharedGeo } from '../core/palette.js';
import { seeded, displace, rock, lumpy, rbox, lathe, blade, twoSided } from '../core/shapes.js';
import { cone, cyl, joint, lerp, mesh, own, shadows, sph, stoneM, tuft } from './models.js';

// The three great beasts (their fights: beasts.js), built at their full size. Each one's userData.anim(s) poses it every
// frame, and userData.glow holds the materials that warn before a blow.
//   the Mossback (the ruins): a tortoise as big as a hill. Asleep it IS a hill: grass, stones, a tree, a broken column
//   the Wader (the library): a heron on stilts, taller than a house; its neck is laid along a curve to wherever its head is
//   the Old Digger (the terraces): a mole with shovels for hands and spectacles that do not help

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const UP = V(0, 1, 0);
/** A flower or two (they open round a beast that sleeps content). */
function flower(parent, x, y, z, color, s = 1) {
  const g = joint(parent, x, y, z); g.scale.setScalar(s);
  g.add(mesh(cyl(0.012, 0.016, 0.3, 4), toon(0x5a8a3c), 0, 0.15, 0));
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2, p = mesh(sph(0.055, 6, 5), toon(color), Math.sin(a) * 0.07, 0.31, Math.cos(a) * 0.07); p.scale.set(1, 0.5, 1); g.add(p); }
  g.add(mesh(sph(0.04, 6, 5), toon(0xffe08a, { emissive: 0xffc040, glow: 0.8 }), 0, 0.33, 0));
  return g;
}

// ---------- the Mossback ----------

export const SHELL = { x: 2.35, y: 1.8, z: 2.75, legX: 1.5, legZ: 1.6, stand: 1.3 };
/** Where the shell's surface is, round it (a: 0 is the front) and up it (k: 0 the rim, 1 the top); and which way is out. */
const onShell = (a, k, out = 0) => {
  const e = k * Math.PI / 2, p = V(Math.sin(a) * Math.cos(e) * SHELL.x, Math.sin(e) * SHELL.y, Math.cos(a) * Math.cos(e) * SHELL.z);
  const n = V(p.x / SHELL.x ** 2, p.y / SHELL.y ** 2, p.z / SHELL.z ** 2).normalize();
  return { p: p.addScaledVector(n, out), n };
};
const lay = (m, a, k, out = 0, turn = 0) => { const { p, n } = onShell(a, k, out); m.position.copy(p); m.quaternion.setFromUnitVectors(UP, n); if (turn) m.rotateY(turn); return m; };

/** Mossback: about 5.5 long and 3.4 tall on its feet. s: sleep (0..1: a hill), flip (0..1: on its back), y (how high it
 * stands: 0..1), lift (which leg is raised, how far), down ([0..1] a leg: buckled), bite (-1..1: drawn back .. out), jaw,
 * low (0..1: the head on the ground), move, t, done (flowers). Legs: 0 front left, 1 front right, 2 back left, 3 back right. */
export function makeMossback() {
  const g = new THREE.Group(), body = joint(g, 0, SHELL.stand, 0), rnd = seeded(41);
  const grass = toon(0x6f9042), grassD = toon(0x557531), grassL = toon(0x90ac56), skin = toon(0x8b8168, { flat: true, rough: 0.95 }), headM = own(0x958a70, { flat: true }), plate = toon(0x776c5a, { flat: true, rough: 0.95 });
  headM.roughness = 0.95;
  // the shell: a hill's back, bumpy, of grass; under it a rim of stone plates and a pale belly
  const dome = sharedGeo('mbDome', () => {
    const ph = [1.1, 4.2, 2.6];
    return displace(new THREE.SphereGeometry(1, 36, 14, 0, Math.PI * 2, 0, Math.PI * 0.51), (v) => {
      const b = Math.sin(v.x * 5 + ph[0]) + Math.sin(v.z * 4.3 + ph[1]) + Math.sin((v.x - v.z) * 6 + ph[2]);
      return v.multiplyScalar(1 + (b / 3) * 0.045 * (0.3 + v.y)).multiply(V(SHELL.x, SHELL.y, SHELL.z));
    });
  });
  body.add(mesh(dome, grass));
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, m = mesh(rock(0.5, 200 + (i % 5), [1.1, 0.42, 0.62], 0, 0.2), i % 3 ? plate : stoneM(0x857a68)); lay(m, a, 0.04, -0.02); m.rotateX(-0.1); body.add(m); }
  // (scutes that show between the grass, big stones, mounds of darker and lighter grass)
  for (let i = 0; i < 11; i++) { const m = mesh(rock(0.42, 210 + (i % 4), [1, 0.3, 1], 0, 0.22), i % 2 ? plate : stoneM(0x857a68)); lay(m, i * 0.61 + rnd() * 0.3, 0.2 + rnd() * 0.22, 0.02, rnd() * 3); body.add(m); }
  for (let i = 0; i < 9; i++) { const m = mesh(lumpy(0.55, 220 + i, [1, 0.4, 1], 0.14, 10, 7), i % 2 ? grassD : grassL); lay(m, i * 2.4 + 0.4, 0.3 + (i % 4) * 0.17, -0.06, i); body.add(m); }
  for (const [a, k, s] of [[0.9, 0.42, 0.42], [1.2, 0.3, 0.3], [3.6, 0.36, 0.5], [4.0, 0.5, 0.28], [5.4, 0.33, 0.36]]) body.add(lay(mesh(rock(s, 230 + Math.round(a * 3), [1, 0.9, 1], 1, 0.3), stoneM(0x6f6a76)), a, k, 0.05));
  for (let i = 0; i < 26; i++) { const { p } = onShell(rnd() * 6.3, 0.15 + rnd() * 0.75); tuft(body, p.x, p.y, p.z, i % 3 ? grassL : grassD, 4, 0.32, i, 0.9); }
  // on top: a small crooked tree, a broken column from a chapel long gone, and mushrooms that glow
  const tree = joint(body, -0.75, 1.55, -0.55); tree.rotation.z = 0.16;
  tree.add(mesh(cyl(0.07, 0.13, 0.95, 6), toon(0x5f4630, { flat: true }), 0, 0.42, 0)); const br = mesh(cyl(0.035, 0.06, 0.5, 5), toon(0x5f4630, { flat: true }), 0.18, 0.72, 0); br.rotation.z = -0.8; tree.add(br);
  tree.add(mesh(lumpy(0.52, 241, [1.15, 0.8, 1.1], 0.16, 14, 10), grassD, 0, 1.15, 0), mesh(lumpy(0.34, 242, [1.1, 0.8, 1], 0.16, 12, 8), grass, 0.42, 0.95, 0.1), mesh(lumpy(0.3, 243, [1, 0.8, 1], 0.16, 12, 8), grassL, -0.3, 1.4, 0.18));
  const col = joint(body, 0.8, 1.42, -0.2); col.rotation.set(-0.14, 0, -0.24);
  col.add(mesh(rbox(0.62, 0.16, 0.62, 0.03), stoneM(0x9a92a0), 0, 0.06, 0), mesh(sharedGeo('mbCol', () => new THREE.CylinderGeometry(0.21, 0.24, 0.8, 9)), stoneM(0x9a92a0), 0, 0.5, 0));
  const cap = mesh(rock(0.2, 246, [1.1, 0.6, 1.1], 0, 0.4), stoneM(0x9a92a0), 0.02, 0.92, 0); col.add(cap);
  for (const [a, k, s] of [[0.35, 0.55, 1], [0.5, 0.47, 0.7], [2.5, 0.4, 1.1], [2.7, 0.34, 0.8], [5.0, 0.62, 0.8]]) {
    const m = lay(new THREE.Group(), a, k); m.scale.setScalar(s); m.add(mesh(cyl(0.035, 0.05, 0.24, 6), toon(0xe8dcc0), 0, 0.12, 0), mesh(sharedGeo('mbCap', () => new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)), toon(0x60c8b0, { emissive: 0x2a9a88, glow: 1.3 }), 0, 0.2, 0)); body.add(m);
  }
  // the belly: pale plates, and in the middle an old rune that glows when it shows
  const rune = own(0xffd27a); rune.emissive.setHex(0xffb040); rune.emissiveIntensity = 0.4;
  body.add(mesh(sharedGeo('mbBelly', () => new THREE.SphereGeometry(1, 24, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2).scale(2.15, 0.34, 2.55)), toon(0xc2ab82, { flat: true })));
  for (let i = 0; i < 4; i++) { const m = mesh(rbox(3.5 - Math.abs(i - 1.5) * 0.7, 0.05, 0.05, 0.02), toon(0x9a845e), 0, -0.3 + Math.abs(i - 1.5) * 0.08, (i - 1.5) * 1.05); body.add(m); }
  const rn = joint(body, 0, -0.33, 0);
  rn.add(mesh(sharedGeo('mbRune', () => new THREE.TorusGeometry(0.5, 0.06, 6, 28).rotateX(Math.PI / 2)), rune), mesh(sharedGeo('mbRune2', () => new THREE.OctahedronGeometry(0.26, 0).scale(1, 0.35, 1)), rune));
  // the tail
  const tail = joint(body, 0, 0, -2.5); const tm = mesh(cone(0.24, 0.9, 7), skin, 0, -0.12, -0.35); tm.rotation.x = -1.9; tail.add(tm);
  // the head on its neck: a boulder with a beak, a mossy brow and beard, and kind old eyes
  const neck = joint(body, 0, -0.02, 2.2);
  neck.add(mesh(lumpy(0.44, 250, [1, 0.95, 1.5], 0.06, 12, 9), skin, 0, 0.02, 0.35), mesh(lumpy(0.4, 251, [1, 0.95, 1.4], 0.07, 12, 9), skin, 0, 0.1, 0.85));
  const head = joint(neck, 0, 0.2, 1.3);
  head.add(mesh(rock(0.6, 252, [0.95, 0.82, 1.2], 2, 0.1), headM, 0, 0.1, 0.25));
  const beak = mesh(rock(0.36, 253, [1.05, 0.62, 1], 1, 0.12), toon(0x5e5442, { flat: true }), 0, -0.02, 0.82); head.add(beak);
  const jaw = joint(head, 0, -0.18, 0.2); jaw.add(mesh(rock(0.45, 254, [0.95, 0.4, 1.3], 1, 0.12), headM, 0, -0.06, 0.3));
  for (let i = 0; i < 9; i++) { const b = mesh(cone(0.06, 0.5 + (i % 3) * 0.14, 4), i % 2 ? grass : grassL, (i - 4) * 0.075, -0.38, 0.42 - Math.abs(i - 4) * 0.05); b.rotation.x = Math.PI; jaw.add(b); }
  const lids = [];
  for (const k of [-1, 1]) {
    head.add(mesh(sph(0.13, 12, 9), toon(0xffe6a8, { emissive: 0xffc860, glow: 1.5 }), k * 0.44, 0.2, 0.52), mesh(sph(0.065, 8, 6), toon(0x2a2018), k * 0.5, 0.2, 0.61));
    const br2 = mesh(lumpy(0.2, 256 + k, [1.2, 0.5, 1.1], 0.15, 9, 6), grass, k * 0.42, 0.4, 0.5); br2.rotation.z = k * -0.3; head.add(br2);
    const lid = joint(head, k * 0.44, 0.2, 0.52); lid.add(mesh(sharedGeo('mbLid', () => new THREE.SphereGeometry(0.15, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)), skin)); lid.rotation.z = k * -0.2; lids.push(lid);
  }
  // the legs: pillars of stone with toes; each has its own glow (which one is being raised, which one was hit)
  const legM = [0, 1, 2, 3].map(() => { const m = own(0x8b8168, { flat: true }); m.roughness = 0.95; return m; });
  const legs = legM.map((M, i) => {
    const sx = i % 2 ? 1 : -1, sz = i < 2 ? 1 : -1, j = joint(body, sx * SHELL.legX, 0.12, sz * SHELL.legZ), k = joint(j, 0, -0.62, 0);
    j.add(mesh(rock(0.56, 260 + i, [1, 1.1, 1], 1, 0.12), M, 0, -0.18, 0));
    k.add(mesh(sharedGeo('mbShin', () => new THREE.CylinderGeometry(0.4, 0.52, 0.8, 9)), M, 0, -0.32, 0));
    for (const a of [-0.55, 0, 0.55]) k.add(mesh(rock(0.17, 265, [1, 0.8, 1.2], 0, 0.15), toon(0xd8c8a0, { flat: true }), Math.sin(a) * 0.46, -0.64, Math.cos(a) * 0.46));
    k.add(mesh(lumpy(0.3, 268 + i, [1.3, 0.4, 1.2], 0.15, 9, 6), grass, 0, 0.06, -0.12));
    return { j, k, sx, sz };
  });
  // the flowers of a beast at peace
  const bloom = new THREE.Group(); body.add(bloom);
  for (let i = 0; i < 16; i++) { const { p } = onShell(i * 2.4, 0.25 + (i % 5) * 0.14); flower(bloom, p.x, p.y, p.z, [0xffb0c8, 0xfff0c0, 0xb8a0f0, 0xff9a70][i % 4], 1.3); }
  bloom.visible = false;
  g.userData = {
    glow: [headM], legGlow: legM, rune,
    anim(s) {
      const z = s.sleep || 0, f = s.flip || 0, mv = s.move || 0, w = s.t * 3.4, d = s.down || [0, 0, 0, 0], y = s.y ?? 1;
      const dl = (d[0] + d[2] - d[1] - d[3]) * 0.09, dz = (d[0] + d[1] - d[2] - d[3]) * 0.075, sink = (d[0] + d[1] + d[2] + d[3]) * 0.16;
      const tall = lerp(0.06, SHELL.stand * y, 1 - z) - sink;
      body.position.y = lerp(tall + Math.abs(Math.sin(w)) * 0.05 * mv, SHELL.y * 0.93, f) + (z > 0.5 ? Math.sin(s.t * 1.1) * 0.03 : Math.sin(s.t * 1.6) * 0.02) + Math.sin(f * Math.PI) * 0.9;
      body.rotation.set(dz * (1 - f) + (s.reel || 0) * Math.sin(s.t * 13) * 0.03, 0, dl * (1 - f) + Math.sin(w) * 0.035 * mv + f * Math.PI * 0.965 + f * Math.sin(s.t * 3.1) * 0.07);
      const bite = s.bite || 0, low = s.low || 0;
      neck.scale.setScalar(Math.max(0.01, 1 - z)); neck.position.z = 2.2 - z * 1.5 - Math.max(0, -bite) * 0.55 + Math.max(0, bite) * 0.95 - (1 - y) * 0.6;
      neck.rotation.x = Math.sin(s.t * 1.3) * 0.04 * (1 - low) + low * 0.42 - Math.max(0, -bite) * 0.22 + f * Math.sin(s.t * 6) * 0.2; neck.rotation.y = (s.look || 0) * (1 - low) + f * Math.sin(s.t * 4) * 0.25;
      head.rotation.x = -neck.rotation.x * 0.6 + low * 0.1; jaw.rotation.x = 0.06 + (s.jaw || 0) * 0.75 + f * 0.3;
      for (const l of lids) l.rotation.x = -1.1 + (s.blink ?? 0) * 1.5 + 0.35 * low;
      tail.scale.setScalar(Math.max(0.01, 1 - z)); tail.rotation.y = Math.sin(s.t * 2) * 0.3;
      legs.forEach((L, i) => {
        const ph = w + (i === 0 || i === 3 ? 0 : Math.PI), up = s.lift && s.lift.i === i ? s.lift.k : 0;
        L.j.scale.setScalar(Math.max(0.01, 1 - z));
        L.j.position.y = 0.12 + up * 0.75 + Math.max(0, Math.cos(ph)) * 0.16 * mv + (1 - y) * 0.75 + d[i] * 0.2;
        L.j.position.x = L.sx * (SHELL.legX + d[i] * 0.22 + (1 - y) * 0.2);
        L.j.rotation.set(Math.sin(ph) * 0.2 * mv - up * 0.35 * L.sz + f * Math.sin(s.t * 7 + i * 1.7) * 0.5, 0, L.sx * (d[i] * 0.45 + up * 0.2));
        L.k.rotation.x = up * 0.5 * L.sz + f * (0.5 + 0.4 * Math.sin(s.t * 7 + i * 2.1)); L.k.rotation.z = -L.sx * d[i] * 0.5;
      });
      rune.emissiveIntensity = 0.3 + f * (1.5 + 0.7 * Math.sin(s.t * 5));
      bloom.visible = !!s.done;
    },
  };
  shadows(g, 0.3);
  return g;
}

// ---------- the Wader ----------

const N = 11, tmpA = V(), tmpB = V(), dir = V();
/** Lay a part that is 1 long (along +y, from its middle) between two points. */
const span = (m, a, b, over = 1) => { dir.subVectors(b, a); const l = dir.length() || 0.001; m.position.addVectors(a, b).multiplyScalar(0.5); m.scale.y = l * over; m.quaternion.setFromUnitVectors(UP, dir.divideScalar(l)); };
const bez = (p, k, out) => { const q = 1 - k; return out.set(0, 0, 0).addScaledVector(p[0], q * q * q).addScaledVector(p[1], 3 * q * q * k).addScaledVector(p[2], 3 * q * k * k).addScaledVector(p[3], k * k * k); };
export const HERON = { hip: 3.15, beak: 1.95 };

/** The Wader: about 6 tall. s: tip ({x, y, z}: where the beak's tip is, in its own frame), pitch (the head's: 0 level, 1.3
 * down), low (0..1: the neck comes over from above, as in a stab), wing (0..1 spread), flap, up (off the ground), tuck
 * (0..1: one leg drawn up), move, kneel (0..1), kick (0..1), t, blink, done. */
export function makeWader() {
  const g = new THREE.Group(), slate = own(0x7088a2), slateD = toon(0x46566e), pale = toon(0xd6dae0), dark = toon(0x272a38), horn = own(0xe0a24a), legM = toon(0x9a8a58, { flat: true }), slate2 = twoSided(0x5d7490), dark2 = twoSided(0x30384c), pale2 = twoSided(0xc4ccd6);
  horn.roughness = 0.5;
  const body = joint(g, 0, HERON.hip, 0);
  body.add(mesh(lumpy(0.82, 301, [0.92, 0.9, 1.65], 0.05, 20, 14), slate), mesh(lumpy(0.7, 302, [0.86, 0.8, 1.4], 0.05, 16, 11), pale, 0, -0.2, 0.32));
  for (let i = 0; i < 7; i++) { const b = mesh(blade(1.25, 0.34, { curl: 0.08, cup: 0.25 }), i % 2 ? slate2 : dark2, (i - 3) * 0.12, 0.05, -1.05); b.rotation.set(-1.75, 0, (i - 3) * 0.1); body.add(b); }
  // long plumes at the breast, reeds and a water lily that it carries about without knowing
  for (let i = 0; i < 8; i++) { const b = mesh(blade(0.95, 0.12, { curl: 0.25, cup: 0.2 }), pale2, (i - 3.5) * 0.1, -0.1, 1.1); b.rotation.set(Math.PI - 0.45, 0, (i - 3.5) * 0.08); body.add(b); }
  for (let i = 0; i < 6; i++) { const b = mesh(blade(0.8, 0.09, { curl: 0.5 }), twoSided(0x5e8a4a), 0.3 - i * 0.12, 0.62, -0.1 - (i % 3) * 0.2); b.rotation.set(-0.7 - i * 0.2, i, 0.5 - i * 0.2); body.add(b); }
  const lily = flower(body, -0.22, 0.6, 0.35, 0xffd0e4, 1.5); lily.rotation.z = 0.2;
  // wings: a shoulder and an elbow, with feathers that lie along the body until they spread
  const wings = [-1, 1].map((k) => {
    const sh = joint(body, k * 0.62, 0.38, 0.55), el = joint(sh, k * 1.35, 0, 0);
    const arm = mesh(sharedGeo('hrArm', () => new THREE.CapsuleGeometry(0.17, 1.2, 4, 8).rotateZ(Math.PI / 2)), slate, k * 0.68, 0, 0); sh.add(arm);
    el.add(mesh(sharedGeo('hrArm2', () => new THREE.CapsuleGeometry(0.12, 1.3, 4, 8).rotateZ(Math.PI / 2)), slate, k * 0.7, 0, 0));
    const fan = (p, n, len, x0, dx, a0, da) => { for (let i = 0; i < n; i++) { const b = mesh(blade(len - Math.abs(i - n * 0.6) * 0.06, 0.36, { curl: 0.06, cup: 0.18, seg: 4 }), i % 3 === 2 ? pale2 : i % 2 ? slate2 : dark2, k * (x0 + i * dx), -0.02 - i * 0.004, -0.05); b.rotation.set(-Math.PI / 2, 0, 0); const h = joint(p, 0, 0, 0); h.add(b); b.rotation.z = -k * (a0 + i * da) * 1; p.add(b); p.remove(h); } };
    fan(sh, 7, 1.35, 0.05, 0.2, 0, 0.02); fan(el, 9, 1.7, 0.05, 0.17, 0.05, 0.12);
    return { sh, el, k };
  });
  // the neck: beads on a curve; the head: a long beak, a black crest, an eye that glows
  const neck = Array.from({ length: N }, (_, i) => { const r = lerp(0.36, 0.17, i / (N - 1)), m = mesh(sharedGeo(`hrNeck${i}`, () => new THREE.CapsuleGeometry(r, 0.5, 4, 10).scale(1, 1 / (0.5 + 2 * r), 1)), i > 1 && i % 4 === 3 ? toon(0xb4bcc8) : pale); m.userData.keep = true; m.castShadow = true; g.add(m); return m; });
  const head = joint(g, 0, 5, 1);
  head.add(mesh(lumpy(0.3, 311, [0.85, 0.85, 1.25], 0.04, 14, 10), pale), mesh(lumpy(0.27, 312, [0.8, 0.5, 1.25], 0.05, 12, 8), dark, 0, 0.17, -0.06));
  const top = mesh(sharedGeo('hrBeak', () => new THREE.ConeGeometry(0.15, 1.65, 7).rotateX(Math.PI / 2).scale(0.8, 0.75, 1)), horn, 0, 0.02, 1.12); head.add(top);
  const jaw = joint(head, 0, -0.07, 0.28); jaw.add(mesh(sharedGeo('hrJaw', () => new THREE.ConeGeometry(0.11, 1.5, 7).rotateX(Math.PI / 2).scale(0.8, 0.6, 1)), horn, 0, -0.02, 0.76));
  for (let i = 0; i < 4; i++) { const b = mesh(blade(0.95 - i * 0.12, 0.09, { curl: 0.3 }), dark2, (i - 1.5) * 0.05, 0.2, -0.22); b.rotation.set(-1.9 + i * 0.12, 0, (i - 1.5) * 0.12); head.add(b); }
  const lids = [];
  for (const k of [-1, 1]) { head.add(mesh(sph(0.085, 10, 8), toon(0xffe08a, { emissive: 0xffb830, glow: 2 }), k * 0.215, 0.07, 0.18), mesh(sph(0.04, 7, 6), toon(0x1c1820), k * 0.28, 0.07, 0.21)); const l = joint(head, k * 0.215, 0.07, 0.18); l.add(mesh(sharedGeo('hrLid', () => new THREE.SphereGeometry(0.1, 9, 6, 0, Math.PI * 2, 0, Math.PI / 2)), slateD)); lids.push(l); }
  // the legs: a feathered thigh, a knee that bends backwards, a long shin, and spread toes
  const legs = [-1, 1].map((k) => {
    const thigh = mesh(sharedGeo('hrThigh', () => new THREE.CylinderGeometry(0.24, 0.09, 1, 9)), slateD), shin = mesh(sharedGeo('hrShin', () => new THREE.CylinderGeometry(0.075, 0.065, 1, 7)), legM), knee = mesh(sph(0.12, 8, 6), legM), foot = joint(g, 0, 0, 0);
    for (const m of [thigh, shin, knee]) { m.userData.keep = true; m.castShadow = true; g.add(m); }
    for (const [a, l] of [[-0.6, 0.7], [0, 0.85], [0.6, 0.7], [Math.PI, 0.45]]) { const c = mesh(sharedGeo(`hrToe${l}`, () => new THREE.ConeGeometry(0.06, l, 5).rotateX(Math.PI / 2).translate(0, 0, l / 2)), legM, 0, 0.05, 0); c.rotation.y = a; foot.add(c); }
    return { k, thigh, shin, knee, foot };
  });
  const bloom = new THREE.Group(); g.add(bloom); for (let i = 0; i < 12; i++) { const a = i * 0.52, r = 0.9 + (i % 3) * 0.45; flower(bloom, Math.sin(a) * r, 0, Math.cos(a) * r, [0xffd0e4, 0xfff0c0, 0xa8c8ff][i % 3], 1.4); } bloom.visible = false;
  const P = [V(), V(), V(), V()], hip = V(), kn = V(), ft = V();
  g.userData = {
    glow: [horn, slate], head,
    anim(s) {
      const w = s.t * 4.2, mv = s.move || 0, low = s.low || 0, kn0 = s.kneel || 0, fl = s.wing || 0, up = s.up || 0, tip = s.tip || { x: 0, y: 5.1, z: 2.9 }, pitch = s.pitch ?? 0.12;
      body.position.set(0, HERON.hip - kn0 * 1.7 + up + Math.sin(s.t * 1.5) * 0.04 + Math.abs(Math.sin(w)) * 0.08 * mv, 0);
      body.rotation.set(low * 0.38 - fl * (up > 0.5 ? 0 : 0.25) - (s.kick || 0) * 0.35 + (up > 0.5 ? -0.1 : 0), 0, Math.sin(w) * 0.04 * mv);
      // the head goes where the beak's tip must be; the neck follows on a curve
      const yaw = Math.atan2(tip.x, Math.max(0.1, tip.z)), cp = Math.cos(pitch), sp = Math.sin(pitch);
      head.position.set(tip.x - Math.sin(yaw) * cp * HERON.beak, tip.y + sp * HERON.beak, tip.z - Math.cos(yaw) * cp * HERON.beak);
      head.rotation.set(pitch, yaw, 0, 'YXZ');
      jaw.rotation.x = 0.03 + (s.jaw || 0) * 0.35;
      P[0].set(0, 0.32, 1.05).applyEuler(body.rotation).add(body.position); P[3].copy(head.position).add(tmpA.set(-Math.sin(yaw) * cp * 0.2, sp * 0.2 - 0.02, -Math.cos(yaw) * cp * 0.2));
      const len = P[0].distanceTo(P[3]);
      P[1].copy(P[0]).add(tmpA.set(0, lerp(0.35, 1.1, low), lerp(1.25, 0.9, low) * Math.min(1, len * 0.5)));
      P[2].copy(P[3]).add(tmpA.set(-Math.sin(yaw) * lerp(0.95, 0.5, low), lerp(-0.75, 1.3, low), -Math.cos(yaw) * lerp(0.95, 0.5, low)));
      bez(P, 0, tmpA);
      neck.forEach((m, i) => { bez(P, (i + 1) / N, tmpB); span(m, tmpA, tmpB, 2.1); tmpA.copy(tmpB); });
      for (const { sh, el, k } of wings) {
        const beat = Math.sin(s.flap || 0) * fl;
        sh.rotation.set(0, lerp(k * 1.45, k * 0.12, fl), lerp(-k * 0.25, k * (0.12 + beat * 0.65), fl), 'YXZ');
        el.rotation.set(0, lerp(k * 0.12, k * 0.1, fl), k * (beat * 0.55 - 0.05 * fl), 'YXZ');
        el.scale.setScalar(lerp(0.62, 1, fl)); el.position.x = k * lerp(1.0, 1.35, fl);
      }
      legs.forEach((L) => {
        const ph = w + (L.k > 0 ? 0 : Math.PI), tuck = L.k > 0 ? s.tuck || 0 : 0, kick = L.k > 0 ? s.kick || 0 : 0;
        hip.set(L.k * 0.36, body.position.y - 0.45, 0.05);
        ft.set(L.k * 0.42, up + Math.max(0, Math.cos(ph)) * 0.75 * mv, Math.sin(ph) * 0.95 * mv);
        if (up > 0.3) ft.set(L.k * 0.3, body.position.y - 0.9, -2.5);
        if (kick) ft.lerp(tmpB.set(L.k * 0.2, 1.7, 2.4), kick);
        if (tuck) ft.lerp(tmpB.set(L.k * 0.3, 2.0, 0.55), tuck);
        const reach = 1.62, dst = Math.min(hip.distanceTo(ft), reach * 2 - 0.02), h = Math.sqrt(Math.max(0, reach * reach - (dst / 2) ** 2));
        kn.addVectors(hip, ft).multiplyScalar(0.5); dir.subVectors(ft, hip).normalize(); tmpB.set(0, dir.z, -dir.y).normalize(); if (tmpB.z > 0 && !kick) tmpB.multiplyScalar(-1); kn.addScaledVector(tmpB, h);
        span(L.thigh, kn, hip); span(L.shin, ft, kn); L.knee.position.copy(kn); L.foot.position.copy(ft); L.foot.rotation.x = up > 0.3 ? 1.5 : tuck * 1.2 + (ft.y > 0.1 ? 0.4 : 0);
      });
      for (const l of lids) l.rotation.x = -1.2 + (s.blink || 0) * 1.5;
      bloom.visible = !!s.done;
    },
  };
  shadows(g, 0.3);
  return g;
}

// ---------- the Old Digger ----------

/** The Old Digger: about 3 tall out of its hole. s: up (0 under the ground .. 1 out), ridge (0..1: the heave of earth over
 * it as it digs; 1.6 its bed when asleep), snout (0..1: only the nose sticks out), arm ([-1..1, -1..1]: a paw down .. raised),
 * swipe (-1..1: turned), sit (0..1 dazed), listen (0..1: a paw behind the ear), slam (0..1: both paws raised), t, done. */
export function makeDigger() {
  const g = new THREE.Group(), fur = own(0x66566f), furD = toon(0x4a3d54), furL = toon(0x8c7892), pink = own(0xe89098), pinkD = toon(0xc86a78), ivory = toon(0xf0e4c8), grey = toon(0xd8d4dc), earth = toon(0x5c4632, { flat: true, rough: 1 }), earthD = toon(0x43321f, { flat: true, rough: 1 }), brass = toon(0xd8a850, { metal: 0.7, rough: 0.35 });
  const rnd = seeded(77);
  // the heaved earth: a mound of clods with grass on it, that travels with him
  const mound = joint(g, 0, 0, 0);
  mound.add(mesh(lumpy(1, 401, [1.25, 0.5, 1.35], 0.16, 18, 10), earth, 0, -0.06, 0));
  for (let i = 0; i < 16; i++) { const a = rnd() * 6.3, r = 0.35 + rnd() * 0.85; mound.add(mesh(rock(0.2 + rnd() * 0.12, 402 + (i % 4), [1, 0.8, 1], 0, 0.3), i % 2 ? earth : earthD, Math.sin(a) * r, 0.42 - r * 0.3, Math.cos(a) * r)); }
  for (let i = 0; i < 7; i++) { const a = i * 0.9; tuft(mound, Math.sin(a) * 0.9, 0.18, Math.cos(a) * 0.95, toon(0x7d9a48), 4, 0.26, i, 1.1); }
  // the hole he comes up in: a ring of thrown earth
  const hole = joint(g, 0, 0, 0);
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2, r = 1.35 + (i % 3) * 0.12; const m = mesh(rock(0.36 + (i % 4) * 0.05, 406 + (i % 5), [1.1, 0.75, 1], 0, 0.3), i % 2 ? earth : earthD, Math.sin(a) * r, 0.05, Math.cos(a) * r); m.rotation.y = a; hole.add(m); }
  hole.add(mesh(sharedGeo('odPit', () => new THREE.CircleGeometry(1.35, 24).rotateX(-Math.PI / 2)), toon(0x241a12), 0, 0.09, 0));
  const all = joint(g, 0, 0, 0), body = joint(all, 0, 0, 0);
  body.add(mesh(lathe('odBody', [[0.9, -0.9], [1.08, 0], [1.1, 0.6], [0.98, 1.2], [0.72, 1.75], [0.36, 2.05], [0.001, 2.14]], 22), fur), mesh(lumpy(0.85, 411, [0.86, 1.05, 0.5], 0.04, 16, 11), furL, 0, 0.75, 0.68));
  for (let i = 0; i < 26; i++) { const a = 1.2 + rnd() * 3.9, y = 0.35 + rnd() * 0.95, r = y > 1.1 ? 1.0 - (y - 1.1) * 0.3 : 1.06; const m = mesh(lumpy(0.16, 430 + (i % 3), [0.8, 1.7, 0.4], 0.1, 8, 6), i % 2 ? furD : furL, Math.sin(a) * r, y, Math.cos(a) * r); m.rotation.y = a; body.add(m); }
  // a miner's scarf
  body.add(mesh(sharedGeo('odScarf', () => new THREE.TorusGeometry(0.83, 0.13, 8, 24).rotateX(Math.PI / 2 + 0.1)), toon(0xb8483a), 0, 1.44, 0.05));
  const knot = mesh(blade(0.75, 0.3, { curl: 0.15 }), twoSided(0xb8483a), 0.35, 1.42, 0.84); knot.rotation.set(Math.PI - 0.15, 0, 0.2); body.add(knot);
  // the head: a long nose with a star of pink at its end, whiskers, a grandfather's moustache and brows, brass spectacles
  const head = joint(body, 0, 1.72, 0.12);
  head.add(mesh(lumpy(0.62, 415, [1, 0.88, 1.05], 0.04, 18, 12), fur, 0, 0.14, 0.12));
  const nose = joint(head, 0, 0.1, 0.55); nose.add(mesh(sharedGeo('odSnout', () => new THREE.CylinderGeometry(0.17, 0.4, 0.75, 12).rotateX(Math.PI / 2)), furL, 0, 0, 0.3));
  const star = joint(nose, 0, 0.02, 0.7); star.add(mesh(sph(0.2, 12, 9), pink)); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, m = mesh(sph(0.075, 7, 6), pink, Math.sin(a) * 0.2, Math.cos(a) * 0.2, 0.05); m.scale.z = 1.5; star.add(m); }
  for (const k of [-1, 1]) {
    for (let i = 0; i < 3; i++) { const m = mesh(cyl(0.008, 0.012, 0.8, 3), grey, k * 0.5, -0.02 - i * 0.06, 0.38); m.rotation.set(0.2, 0, k * (1.35 + i * 0.16)); nose.add(m); }
    const mo = mesh(blade(0.62, 0.26, { curl: 0.35, cup: 0.5 }), twoSided(0xe4e0e6), k * 0.08, -0.16, 0.56); mo.rotation.set(0.5, 0, k * -1.9); nose.add(mo);
    const br = mesh(lumpy(0.16, 418 + k, [1.5, 0.6, 0.8], 0.2, 9, 6), grey, k * 0.28, 0.5, 0.55); br.rotation.z = k * -0.2; head.add(br);
    head.add(mesh(sharedGeo('odRim', () => new THREE.TorusGeometry(0.17, 0.026, 6, 18)), brass, k * 0.25, 0.3, 0.74), mesh(sharedGeo('odGlass', () => new THREE.CircleGeometry(0.16, 16)), toon(0xbfe0ff, { emissive: 0x6090c0, glow: 0.5, rough: 0.2 }), k * 0.25, 0.3, 0.735));
    head.add(mesh(sph(0.045, 7, 5), toon(0x1c1420), k * 0.25, 0.29, 0.75));
  }
  for (const k of [-1, 1]) { const th = mesh(rbox(0.13, 0.2, 0.05, 0.02), ivory, k * 0.075, -0.27, 0.42); nose.add(th); }
  // the arms: short, and at their ends the shovels
  const arms = [-1, 1].map((k) => {
    const sh = joint(body, k * 0.86, 1.05, 0.3); sh.add(mesh(lumpy(0.34, 421 + k, [1, 1.35, 1], 0.05, 12, 9), fur, k * 0.06, -0.12, 0.1));
    const paw = joint(sh, k * 0.12, -0.42, 0.34); paw.add(mesh(lumpy(0.46, 424, [1.05, 1.15, 0.42], 0.06, 14, 9), pink, 0, -0.16, 0.08));
    for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.36, m = mesh(sharedGeo('odClaw', () => new THREE.ConeGeometry(0.1, 0.62, 6).translate(0, 0.31, 0).scale(1, 1, 0.55)), ivory, Math.sin(a) * 0.4, -0.16 - Math.cos(a) * 0.42, 0.1); m.rotation.set(Math.PI - 0.3, 0, a, 'ZXY'); paw.add(m); const kn = mesh(sph(0.1, 7, 5), pinkD, Math.sin(a) * 0.36, -0.16 - Math.cos(a) * 0.36, 0.14); paw.add(kn); }
    return { sh, paw, k };
  });
  const bloom = new THREE.Group(); g.add(bloom); for (let i = 0; i < 14; i++) { const a = i * 0.45, r = 1.5 + (i % 3) * 0.3; flower(bloom, Math.sin(a) * r, 0, Math.cos(a) * r, [0xffb060, 0xfff0c0, 0xff9ab0][i % 3], 1.4); } bloom.visible = false;
  g.userData = {
    glow: [fur, pink],
    anim(s) {
      const up = s.up ?? 1, sn = s.snout || 0, r = s.ridge || 0, sit = s.sit || 0, li = s.listen || 0, sl = s.slam || 0, arm = s.arm || [0, 0];
      mound.visible = r > 0.02; mound.scale.set(r * 1.15, r * 1.3 * (1 + Math.sin(s.t * 19) * 0.05 * (r <= 1 ? 1 : 0)), r); if (r <= 1) mound.rotation.y = s.t * 0.4;
      hole.visible = up > 0.03; hole.scale.set(lerp(0.4, 1, Math.min(1, up * 2)), Math.min(1, up * 2), lerp(0.4, 1, Math.min(1, up * 2)));
      all.visible = up > 0.01 || sn > 0.01;
      all.position.set(0, up > 0.01 ? -3.1 * (1 - up) : -0.95 + Math.sin(s.t * 1.1) * 0.05, up > 0.01 ? 0 : 0.75); all.rotation.x = sn > 0.01 && up <= 0.01 ? -1.0 : 0;
      body.rotation.set((s.lean || 0) * 0.4 + sit * 0.12 - sl * 0.25, (s.swipe || 0) * 0.75, Math.sin(s.t * 1.8) * 0.02 + sit * Math.sin(s.t * 3) * 0.13 + li * 0.14);
      head.rotation.set((s.lean || 0) * 0.15 - sl * 0.2 + sit * 0.2 - (sn && up <= 0.01 ? 0.5 : 0), li * Math.sin(s.t * 1.7) * 0.6 + sit * Math.sin(s.t * 3 + 1) * 0.3, li * 0.2);
      star.scale.setScalar(1 + Math.sin(s.t * (li ? 16 : 5)) * 0.07); nose.rotation.x = Math.sin(s.t * 4) * 0.05 - li * 0.3;
      for (const { sh, paw, k } of arms) {
        const a = Math.max(arm[k < 0 ? 0 : 1], sl), ear = k > 0 ? li : 0;
        sh.rotation.set(-0.5 - Math.max(0, a) * 2.1 - Math.min(0, a) * 0.8 - ear * 2.2, 0, k * (0.25 + Math.max(0, a) * 0.25 + sit * 0.3) + ear * 0.3, 'YXZ');
        paw.rotation.set(-0.35 + Math.min(0, a) * 0.8 - ear * 0.6, 0, k * 0.15);
      }
      bloom.visible = !!s.done;
    },
  };
  shadows(g, 0.3);
  return g;
}
