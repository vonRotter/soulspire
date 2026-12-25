import * as THREE from 'three';
import { toon, sharedGeo } from '../core/palette.js';
import { seeded, rock, lumpy, rbox, lathe, blade, twoSided, bake } from '../core/shapes.js';
import { box, cone, cyl, glowEyes, hangCap, ironM, joint, lerp, mesh, own, shadows, sph, stoneM, tuft } from './models.js';

// The three foes that belong to one region each (their moves: foes.js). As with the others: userData.glow holds the
// materials that warn before a blow, userData.anim(s) poses it every frame (what s holds is told in models.js).
//   the Tollkin (the ruins): a little hooded bell-ringer with a bronze bell, bigger than itself, in a frame on its back
//   the Gobbletome (the library): a pile of old books, and the top one has teeth
//   the Amberhorn (the terraces): a shaggy ram with horns of amber

/** Tollkin: about 1.75 tall with its bell. s.bell (0..1): how hard the bell is swinging. */
export function makeTollkin() {
  const g = new THREE.Group(), robe = own(0x6a5a7c), robeD = toon(0x4a3f58), bronze = own(0xb8843a, { metal: 0.55 }), wood = toon(0x5a4028, { flat: true }), woodD = toon(0x402c1c, { flat: true });
  bronze.roughness = 0.4;
  const rope = toon(0xc8b48a), moss = toon(0x76a04a), skin = toon(0x8a8698, { flat: true, rough: 0.95 });
  const feet = [-1, 1].map((k) => { const f = joint(g, k * 0.15, 0.1, 0.02); const s = mesh(rock(0.12, 80 + k, [0.9, 0.6, 1.35], 0, 0.18), stoneM(0x5e5966), 0, -0.02, 0.05); f.add(s); return f; });
  const body = joint(g, 0, 0.12, 0);
  // the robe: a bell of its own, with a ragged hem, a rope belt with a knot, and a patch
  body.add(mesh(lathe('tkRobe', [[0.001, 0.72], [0.17, 0.7], [0.25, 0.55], [0.29, 0.35], [0.36, 0.08], [0.38, 0], [0.3, 0.02]], 14), robe));
  for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2, r = mesh(cone(0.07, 0.12, 4), robeD, Math.sin(a) * 0.35, -0.02, Math.cos(a) * 0.35); r.rotation.x = Math.PI; body.add(r); }
  const belt = mesh(sharedGeo('tkBelt', () => new THREE.TorusGeometry(0.29, 0.025, 5, 16).rotateX(Math.PI / 2)), rope, 0, 0.36, 0);
  body.add(belt, mesh(sph(0.045, 7, 5), rope, 0.08, 0.35, 0.29), mesh(hangCap(0.018, 0.14), rope, 0.08, 0.34, 0.3));
  body.add(mesh(rbox(0.13, 0.12, 0.02, 0.01), robeD, -0.14, 0.2, 0.32).rotateY(-0.35));
  // the head: a pointed hood with a stone face deep inside it, round bright eyes, a nose, two wide ears of moss
  const head = joint(body, 0, 0.68, 0.06);
  const hood = mesh(lathe('tkHood', [[0.25, -0.1], [0.29, 0], [0.28, 0.14], [0.2, 0.3], [0.1, 0.42], [0.03, 0.52], [0.001, 0.54]], 14), robe, 0, 0.04, -0.03); hood.rotation.x = -0.2;
  const face = mesh(rock(0.2, 84, [1.05, 0.95, 0.75], 1, 0.12), skin, 0, 0.08, 0.13);
  head.add(hood, face, mesh(rock(0.06, 85, [0.9, 1, 1.2], 0, 0.2), stoneM(0x9a94a4), 0, 0.04, 0.29));
  glowEyes(head, 0.12, 0.27, 0.9, 0xffe08a);
  const trim = mesh(sharedGeo('tkTrim', () => new THREE.TorusGeometry(0.21, 0.025, 5, 16)), rope, 0, 0.1, 0.2); trim.rotation.x = -0.15; head.add(trim);
  tuft(head, 0.05, 0.42, -0.1, moss, 4, 0.12, 8, 0.8);
  // the frame on its back: two posts, a crossbeam, straps; the great bell hangs in it from a joint
  const frame = joint(body, 0, 0.3, -0.34); frame.rotation.x = -0.08;
  for (const k of [-1, 1]) {
    frame.add(mesh(rbox(0.08, 1.35, 0.09, 0.02), wood, k * 0.44, 0.42, 0));
    const br = mesh(rbox(0.06, 0.34, 0.06, 0.02), woodD, k * 0.34, 0.92, 0); br.rotation.z = k * 0.8; frame.add(br);
    const st = mesh(box(0.05, 0.04, 0.5), rope, k * 0.2, 0.27, 0.24); st.rotation.x = 0.25; frame.add(st);
  }
  frame.add(mesh(rbox(1.08, 0.1, 0.12, 0.02), wood, 0, 1.1, 0), mesh(rbox(0.88, 0.08, 0.1, 0.02), woodD, 0, -0.2, 0));
  for (const k of [-1, 1]) frame.add(mesh(rock(0.07, 88 + k, [1, 1, 1], 0), stoneM(), k * 0.54, 1.12, 0));
  const swing = joint(frame, 0, 1.04, 0);
  const bell = mesh(lathe('tkBell', [[0.001, -0.06], [0.1, -0.07], [0.19, -0.13], [0.23, -0.26], [0.25, -0.42], [0.3, -0.56], [0.37, -0.64], [0.36, -0.68], [0.31, -0.67], [0.001, -0.5]], 18), bronze);
  swing.add(bell, mesh(sharedGeo('tkEar', () => new THREE.TorusGeometry(0.06, 0.022, 5, 10)), ironM(), 0, -0.02, 0));
  for (const [r, y] of [[0.245, -0.33], [0.31, -0.575]]) swing.add(mesh(sharedGeo(`tkBand${r}`, () => new THREE.TorusGeometry(r, 0.014, 4, 18).rotateX(Math.PI / 2)), toon(0xd8a850, { metal: 0.5, rough: 0.4 }), 0, y, 0));
  const clap = joint(swing, 0, -0.3, 0); clap.add(mesh(cyl(0.015, 0.015, 0.34, 5), ironM(), 0, -0.17, 0), mesh(sph(0.075, 8, 6), ironM(0x4a4650), 0, -0.37, 0));
  // the arms: the right one holds a mallet, the left one the bell rope
  const arm = (k) => { const sh = joint(body, k * 0.24, 0.55, 0.08); const sl = mesh(sharedGeo('tkSleeve', () => new THREE.CylinderGeometry(0.06, 0.12, 0.3, 8).translate(0, -0.14, 0)), robe); sh.add(sl, mesh(rock(0.075, 90 + k, [1, 1, 1], 0, 0.15), skin, 0, -0.32, 0)); return sh; };
  const R = arm(-1), L = arm(1);
  const mal = joint(R, 0, -0.32, 0.02); mal.rotation.x = 1.2;
  mal.add(mesh(cyl(0.025, 0.03, 0.5, 6), wood, 0, 0.16, 0));
  const mh = mesh(cyl(0.09, 0.09, 0.24, 10), woodD, 0, 0.42, 0); mh.rotation.z = Math.PI / 2; mal.add(mh);
  L.add(mesh(cyl(0.012, 0.012, 0.6, 4), rope, 0, 0, 0));
  g.userData = {
    glow: [robe, bronze],
    anim(s) {
      const sw = Math.sin(s.t * 11) * s.move, w = s.wind >= 0 ? s.wind : 0, st = s.strike || 0, reel = s.stagger || 0, scared = s.busy ? 1 : 0;
      feet.forEach((f, i) => { const k = i ? 1 : -1; f.position.z = 0.02 + sw * k * 0.12; f.position.y = 0.1 + Math.max(0, Math.cos(s.t * 11 + (i ? Math.PI : 0))) * 0.07 * s.move; });
      body.position.y = 0.12 + Math.abs(sw) * 0.05;
      body.rotation.set((s.atk === 'toll' ? -w * 0.25 : w * 0.2) + s.move * 0.12 - reel * 0.4 + st * 0.15, 0, sw * 0.1 + Math.sin(s.t * 1.7) * 0.02);
      R.rotation.x = lerp(-0.7, -2.7, w) + st * 1.2; R.rotation.z = -0.2 - reel * 0.8;
      L.rotation.x = -0.9 - scared * 0.8 - w * 0.6; L.rotation.z = 0.2 + reel * 0.8;
      head.rotation.y = Math.sin(s.t * 1.9) * 0.2 * (1 - s.move); head.rotation.x = -w * 0.2 + reel * 0.3;
      // the bell: it sways as the little one walks, draws back, and swings hard when struck (dying away)
      const ring = s.bell || 0;
      swing.rotation.x = Math.sin(s.t * 11 + 1) * 0.12 * s.move - w * 0.45 + Math.sin(s.t * 9) * 0.75 * ring;
      clap.rotation.x = -swing.rotation.x * 0.9 + Math.sin(s.t * 9 + 1.2) * 0.4 * ring;
    },
  };
  shadows(g);
  return g;
}

/** Gobbletome: closed (s.hide 1) a harmless pile of books about 0.75 tall, its ribbon stirring now and then; awake the
 * top book gapes, with teeth of torn paper, a ribbon for a tongue, and eyes on its cover. */
export function makeGobbletome() {
  const g = new THREE.Group(), cover = own(0x7a2a34), coverD = toon(0x541c26), gold = toon(0xd8a850, { metal: 0.5, rough: 0.4 }), page = toon(0xeee2c4, { rough: 1 }), edge = toon(0xcfbf98, { rough: 1 });
  const maw = toon(0x2a0f18), tongueM = toon(0xe04a5a);
  const pile = joint(g, 0, 0, 0);
  // the two books under it (they are its feet: they shuffle), each with a spine, pages and corners
  const book = (w, h, d, c, seed) => {
    const b = new THREE.Group(), cm = toon(c), rnd = seeded(seed);
    b.add(mesh(rbox(w, 0.03, d, 0.012), cm, 0, 0.015, 0), mesh(rbox(w, 0.03, d, 0.012), cm, 0, h - 0.015, 0), mesh(box(w - 0.07, h - 0.05, d - 0.07), edge, 0.0, h / 2, 0.015), mesh(rbox(w, h, 0.05, 0.02), cm, 0, h / 2, -d / 2 + 0.02));
    for (const k of [-0.3, 0, 0.3]) b.add(mesh(box(0.05, h + 0.01, 0.06), gold, k * w, h / 2, -d / 2 + 0.01));
    if (rnd() < 2) b.add(mesh(box(w * 0.35, 0.004, d * 0.25), gold, 0, h + 0.002, 0.03));
    return b;
  };
  const low = joint(pile, 0, 0, 0), mid = joint(pile, 0, 0.2, 0);
  bake(low, book(0.98, 0.2, 0.74, 0x35506a, 1)); bake(mid, book(0.84, 0.16, 0.66, 0x4a6a3a, 2));
  low.rotation.y = 0.12; mid.rotation.y = -0.18;
  // the top one: the lower half lies still; the lid opens at the spine
  const top = joint(pile, 0, 0.36, 0);
  top.add(mesh(rbox(0.94, 0.05, 0.76, 0.02), cover, 0, 0.025, 0), mesh(box(0.86, 0.1, 0.66), page, 0, 0.1, 0.02), mesh(box(0.7, 0.012, 0.5), maw, 0, 0.152, 0.02), mesh(rbox(0.94, 0.34, 0.07, 0.03), cover, 0, 0.17, -0.38));
  for (const k of [-0.32, 0, 0.32]) top.add(mesh(rbox(0.07, 0.36, 0.09, 0.02), gold, k, 0.17, -0.385));
  const lid = joint(top, 0, 0.17, -0.34);
  lid.add(mesh(rbox(0.94, 0.05, 0.76, 0.02), cover, 0, 0.145, 0.34), mesh(box(0.86, 0.1, 0.66), page, 0, 0.07, 0.36), mesh(box(0.7, 0.012, 0.5), maw, 0, 0.016, 0.36));
  // metal corners, a clasp, a raised frame on the cover
  for (const x of [-0.42, 0.42]) { lid.add(mesh(rbox(0.13, 0.065, 0.13, 0.02), gold, x, 0.145, 0.66)); top.add(mesh(rbox(0.13, 0.065, 0.13, 0.02), gold, x, 0.025, 0.32)); }
  for (const [w, d, x, z] of [[0.6, 0.02, 0, 0.12], [0.6, 0.02, 0, 0.56], [0.02, 0.44, -0.3, 0.34], [0.02, 0.44, 0.3, 0.34]]) lid.add(mesh(box(w, 0.012, d), gold, x, 0.172, z));
  // teeth: torn paper, out of sight while the book is closed
  const teeth = [];
  const tooth = (parent, x, z, up, s) => { const m = mesh(sharedGeo('gtTooth', () => new THREE.ConeGeometry(0.055, 0.17, 4).translate(0, 0.085, 0)), page, x, up ? 0.15 : 0.02, z); if (!up) m.rotation.x = Math.PI; m.scale.set(s, s, s * 0.6); const j = joint(parent, 0, 0, 0); j.add(m); return j; };
  const tU = joint(lid, 0, 0, 0), tL = joint(top, 0, 0, 0);
  for (let i = 0; i < 7; i++) { const x = -0.36 + i * 0.12; tooth(tL, x, 0.32, true, 0.8 + (i % 2) * 0.45); tooth(tU, x + 0.05, 0.66, false, 0.85 + ((i + 1) % 2) * 0.45); }
  for (const k of [-1, 1]) for (const z of [0.02, 0.17]) { tooth(tL, k * 0.4, z, true, 0.8); tooth(tU, k * 0.4, z + 0.34, false, 0.85); }
  teeth.push(tU, tL);
  // the tongue: a ribbon in three joints; closed, its end hangs out of the pages
  const tongue = [joint(top, 0.12, 0.165, 0.0)];
  for (let i = 0; i < 4; i++) { const seg = mesh(rbox(0.13 - i * 0.008, 0.014, 0.2, 0.006), tongueM, 0, 0, 0.09); tongue[i].add(seg); if (i === 3) for (const k of [-1, 1]) { const f = mesh(cone(0.034, 0.08, 4), tongueM, k * 0.03, 0, 0.22); f.rotation.x = Math.PI / 2; f.scale.y = 1; tongue[i].add(f); } else tongue.push(joint(tongue[i], 0, 0, 0.18)); }
  // the eyes: on the cover's front edge, under lids of gold (shut while it hides)
  const eye = joint(lid, 0, 0.19, 0.5);
  for (const k of [-1, 1]) { const b = mesh(sph(0.1, 10, 8), toon(0xfff2c8, { emissive: 0xffd060, glow: 1.6 }), k * 0.2, 0.03, 0); b.add(mesh(sph(0.045, 8, 6), toon(0x241420), 0, 0.02, 0.07)); eye.add(b); const br = mesh(rbox(0.22, 0.045, 0.1, 0.02), coverD, k * 0.2, 0.12, 0.03); br.rotation.z = -k * 0.35; eye.add(br); }
  g.userData = {
    glow: [cover],
    anim(s) {
      const h = s.hide || 0, w = s.wind >= 0 ? s.wind : 0, st = s.strike || 0, reel = s.stagger || 0, hop = Math.abs(Math.sin(s.t * 7)) * s.move;
      // closed: still, but for the ribbon's end that stirs every few seconds
      const stir = h * Math.max(0, Math.sin(s.t * 0.9) - 0.75) * 4;
      let open = (1 - h) * (0.38 + Math.sin(s.t * 3) * 0.06 + hop * 0.25);
      if (w > 0) open = lerp(open, s.atk === 'pages' ? 0.75 : 1.25, w);
      if (st > 0 && s.atk !== 'pages') open = lerp(0.04, open, 1 - st);
      lid.rotation.x = -open - reel * 0.7;
      for (const t of teeth) t.scale.setScalar(Math.max(0.001, 1 - h));
      eye.scale.set(1, Math.max(0.001, 1 - h), 1); eye.visible = h < 0.95;
      pile.position.y = hop * 0.22; pile.rotation.set(s.move * 0.08 - w * 0.22 + st * 0.3 - reel * 0.25, 0, Math.sin(s.t * 7) * 0.06 * s.move + reel * Math.sin(s.t * 9) * 0.12);
      low.position.z = -hop * 0.03; mid.position.z = hop * 0.05; mid.position.y = 0.2 + hop * 0.03; top.position.y = 0.36 + hop * 0.08 + w * 0.05;
      top.position.z = st * 0.18 - w * 0.12;
      tongue.forEach((j, i) => { const wag = Math.sin(s.t * 6 - i) * 0.22 * (1 - h); j.rotation.x = i === 0 ? -0.05 - w * 0.5 * (1 - h) : lerp(0.42 + wag, i === 2 ? 1.1 + stir * 0.12 * Math.sin(s.t * 16) : i === 3 ? 0.35 + stir * 0.4 * Math.sin(s.t * 16) : 0.05, h); j.rotation.y = wag * 0.6; });
    },
  };
  shadows(g);
  return g;
}

/** Amberhorn: a shaggy ram, 1.45 at the horns and 1.9 long, with amber grown out of its back. s.run (0..1): charging. */
export function makeAmberhorn() {
  const g = new THREE.Group(), wool = own(0x5c4330), wool2 = own(0x75573c), faceM = toon(0x33261f), hoof = stoneM(0x5a5060), amber = own(0xe08a1c, { flat: true });
  amber.emissive.setHex(0xa04a00); amber.emissiveIntensity = 0.7; amber.roughness = 0.25;
  const amberL = toon(0xffc050, { emissive: 0xd07810, glow: 1.1, flat: true, rough: 0.25 });
  // legs: a woolly thigh, a dark shank, a cloven stone hoof
  const legs = [[-0.26, 0.42], [0.26, 0.42], [-0.25, -0.45], [0.25, -0.45]].map(([x, z], i) => {
    const hip = joint(g, x, 0.62, z);
    hip.add(mesh(lumpy(0.17, 100 + i, [0.9, 1.2, 1], 0.14, 10, 8), wool, 0, -0.08, 0), mesh(hangCap(0.065, 0.2), faceM, 0, -0.18, 0));
    for (const k of [-1, 1]) hip.add(mesh(rock(0.075, 104 + i + k, [0.75, 0.9, 1.3], 0, 0.12), hoof, k * 0.045, -0.56, 0.03));
    return hip;
  });
  const body = joint(g, 0, 0.82, 0);
  body.add(mesh(lumpy(0.52, 110, [0.86, 0.84, 1.35], 0.1), wool), mesh(lumpy(0.42, 111, [1.02, 0.86, 1], 0.16), wool2, 0, 0.12, 0.36), mesh(lumpy(0.36, 112, [1, 0.8, 1], 0.16), wool2, 0, 0.1, -0.42));
  // locks of wool hanging along the flanks and the chest
  const rnd = seeded(12), locks = [];
  for (const k of [-1, 1]) {
    const j = joint(body, k * 0.33, 0.06, 0), q = new THREE.Group();
    for (let i = 0; i < 9; i++) { const c = mesh(lumpy(0.12, 120 + i, [0.62, 1.75, 0.95], 0.2, 8, 7), i % 2 ? wool : wool2, (rnd() - 0.5) * 0.06, -0.2 - rnd() * 0.08, -0.58 + i * 0.145); c.rotation.x = (rnd() - 0.5) * 0.4; q.add(c); }
    j.add(...q.children.slice()); locks.push(j);
  }
  for (let i = 0; i < 5; i++) { const c = mesh(lumpy(0.11, 130 + i, [0.8, 1.7, 0.7], 0.2, 8, 7), i % 2 ? wool : wool2, -0.2 + i * 0.1, -0.2, 0.6 - Math.abs(i - 2) * 0.05); body.add(c); }
  const tail = joint(body, 0, 0.12, -0.72); tail.add(mesh(lumpy(0.1, 113, [0.8, 1.5, 0.8], 0.2, 8, 6), wool2, 0, -0.08, -0.02));
  // amber grown out of its back: a ridge of crystals, some drips of it down the sides
  for (const [x, z, h, r, t] of [[0, 0.24, 0.4, 0.12, 0], [-0.14, 0.02, 0.3, 0.1, 0.35], [0.13, -0.08, 0.36, 0.11, -0.3], [-0.03, -0.3, 0.28, 0.1, 0.1], [0.16, 0.32, 0.22, 0.07, -0.5], [-0.17, -0.42, 0.2, 0.07, 0.5]]) {
    const c = mesh(sharedGeo(`ahX${h}`, () => new THREE.CylinderGeometry(0.02, r, h, 5).translate(0, h / 2, 0)), z === 0.24 ? amberL : amber, x, 0.36, z); c.rotation.set(-z * 0.5 - 0.1, h * 9, t); body.add(c);
  }
  for (const [x, y, z] of [[-0.4, 0.2, 0.2], [0.42, 0.14, -0.15], [0.38, 0.24, 0.4]]) { const d = mesh(sph(0.06, 8, 6), amberL, x, y, z); d.scale.set(0.6, 1.7, 1); body.add(d); }
  // the head: long and dark, on a thick neck, a white blaze, ears, a beard, and the great horns
  const neck = joint(body, 0, 0.12, 0.6);
  neck.add(mesh(lumpy(0.27, 114, [0.95, 1, 1.15], 0.14, 12, 9), wool2, 0, 0.04, 0.06));
  const head = joint(neck, 0, 0.14, 0.24);
  head.add(mesh(lathe('ahHead', [[0.001, -0.24], [0.1, -0.23], [0.14, -0.12], [0.18, 0.06], [0.2, 0.2], [0.14, 0.32], [0.001, 0.36]], 12), faceM, 0, 0, 0.1).rotateX(-Math.PI / 2 + 0.55 + Math.PI));
  head.add(mesh(lumpy(0.17, 115, [1.1, 0.7, 0.9], 0.2, 10, 7), wool, 0, 0.2, 0.0));
  glowEyes(head, 0.08, 0.24, 0.85, 0xffb040);
  const nose = mesh(rbox(0.15, 0.08, 0.05, 0.02), toon(0x1c1412), 0, -0.2, 0.3); head.add(nose);
  for (const k of [-1, 1]) { const e = mesh(blade(0.24, 0.12, { curl: 0.3 }), twoSided(0x4a382c), k * 0.18, 0.06, 0.02); e.rotation.set(0.4, 0, -k * 1.9); head.add(e); }
  const beard = mesh(cone(0.07, 0.24, 5), wool2, 0, -0.32, 0.18); beard.rotation.x = Math.PI; head.add(beard);
  // a horn: a tapering spiral that curls back, down, and out to a point in front; rings on it
  const hornGeo = sharedGeo('ahHorn', () => {
    const P = [], N = 26, S = 7, idx = [], c = new THREE.Vector3(), nx = new THREE.Vector3();
    for (let i = 0; i <= N; i++) {
      const u = i / N, a = 0.5 + u * 5.1, R = 0.25 * (1 - u * 0.22);
      c.set(0.05 + u * 0.3, Math.sin(a) * R - 0.06, -Math.cos(a) * R * -1 - 0.12);
      const r = (0.115 * (1 - u) ** 0.75 + 0.006) * (1 + 0.1 * Math.sin(u * 60));
      nx.set(0, Math.sin(a), Math.cos(a));
      for (let j = 0; j < S; j++) { const b = (j / S) * Math.PI * 2; P.push(c.x + Math.cos(b) * r, c.y + nx.y * Math.sin(b) * r, c.z + nx.z * Math.sin(b) * r); }
      if (i < N) for (let j = 0; j < S; j++) { const p = i * S + j, q = i * S + ((j + 1) % S); idx.push(p, q, p + S, q, q + S, p + S); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setIndex(idx); geo.computeVertexNormals(); return geo;
  });
  const hornM = own(0xf0a030); hornM.side = THREE.DoubleSide; hornM.roughness = 0.3; hornM.emissive.setHex(0xa04a00); hornM.emissiveIntensity = 0.5;
  for (const k of [-1, 1]) { const h = mesh(hornGeo, hornM, k * 0.08, 0.2, 0.02); h.scale.set(k, 1, 1); head.add(h); }
  g.userData = {
    glow: [wool, wool2],
    anim(s) {
      const run = s.run || 0, f = run ? 17 : 8, m = Math.max(s.move, run), w = s.wind >= 0 ? s.wind : 0, st = s.strike || 0, reel = s.stagger || 0, charge = s.atk === 'charge';
      // a trot (legs in pairs across), a gallop when it charges (front and back together); pawing before it
      legs.forEach((l, i) => { const ph = run ? (i < 2 ? 0 : Math.PI * 0.8) + (i % 2) * 0.3 : i === 0 || i === 3 ? 0 : Math.PI; l.rotation.x = Math.sin(s.t * f + ph) * (run ? 0.95 : 0.5) * m; });
      if (w > 0 && charge) legs[1].rotation.x = -0.5 + Math.sin(s.t * 14) * 0.55;
      const bob = Math.abs(Math.sin(s.t * f)) * 0.05 * m;
      body.position.y = 0.82 + bob - reel * 0.12; body.position.z = charge ? -w * 0.14 : -w * 0.05 + st * 0.12;
      body.rotation.set(w * 0.12 + run * 0.06 - st * 0.12, 0, Math.sin(s.t * f) * 0.03 * m + reel * Math.sin(s.t * 6) * 0.14);
      // the head: down before a charge and all through it; a toss goes down, then flings up
      const down = charge ? Math.max(w, run) * 0.75 : w * 0.85;
      neck.rotation.x = down * 0.6 - (charge ? 0 : st * 0.7) + Math.sin(s.t * 1.6) * 0.04; head.rotation.x = down * 0.55 - (charge ? 0 : st * 0.45) + reel * 0.4;
      head.rotation.y = Math.sin(s.t * 1.1) * 0.18 * (1 - m) * (1 - w); head.rotation.z = reel * Math.sin(s.t * 7) * 0.3;
      locks.forEach((l, i) => { l.rotation.z = (i ? 1 : -1) * (0.04 + bob * 1.5); l.rotation.x = m * 0.15 + Math.sin(s.t * 3 + i) * 0.05; });
      tail.rotation.y = Math.sin(s.t * 5) * 0.4; tail.rotation.x = run * 0.8;
    },
  };
  shadows(g);
  return g;
}
