import * as THREE from 'three';
import { COLORS, toon, sharedGeo, compact } from './palette.js';
import { displace, blade, rbox, lumpy, bake } from './shapes.js';

// The bean from Couch Party Island (core/character.js there), dressed as a wizard. The bean is the torso and the face
// (the island profile's colour shows there); the wizard has jointed arms and legs, a layered robe, a mantle, a belt
// with pouches, a cape, a pointed hat, and a staff held in the right hand. group sits at the feet; front faces +z.
// update(dt, speed) walks; cast(d), hurt(), roll(d), drink(d), parried(), blockHit(), and the fields kneel, seated,
// swing ({ kind, phase: 'wind' | 'act' | 'rec', k: 0..1, charge: 0..1 }: a staff blow), guard (0 / 1: the staff held
// across the body), reelT (a flinch or a stagger), downT (knocked down: 1 lying, easing to 0 getting up) and sprint
// pose the limbs.

const BODY_R = 0.42, BODY_LEN = 0.36, LEG = 0.34;
export const BEAN_H = BODY_LEN + BODY_R * 2 + LEG;
const BODY_Y = LEG + (BODY_LEN + BODY_R * 2) / 2; // the bean's middle
const SPIN_Y = 0.95; // the roll turns round this height: the middle of the body when tucked into a ball (knees up, hat flat)
const ROLL_STEPS = 32;
const SIT_DROP = 0.26; // sitting by the fire, everything comes down this far (the bean rests on the ground)
/** 0 to 1 with a slow start and end: the turn of a roll (most of it in the middle, where you are tucked). */
const ease = (k) => k * k * (3 - 2 * k);
/**
 * Staff blows: for each, the pose at the top of the wind-up (w) and at the end of the blow (s); the rest pose is N.
 * rS / rE: the right shoulder's and elbow's swing (negative: forward and up), rZ: the right arm out (-) or across (+);
 * lS / lE / lZ the same for the left arm; sx: the staff tipped forward (+) or back (-) from upright, sz: tipped to the
 * side; tw: the upper body turned (+: to its left), ln: leaning forward (+).
 */
const N = { rS: -0.35, rE: -0.75, rZ: 0, lS: 0, lE: -0.25, lZ: 0, sx: 0, sz: 0, tw: 0, ln: 0 };
const pose = (o) => ({ ...N, ...o });
const SWING = {
  // a diagonal cut from high on the right down across to the left
  l1: { w: pose({ rS: -2.5, rE: -0.5, rZ: -0.7, sx: -0.7, tw: -0.55, ln: -0.08, lS: -0.5 }), s: pose({ rS: -1.0, rE: -0.15, rZ: 0.45, sx: 1.35, tw: 0.6, ln: 0.25, lS: 0.3 }) },
  // back the other way: a rising backhand from the left out to the right
  l2: { w: pose({ rS: -1.2, rE: -0.9, rZ: 0.7, sx: 1.0, sz: -0.5, tw: 0.7, ln: 0.1, lS: -0.6 }), s: pose({ rS: -1.9, rE: -0.2, rZ: -1.0, sx: 1.2, sz: 0.4, tw: -0.7, ln: 0.15, lS: 0.4 }) },
  // the sweep: wound far round to the right, the staff level, then all the way round
  l3: { w: pose({ rS: -1.35, rE: -0.25, rZ: -1.2, sx: 1.5, tw: -1.1, ln: -0.05, lS: -0.9, lZ: 0.4 }), s: pose({ rS: -1.35, rE: -0.2, rZ: 0.6, sx: 1.55, tw: 1.25, ln: 0.2, lS: 0.5 }) },
  // the heavy blow: both hands high over the head, then down hard in front
  heavy: { w: pose({ rS: -3.0, rE: -0.35, rZ: 0.25, lS: -2.9, lE: -0.4, lZ: -0.35, sx: -0.6, ln: -0.22 }), s: pose({ rS: -0.95, rE: -0.15, rZ: 0.3, lS: -0.9, lE: -0.2, lZ: -0.3, sx: 1.75, ln: 0.42 }) },
  // the running attack: a thrust, staff level, the whole body behind it
  run: { w: pose({ rS: 0.35, rE: -1.5, sx: 1.5, tw: -0.4, ln: -0.05, lS: -0.6 }), s: pose({ rS: -1.45, rE: -0.05, sx: 1.55, tw: 0.25, ln: 0.4, lS: 0.5 }) },
  // after a roll: from low in front, swung up
  roll: { w: pose({ rS: -0.3, rE: -0.3, rZ: -0.3, sx: 2.0, tw: -0.4, ln: 0.25 }), s: pose({ rS: -2.6, rE: -0.3, rZ: 0.2, sx: 0.4, tw: 0.35, ln: -0.12 }) },
  // a riposte or a backstab: two hands, drawn back, then driven in deep
  riposte: { w: pose({ rS: 0.3, rE: -1.6, lS: 0.1, lE: -1.4, lZ: -0.3, sx: 1.55, tw: -0.5, ln: -0.12 }), s: pose({ rS: -1.4, rE: -0.05, lS: -1.3, lE: -0.1, lZ: -0.4, sx: 1.6, tw: 0.15, ln: 0.5 }) },
};
SWING.backstab = SWING.riposte;
/** The guard: the staff held across the body in both hands. */
const GUARD_POSE = pose({ rS: -1.15, rE: -0.75, rZ: 0.5, lS: -1.15, lE: -0.75, lZ: -0.5, sx: 0.75, sz: 1.35, ln: 0.05 });
const sphere = (r, w = 16, h = 12) => sharedGeo(`sph${r}|${w}|${h}`, () => new THREE.SphereGeometry(r, w, h));
const cyl = (key, a, b, h, s = 12, open = false) => sharedGeo(`wz-${key}`, () => new THREE.CylinderGeometry(a, b, h, s, 1, open));
/** Cloth hanging from its top with n folds that deepen towards the hem (a robe, a cape, a sleeve). */
const folded = (key, a, b, h, s, n, amt, t0 = 0, tl = Math.PI * 2) => sharedGeo(`wzf-${key}`, () => displace(new THREE.CylinderGeometry(a, b, h, s, 4, true, t0, tl).translate(0, -h / 2, 0), (v) => {
  const k = -v.y / h, f = 1 + Math.sin(Math.atan2(v.x, v.z) * n) * amt * k;
  return v.set(v.x * f, v.y, v.z * f);
}));
/** A ring at radius r following the same folds (the hem of folded cloth). */
const foldRing = (key, r, tube, n, amt, t0 = 0, tl = Math.PI * 2) => sharedGeo(`wzr-${key}`, () => {
  const pts = [];
  for (let i = 0; i <= 48; i++) { const an = t0 + (tl * i) / 48, f = 1 + Math.sin(an * n) * amt; pts.push(new THREE.Vector3(Math.sin(an) * r * f, 0, Math.cos(an) * r * f)); }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, tl >= Math.PI * 2 - 1e-6), 48, tube, 5, tl >= Math.PI * 2 - 1e-6);
});
/** A cylinder hanging from its top (for limbs and cloth that swing from a joint). */
const hang = (key, a, b, h, s = 10, open = false, t0 = 0, tl = Math.PI * 2) => sharedGeo(`wzh-${key}`, () => new THREE.CylinderGeometry(a, b, h, s, 1, open, t0, tl).translate(0, -h / 2, 0));

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}
const joint = (parent, x, y, z) => { const j = new THREE.Group(); j.position.set(x, y, z); parent.add(j); return j; };

export function darken(hex, f) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  return c.getHex();
}

/** A material of the wizard's own (the outfit changes colour with the god: never a shared, cached one). */
const own = (color, { side = THREE.FrontSide, rough = 0.9, metal = 0 } = {}) => new THREE.MeshStandardMaterial({ color, side, roughness: rough, metalness: metal });

const LEATHER = 0x4a3426, LEATHER_D = 0x33241b, WOOD = 0x6e4a2c;

export class Wizard {
  /** color: the bean (the profile); hat / band / cape / orb: the outfit (a god's colours). rival: Morrow's tall
   * collar, spiked mantle and crescent staff. owl: Quill's feathered mantle, round spectacles, feather tufts on the
   * hat and a moon on the staff. */
  constructor(color, { hat = 0x5b3fa8, band = 0xffc93c, cape = 0x3b2a6b, orb = 0xffc93c, scale = 1, rival = false, owl = false } = {}) {
    this.group = new THREE.Group();
    this.pivot = new THREE.Group(); // rolls, leans and kneels
    this.group.add(this.pivot);
    this.rival = rival;
    this.mats = { robe: own(cape, { side: THREE.DoubleSide }), dark: own(darken(cape, 0.55)), lining: own(darken(cape, 0.55), { side: THREE.BackSide }), trim: own(band, { metal: 0.3, rough: 0.5 }), hat: own(hat), hose: own(darken(cape, 0.4)), ribbon: own(band, { side: THREE.DoubleSide, rough: 0.6 }), hatD: own(darken(hat, 0.7)) };
    const M = this.mats;
    // ---- the bean: torso and face ----
    this.body = mesh(sharedGeo('beanBody', () => new THREE.CapsuleGeometry(BODY_R, BODY_LEN, 8, 18)), toon(color), 0, BODY_Y, 0);
    this.pivot.add(this.body);
    this.eyes = new THREE.Group();
    this.eyeBalls = joint(this.eyes, 0, 0, 0); // squashed flat for a blink
    for (const s of [-1, 1]) {
      const white = mesh(sphere(0.13), toon(COLORS.white), s * 0.15, 0, 0);
      white.scale.set(1, 1.15, 0.6);
      this.eyeBalls.add(white, mesh(sphere(0.07), toon(COLORS.ink), s * 0.15, -0.01, 0.07), mesh(sphere(0.025, 8, 6), toon(COLORS.white), s * 0.15 + 0.025, 0.03, 0.12));
      // a determined brow
      const brow = mesh(sharedGeo('wzBrow', () => new THREE.BoxGeometry(0.15, 0.03, 0.04)), toon(COLORS.ink), s * 0.15, 0.15, 0.05);
      brow.rotation.z = s * (rival ? 0.32 : owl ? 0.18 : -0.12);
      this.eyes.add(brow);
    }
    if (owl) {
      // round reading spectacles and a bridge
      for (const s of [-1, 1]) this.eyes.add(mesh(sharedGeo('wzSpec', () => new THREE.TorusGeometry(0.15, 0.018, 5, 16)), toon(0xd8d0b0, { metal: 0.6, rough: 0.35 }), s * 0.15, 0, 0.09));
      this.eyes.add(mesh(sharedGeo('wzBridge', () => new THREE.BoxGeometry(0.06, 0.02, 0.02)), toon(0xd8d0b0, { metal: 0.6, rough: 0.35 }), 0, 0.02, 0.1));
    }
    // a mouth: a small smile (Morrow's turns down; Quill has a little beak instead)
    if (owl) {
      const beak = mesh(sharedGeo('wzBeak', () => new THREE.ConeGeometry(0.045, 0.1, 5)), toon(0xe0b050), 0, -0.13, 0.12);
      beak.rotation.x = Math.PI / 2 + 0.6;
      this.eyes.add(beak);
    } else {
      const mouth = mesh(sharedGeo('wzMouth', () => new THREE.TorusGeometry(0.055, 0.013, 4, 10, Math.PI)), toon(COLORS.ink), 0, rival ? -0.22 : -0.19, 0.08);
      mouth.rotation.set(rival ? 0.35 : -0.35, 0, rival ? 0 : Math.PI);
      this.eyes.add(mouth);
    }
    this.eyes.position.set(0, LEG + 0.83, 0.33);
    this.pivot.add(this.eyes);
    for (const s of [-1, 1]) {
      const cheek = mesh(sphere(0.07), toon(COLORS.blush), s * 0.28, LEG + 0.66, 0.29);
      cheek.scale.set(1, 0.6, 0.4);
      this.pivot.add(cheek);
    }
    // ---- the robe: a long skirt from the belt, with a lining, a hem and a front panel ----
    const waist = LEG + 0.36;
    this.robe = joint(this.pivot, 0, waist, 0);
    const RL = waist - 0.3; // the robe ends at the knee, so the legs and boots show
    const skirt = mesh(folded('skirt', 0.43, 0.49, RL, 36, 9, 0.07), M.robe);
    const lining = mesh(folded('lining', 0.42, 0.48, RL - 0.01, 36, 9, 0.07), M.lining);
    const hem = mesh(foldRing('hem', 0.49, 0.028, 9, 0.07), M.trim, 0, -(RL - 0.01), 0);
    // embroidery above the hem: a diamond on every fold
    for (let j = 0; j < 9; j++) {
      const an = (Math.PI / 2 + Math.PI * 2 * j) / 9, k = (RL - 0.07) / RL, r = (0.43 + 0.06 * k) * (1 + 0.07 * k) + 0.006;
      const d = mesh(sharedGeo('wzStitch', () => new THREE.OctahedronGeometry(0.035, 0)), M.trim, Math.sin(an) * r, -(RL - 0.07), Math.cos(an) * r);
      d.scale.set(1, 1.4, 0.3); d.rotation.y = an;
      this.robe.add(d);
    }
    const panel = mesh(sharedGeo('wzPanel', () => new THREE.BoxGeometry(0.16, RL - 0.04, 0.03).translate(0, -(RL - 0.04) / 2, 0)), M.trim, 0, -0.02, 0.47);
    panel.rotation.x = -0.2;
    // chevrons down the panel, in the robe's dark colour
    for (let j = 0; j < 3; j++) {
      const y = -0.1 - j * 0.1;
      for (const s of [-1, 1]) {
        const c = mesh(sharedGeo('wzChev', () => new THREE.BoxGeometry(0.075, 0.018, 0.012)), M.dark, s * 0.03, y, 0.49 - y * Math.sin(0.2));
        c.rotation.set(-0.2, 0, s * 0.55);
        this.robe.add(c);
      }
    }
    this.robe.add(skirt, lining, hem, panel);
    // ---- the belt, a buckle, two pouches and a charm in the god's colour ----
    const belt = mesh(sharedGeo('wzBelt', () => new THREE.TorusGeometry(0.43, 0.045, 6, 22)), toon(LEATHER), 0, waist, 0);
    belt.rotation.x = Math.PI / 2;
    this.pivot.add(belt, mesh(sharedGeo('wzBuckle', () => new THREE.BoxGeometry(0.13, 0.11, 0.05)), M.trim, 0, waist, 0.44));
    for (const [x, z, ry] of [[0.33, 0.27, 0.9], [-0.36, 0.2, -1.0]]) {
      const pouch = mesh(sharedGeo('wzPouch', () => new THREE.BoxGeometry(0.14, 0.15, 0.09)), toon(LEATHER_D), x, waist - 0.1, z);
      pouch.rotation.y = ry;
      const flap = mesh(sharedGeo('wzFlap', () => new THREE.BoxGeometry(0.15, 0.05, 0.1)), toon(LEATHER), x, waist - 0.03, z);
      flap.rotation.y = ry;
      this.pivot.add(pouch, flap);
    }
    this.charmMat = toon(orb, { emissive: darken(orb, 0.6), glow: 2 });
    this.charm = mesh(sharedGeo('wzCharm', () => new THREE.OctahedronGeometry(0.05, 0)), this.charmMat, 0.16, waist - 0.16, 0.44);
    this.charm.scale.y = 1.6;
    this.pivot.add(this.charm);
    // ---- the mantle over the shoulders (Morrow's is spiked, with a tall collar) ----
    const mantle = mesh(cyl('mantle', 0.3, 0.5, 0.22, 18, true), M.robe, 0, LEG + 0.56, 0);
    const mantleHem = mesh(sharedGeo('wzMHem', () => new THREE.TorusGeometry(0.5, 0.028, 6, 22)), M.trim, 0, LEG + 0.45, 0);
    mantleHem.rotation.x = Math.PI / 2;
    this.pivot.add(mantle, mantleHem);
    if (owl) {
      // a mantle of feathers: two layers of soft flat feathers, pale tips over dark
      for (let row = 0; row < 2; row++) for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2 + row * 0.26, rr = 0.47 + row * 0.05;
        const f = mesh(sharedGeo('wzFeather', () => new THREE.SphereGeometry(0.11, 6, 5).translate(0, -0.1, 0)), row ? M.trim : M.dark, Math.sin(a) * rr, LEG + 0.5 - row * 0.08, Math.cos(a) * rr);
        f.scale.set(1, 1.5, 0.3); f.rotation.set(0.25, a, 0, 'YXZ');
        this.pivot.add(f);
      }
    }
    if (rival) {
      for (let i = 0; i < 9; i++) {
        const a = Math.PI * 0.2 + (i / 8) * Math.PI * 1.6; // round the back and sides
        const sp = mesh(sharedGeo('wzSpike', () => new THREE.ConeGeometry(0.07, 0.22, 4)), M.dark, Math.sin(a) * 0.5, LEG + 0.4, Math.cos(a) * 0.5);
        sp.rotation.set(Math.PI, 0, 0); sp.lookAt(0, LEG + 0.2, 0); sp.rotateX(-Math.PI / 2);
        this.pivot.add(sp);
      }
      const collar = mesh(sharedGeo('wzCollar', () => new THREE.CylinderGeometry(0.5, 0.34, 0.45, 16, 1, true, Math.PI * 0.6, Math.PI * 0.8)), M.robe, 0, LEG + 0.82, -0.02);
      this.pivot.add(collar);
    }
    // ---- the cape: hangs from the shoulders, sways when walking ----
    this.cape = joint(this.pivot, 0, LEG + 0.62, -0.06);
    const CT0 = Math.PI * 0.6, CTL = Math.PI * 0.8, CH = 0.68;
    this.cape.add(mesh(folded('cape', 0.42, 0.62, CH, 28, 7, 0.06, CT0, CTL), M.robe)); // to the knee: the steps show from behind
    if (rival) {
      // a ragged hem: torn points along the bottom
      for (let j = 0; j < 7; j++) {
        const an = CT0 + (CTL * (j + 0.5)) / 7, r = 0.62 * (1 + Math.sin(an * 7) * 0.06);
        const rag = mesh(sharedGeo('wzRag', () => new THREE.ConeGeometry(0.07, 0.16, 3).rotateX(Math.PI).translate(0, -0.08, 0)), M.robe, Math.sin(an) * r, -CH + 0.01, Math.cos(an) * r);
        rag.rotation.y = an; rag.scale.z = 0.3;
        this.cape.add(rag);
      }
    } else if (owl) {
      // flight feathers along the hem, pale over dark
      for (let j = 0; j < 9; j++) {
        const an = CT0 + (CTL * (j + 0.5)) / 9, r = 0.6 * (1 + Math.sin(an * 7) * 0.06);
        const fe = mesh(blade(0.2, 0.15, { curl: 0.05, cup: 0.2 }), M.dark, Math.sin(an) * r, -CH + 0.08, Math.cos(an) * r);
        fe.rotation.set(Math.PI, an + Math.PI, 0, 'YXZ');
        this.cape.add(fe);
      }
    } else {
      this.cape.add(mesh(foldRing('capeHem', 0.62, 0.022, 7, 0.06, CT0, CTL), M.trim, 0, -CH + 0.01, 0));
    }
    // the hood, folded down on the back
    const hood = mesh(sharedGeo('wzHood', () => new THREE.SphereGeometry(0.26, 14, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55)), M.robe, 0, -0.02, -0.42);
    hood.scale.set(1.15, 0.7, 0.55); hood.rotation.x = -0.35;
    const hoodIn = mesh(sharedGeo('wzHoodIn', () => new THREE.SphereGeometry(0.25, 14, 8, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55)), M.lining, 0, -0.02, -0.42);
    hoodIn.scale.copy(hood.scale); hoodIn.rotation.copy(hood.rotation);
    this.cape.add(hood, hoodIn);
    // ---- the hat: a brim and a bent cone in two parts with a band and a star at the tip ----
    this.hat = new THREE.Group();
    this.hat.position.set(0, LEG + 1.12, -0.02);
    this.hat.rotation.x = -0.12;
    // a soft brim that waves a little, with a darker underside
    const brim = mesh(sharedGeo('wzBrimW', () => displace(new THREE.CylinderGeometry(0.58, 0.61, 0.05, 32, 1, false), (v) => {
      const r = Math.hypot(v.x, v.z), an = Math.atan2(v.x, v.z);
      return v.set(v.x, v.y + (r > 0.4 ? Math.sin(an * 5 + 0.6) * 0.025 * (r - 0.4) / 0.2 : 0), v.z);
    })), M.hat, 0, 0, 0);
    const under = mesh(sharedGeo('wzBrimU', () => new THREE.RingGeometry(0.36, 0.56, 24).rotateX(Math.PI / 2)), M.hatD, 0, -0.027, 0);
    const cone = mesh(cyl('cone1', 0.24, 0.37, 0.5, 16), M.hat, 0, 0.27, 0);
    const tipJ = joint(this.hat, 0, 0.5, 0);
    tipJ.rotation.x = -0.45;
    const cone2 = mesh(sharedGeo('wz-cone2', () => new THREE.ConeGeometry(0.24, 0.5, 16).translate(0, 0.25, 0)), M.hat, 0, 0, 0);
    tipJ.add(cone2);
    const bandM = mesh(cyl('band', 0.375, 0.385, 0.1, 16), M.trim, 0, 0.08, 0);
    const tip = mesh(sharedGeo('wzTip', () => new THREE.IcosahedronGeometry(0.07, 0)), toon(band, { emissive: darken(band, 0.4) }), 0, 0.5, 0);
    tipJ.add(tip);
    // a crease ring where the cone bends, a patch with stitches, and a pin in the band
    const crease = mesh(sharedGeo('wzCrease', () => new THREE.TorusGeometry(0.245, 0.018, 5, 16)), M.hatD, 0, 0.51, 0);
    crease.rotation.x = Math.PI / 2 - 0.2;
    const patch = mesh(rbox(0.13, 0.11, 0.03, 0.012), M.hatD, -0.14, 0.33, 0.25);
    patch.rotation.set(-0.3, -0.5, 0.2);
    for (let j = 0; j < 3; j++) {
      const st = mesh(sharedGeo('wzStitchH', () => new THREE.BoxGeometry(0.008, 0.045, 0.01)), M.trim, -0.14 + (j - 1) * 0.04 * Math.cos(0.5), 0.33 + (j - 1) * 0.008, 0.27 + (j - 1) * 0.04 * Math.sin(0.5));
      st.rotation.set(-0.3, -0.5, 0.2 + 0.6);
      this.hat.add(st);
    }
    this.hat.add(brim, under, cone, bandM, crease, patch);
    if (rival) {
      // studs round Morrow's band
      for (let j = 0; j < 10; j++) {
        const an = (j / 10) * Math.PI * 2;
        const stud = mesh(sharedGeo('wzStud', () => new THREE.ConeGeometry(0.025, 0.05, 4).rotateX(Math.PI / 2)), toon(0xb8b0c8, { metal: 0.6, rough: 0.35 }), Math.sin(an) * 0.39, 0.08, Math.cos(an) * 0.39);
        stud.rotation.y = an;
        this.hat.add(stud);
      }
    } else if (!owl) {
      // a pin in the band: a small star in the god's colour
      const pin = mesh(sharedGeo('wzPin', () => new THREE.OctahedronGeometry(0.05, 0)), M.trim, 0.2, 0.09, 0.33);
      pin.scale.set(1, 1, 0.5); pin.rotation.y = 0.55;
      this.hat.add(pin);
    }
    if (owl) for (const s of [-1, 1]) {
      // feather tufts like an owl's ears
      const tuft = mesh(sharedGeo('wzTuft', () => new THREE.ConeGeometry(0.09, 0.42, 5).translate(0, 0.21, 0)), M.trim, s * 0.33, 0.05, 0.05);
      tuft.rotation.set(0.1, 0, -s * 0.6);
      this.hat.add(tuft);
    }
    this.parts = { brim, cone, cone2, band: bandM, tip };
    this.pivot.add(this.hat);
    if (owl) {
      // a book on a chain at the hip, and an ink pot with a quill on the other side
      const book = new THREE.Group();
      book.add(mesh(rbox(0.2, 0.26, 0.08, 0.015), toon(0x5a2c2a), 0, 0, 0), mesh(sharedGeo('wzPages', () => new THREE.BoxGeometry(0.18, 0.24, 0.06)), toon(0xf0e6c8), 0.015, 0, 0));
      book.add(mesh(sharedGeo('wzClaspB', () => new THREE.BoxGeometry(0.05, 0.04, 0.09)), toon(0xc9b37a, { metal: 0.6, rough: 0.4 }), 0.1, 0, 0));
      book.position.set(-0.42, waist - 0.22, 0.12); book.rotation.set(0.05, -1.3, 0.12);
      bake(this.pivot, book);
      const hookC = mesh(sharedGeo('wzBkChain', () => new THREE.TorusGeometry(0.06, 0.01, 4, 10, Math.PI)), toon(0xc9b37a, { metal: 0.6, rough: 0.4 }), -0.44, waist - 0.05, 0.12);
      hookC.rotation.set(0, -1.3, Math.PI);
      const pot = mesh(lumpy(0.07, 3, [1, 0.9, 1], 0.03, 10, 8), toon(0x1e2238, { metal: 0.2, rough: 0.3 }), 0.4, waist - 0.12, -0.1);
      const quillP = mesh(blade(0.26, 0.06, { curl: 0.08, cup: 0.1 }), M.trim, 0.42, waist - 0.07, -0.1);
      quillP.rotation.set(0, 0.6, -0.35);
      this.pivot.add(hookC, pot, quillP);
    } else {
      // three vials tucked into the belt at the right hip
      const vialG = toon(0xd8f0ff, { metal: 0.1, rough: 0.15 });
      for (let j = 0; j < 3; j++) {
        const an = -0.32 - j * 0.2, r = 0.47;
        const vial = new THREE.Group();
        vial.add(mesh(cyl('vial', 0.03, 0.03, 0.12, 7), vialG, 0, 0, 0), mesh(cyl('vialC', 0.02, 0.024, 0.035, 6), toon(0x8a6a4a), 0, 0.075, 0));
        vial.add(mesh(cyl('vialL', 0.032, 0.032, 0.06, 7), M.trim, 0, -0.025, 0));
        vial.position.set(Math.sin(an) * r, waist - 0.02, Math.cos(an) * r); vial.rotation.set(0.1, an, 0);
        bake(this.pivot, vial);
      }
    }
    // ---- arms: shoulder, bell sleeve, elbow, forearm, a glove ----
    const glove = toon(LEATHER);
    const arm = (s) => {
      const sh = joint(this.pivot, s * 0.42, LEG + 0.58, 0.02);
      sh.rotation.z = s * 0.32;
      const up = mesh(hang('upper', 0.085, 0.11, 0.26, 10), M.dark);
      const el = joint(sh, 0, -0.25, 0);
      // a bell sleeve: flared and open, lined, with a trim ring at the mouth
      const fore = mesh(folded('fore', 0.085, 0.15, 0.24, 14, 5, 0.08), M.robe);
      const foreIn = mesh(hang('foreIn', 0.08, 0.14, 0.23, 12, true), M.lining);
      const cuff = mesh(foldRing('cuff', 0.15, 0.018, 5, 0.08), M.trim, 0, -0.24, 0);
      const hand = joint(el, 0, -0.29, 0);
      // a gloved hand: a palm, four fingers curled round the staff, and a thumb over them
      const palm = mesh(sphere(0.07, 10, 8), glove);
      palm.scale.set(0.9, 1, 0.8);
      hand.add(palm);
      for (let f = 0; f < 4; f++) {
        const fg = mesh(sharedGeo('wzFinger', () => new THREE.CapsuleGeometry(0.022, 0.05, 2, 6)), glove, (f - 1.5) * 0.034 * -s, -0.055, 0.05);
        fg.rotation.x = 1.1;
        hand.add(fg);
      }
      const th = mesh(sharedGeo('wzThumb', () => new THREE.CapsuleGeometry(0.022, 0.045, 2, 6)), glove, s * 0.06, -0.01, 0.045);
      th.rotation.set(0.6, 0, s * 0.7);
      hand.add(th);
      el.add(fore, foreIn, cuff);
      sh.add(up);
      return { sh, el, hand };
    };
    this.armR = arm(-1); this.armL = arm(1);
    // the staff, in the right hand (its look: buildStaff; the player's changes with the staff worn)
    this.staff = joint(this.armR.hand, 0, 0, 0.02);
    this.orbMat = toon(orb, { emissive: darken(orb, 0.55) });
    this.staffLook = rival ? 'rival' : owl ? 'owl' : 'oak';
    this.buildStaff(this.staffLook);
    // a flask in the left hand, only while drinking
    this.flask = new THREE.Group();
    this.flask.add(mesh(sphere(0.08, 10, 8), toon(0xff8a6a, { emissive: 0xc04020, glow: 2 }), 0, -0.09, 0.06), mesh(cyl('neck', 0.025, 0.03, 0.08, 6), toon(0xe8e0d0), 0, 0.0, 0.06));
    this.flask.visible = false;
    this.armL.hand.add(this.flask);
    // ---- legs: a hip, a leg in dark hose, a boot with a cuff ----
    this.legs = [-1, 1].map((s) => {
      const hip = joint(this.group, s * 0.17, LEG + 0.02, 0);
      hip.add(mesh(hang('leg', 0.07, 0.065, LEG - 0.06, 8), M.hose));
      const boot = mesh(sphere(0.13), toon(LEATHER_D), 0, -LEG + 0.07, 0.04);
      boot.scale.set(0.95, 0.6, 1.4);
      // the toe curls up a little, a sole under it, a strap with a buckle across the foot, and a folded cuff
      const toe = mesh(sharedGeo('wzToe', () => new THREE.ConeGeometry(0.055, 0.13, 8).rotateX(Math.PI / 2 - 0.7)), toon(LEATHER_D), 0, -LEG + 0.07, 0.2);
      const sole = mesh(rbox(0.2, 0.03, 0.32, 0.012), toon(0x241912), 0, -LEG + 0.02, 0.05);
      const strap = mesh(sharedGeo('wzStrap', () => new THREE.TorusGeometry(0.105, 0.018, 4, 12)), toon(LEATHER), 0, -LEG + 0.09, 0.08);
      strap.scale.set(1, 0.75, 1); strap.rotation.x = 0.2;
      const bk = mesh(sharedGeo('wzBootBk', () => new THREE.BoxGeometry(0.045, 0.04, 0.015)), toon(0xc9b37a, { metal: 0.6, rough: 0.4 }), s * 0.05, -LEG + 0.15, 0.15);
      bk.rotation.set(-0.5, s * 0.4, 0);
      const cuffB = mesh(folded('bootCuff', 0.095, 0.12, 0.07, 12, 4, 0.08), toon(LEATHER), 0, -LEG + 0.27, 0);
      hip.add(mesh(cyl('bootShaft', 0.085, 0.09, 0.16, 10), toon(LEATHER_D), 0, -LEG + 0.13, 0));
      hip.add(boot, toe, sole, strap, bk, cuffB);
      return hip;
    });
    // the parts that change on their own stay apart; the rest is merged per joint, and only bigger parts cast shadows
    for (const o of [this.body, this.orb, this.parts.tip, this.charm]) o.userData.keep = true;
    this.group.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingSphere(); o.castShadow = o.geometry.boundingSphere.radius > 0.2; } });
    compact(this.group, { protect: Object.values(this.mats) });
    // the roll turns everything round the middle of the tucked body (spin), not round the feet
    this.spin = new THREE.Group();
    this.spin.position.y = SPIN_Y;
    const inner = new THREE.Group();
    inner.position.y = -SPIN_Y;
    for (const c of [...this.group.children]) inner.add(c);
    this.spin.add(inner);
    this.group.add(this.spin);
    this.hatRest = this.hat.rotation.x;
    this.t = 0; this.castT = 0; this.castDur = 0.3; this.hurtT = 0; this.rollT = 0; this.rollDur = 0.45; this.drinkT = 0;
    this.swing = null; this.guard = 0; this.guardK = 0; this.reelT = 0; this.reelK = 0; this.downT = 0; this.downK = 0; this.sprint = false; this.sprintK = 0; this.jolt = 0; this.parryT = 0;
    this.seated = false; this.sitK = 0; // resting by a shrine's fire: sitK eases to 1 (sitting down) and back (getting up)
    this.armZ = [this.armR.sh.rotation.z, this.armL.sh.rotation.z];
    this.bodyMat = this.body.material;
    this.rollLift = [this.measureRoll(false), this.measureRoll(true)];
    this.group.scale.setScalar(scale);
  }

  /** How far the spin joint must rise at each point of the roll so that no part goes below the feet (measured once
   * on the model's own vertices, so the hat, the staff and the boots all count). */
  measureRoll(back) {
    const box = new THREE.Box3(), n = ROLL_STEPS, lift = new Float32Array(n + 1);
    this.rollBack = back;
    for (let i = 0; i <= n; i++) {
      this.rollT = this.rollDur * (1 - i / n);
      this.update(0, 0);
      this.group.updateMatrixWorld(true);
      box.setFromObject(this.spin, true);
      lift[i] = Math.max(0, 0.03 - box.min.y);
    }
    this.rollT = 0; this.update(0, 0);
    // smooth it without ever going lower: the largest of each three, then the mean of three of those
    const m = lift.map((_, i) => Math.max(lift[Math.max(0, i - 1)], lift[i], lift[Math.min(n, i + 1)]));
    return m.map((_, i) => (m[Math.max(0, i - 1)] + m[i] + m[Math.min(n, i + 1)]) / 3);
  }

  /**
   * The staff's look, built into its own group under the hand's staff joint (this.orb and this.tails are in it).
   * oak: the wanderer's knotted staff with a claw head; rival: Morrow's crescent; owl: Quill's moon; stone: a heavy
   * staff with a stone block bound in iron; wand: a short willow wand in leaf with a little star of an orb; well: a
   * driftwood staff whose orb sits in a ring of water crystals.
   */
  buildStaff(look) {
    const M = this.mats, kit = new THREE.Group(), add = (...m) => kit.add(...m);
    this.staffKit = kit;
    this.staff.add(kit);
    const ribbons = (y, n = 2, len = 0.3) => {
      this.tails = joint(kit, 0, y, 0);
      for (let i = 0; i < n; i++) {
        const sx = n === 1 ? 0 : i * 2 - 1;
        const tl = mesh(sharedGeo(`wzTail${len}`, () => new THREE.PlaneGeometry(0.05, len, 1, 3).translate(0, -len / 2, 0)), M.ribbon, sx * 0.03, 0, 0.03);
        tl.rotation.set(0.15, 0, sx * 0.25);
        this.tails.add(tl);
      }
    };
    if (look === 'stone') {
      // a thick dark shaft with iron bands, and a rough block of stone bound on top with iron straps
      const wood = toon(darken(WOOD, 0.75), { flat: true }), iron = toon(0x5a5a62, { metal: 0.7, rough: 0.45 }), rock = toon(0xa8a090, { flat: true });
      add(mesh(sharedGeo('wzShaftStone', () => new THREE.CylinderGeometry(0.04, 0.05, 1.5, 7).translate(0, 0.18, 0)), wood));
      for (const y of [-0.4, 0.05, 0.6]) add(mesh(cyl('stoneBand', 0.056, 0.056, 0.06, 8), iron, 0, y, 0));
      const block = mesh(sharedGeo('wzStoneHead', () => displace(new THREE.BoxGeometry(0.4, 0.34, 0.34, 2, 2, 2), (v) => v.multiplyScalar(1 + 0.12 * Math.sin(v.x * 23 + v.y * 17) * Math.cos(v.z * 19)))), rock, 0, 1.04, 0);
      block.rotation.y = 0.4;
      add(block);
      for (const r of [0, Math.PI / 2]) { const st = mesh(sharedGeo('wzStoneStrap', () => new THREE.TorusGeometry(0.23, 0.02, 4, 12)), iron, 0, 1.04, 0); st.rotation.set(0, r + 0.4, 0); st.rotation.x = Math.PI / 2 * (r ? 0 : 1); add(st); }
      add(mesh(cyl('stoneNeck', 0.07, 0.05, 0.14, 8), iron, 0, 0.88, 0));
      this.orb = mesh(sphere(0.07, 12, 8), this.orbMat, 0, 1.06, 0.18);
      ribbons(0.82, 1, 0.22);
    } else if (look === 'beak') {
      // very long, of driftwood wound with reed, and at its end a heron's beak, a little open, with the orb behind it
      const wood = toon(0x9a8a70, { flat: true }), horn = toon(0xe0a24a, { rough: 0.5 }), reed = toon(0x7d9a48, { flat: true }), plume = toon(0x30384c, { flat: true });
      add(mesh(sharedGeo('wzShaftBeak', () => new THREE.CylinderGeometry(0.026, 0.038, 1.95, 7).translate(0, 0.36, 0)), wood));
      for (const y of [-0.35, 0.1, 0.62, 1.1]) add(mesh(cyl('beakBand', 0.046, 0.046, 0.07, 8), reed, 0, y, 0));
      for (const k of [-1, 1]) { const b = mesh(sharedGeo('wzBeak', () => new THREE.ConeGeometry(0.05, 0.62, 6).translate(0, 0.31, 0)), horn, 0, 1.36, k * 0.025); b.rotation.x = k * 0.09; add(b); }
      for (let i = 0; i < 3; i++) { const p = mesh(sharedGeo('wzPlume', () => new THREE.ConeGeometry(0.022, 0.42, 4).translate(0, 0.2, 0)), plume, 0, 1.3, -0.05); p.rotation.set(-1.9 - i * 0.22, 0, (i - 1) * 0.3); add(p); }
      this.orb = mesh(sphere(0.065, 12, 8), this.orbMat, 0, 1.34, 0);
      ribbons(1.2, 2, 0.26);
    } else if (look === 'wand') {
      // short and slim, pale willow, a few leaves, a little star of an orb
      const wood = toon(0xc8b48a, { flat: true }), leaf = toon(0x8cc070, { flat: true });
      add(mesh(sharedGeo('wzShaftWand', () => new THREE.CylinderGeometry(0.018, 0.028, 1.0, 6).translate(0, 0.12, 0)), wood));
      add(mesh(cyl('wandGrip', 0.034, 0.034, 0.16, 8), M.trim, 0, 0.0, 0));
      for (let i = 0; i < 4; i++) {
        const a = i * 1.9, l = mesh(sharedGeo('wzLeaf', () => new THREE.SphereGeometry(0.05, 6, 4).scale(0.45, 1, 0.15)), leaf, Math.sin(a) * 0.04, 0.38 + i * 0.07, Math.cos(a) * 0.04);
        l.rotation.set(Math.cos(a) * 0.7, a, -Math.sin(a) * 0.7);
        add(l);
      }
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2, p = mesh(sharedGeo('wzStarPt', () => new THREE.ConeGeometry(0.018, 0.08, 4)), M.trim, Math.sin(a) * 0.08, 0.7 + Math.cos(a) * 0.08, 0);
        p.rotation.z = -a;
        add(p);
      }
      this.orb = mesh(sphere(0.06, 12, 8), this.orbMat, 0, 0.7, 0);
      ribbons(0.6, 2, 0.24);
    } else if (look === 'well') {
      // a pale driftwood shaft, an open ring at the top holding the orb, and three water crystals round it
      const wood = toon(0x9a8a76, { flat: true }), crystal = toon(0x8ae8ff, { emissive: 0x2a8aa8, rough: 0.2, metal: 0.1 }), silver = toon(0xc8d4dc, { metal: 0.6, rough: 0.35 });
      add(mesh(sharedGeo('wzShaftWell', () => displace(new THREE.CylinderGeometry(0.028, 0.04, 1.55, 6, 6).translate(0, 0.2, 0), (v) => v.set(v.x + Math.sin(v.y * 6) * 0.012, v.y, v.z + Math.cos(v.y * 5) * 0.01))), wood));
      add(mesh(cyl('wellWrap', 0.045, 0.045, 0.12, 8), silver, 0, 0.02, 0));
      const ring = mesh(sharedGeo('wzWellRing', () => new THREE.TorusGeometry(0.17, 0.022, 6, 18)), silver, 0, 1.15, 0);
      add(ring);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + 0.5, c = mesh(sharedGeo('wzCrystal', () => new THREE.OctahedronGeometry(0.06, 0).scale(0.7, 1.8, 0.7)), crystal, Math.sin(a) * 0.17, 1.15 + Math.cos(a) * 0.17, 0);
        c.rotation.z = -a;
        add(c);
      }
      this.orb = mesh(sphere(0.1, 14, 10), this.orbMat, 0, 1.15, 0);
      ribbons(0.92);
    } else {
      // the knotted shaft (the wanderer's staff, Morrow's and Quill's)
      add(mesh(sharedGeo('wzShaft', () => new THREE.CylinderGeometry(0.03, 0.04, 1.55, 6).translate(0, 0.2, 0)), toon(WOOD, { flat: true })));
      for (const y of [-0.25, 0.3, 0.7]) add(mesh(sphere(0.045, 6, 5), toon(darken(WOOD, 0.8), { flat: true }), 0.005, y, 0));
      add(mesh(cyl('wrap', 0.046, 0.046, 0.14, 8), M.trim, 0, 0.02, 0));
      add(mesh(sharedGeo('wzSpiral', () => {
        const pts = [];
        for (let i = 0; i <= 40; i++) { const t = i / 40, an = t * Math.PI * 7; pts.push(new THREE.Vector3(Math.sin(an) * 0.043, 0.38 + t * 0.5, Math.cos(an) * 0.043)); }
        return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.011, 4);
      }), M.trim));
      ribbons(0.9);
      this.orb = mesh(sphere(0.12, 14, 10), this.orbMat, 0, 1.12, 0);
      if (look === 'owl') {
        // the moon: a pale halo round the orb, and a small crescent above
        const halo = mesh(sharedGeo('wzHalo', () => new THREE.TorusGeometry(0.2, 0.02, 5, 20)), toon(0xd8e0f0, { metal: 0.5, rough: 0.35 }), 0, 1.12, 0);
        const cres = mesh(sharedGeo('wzMoon', () => new THREE.TorusGeometry(0.2, 0.035, 6, 16, Math.PI * 1.3)), toon(0xd8e0f0, { metal: 0.5, rough: 0.4 }), 0, 1.42, 0);
        cres.scale.setScalar(0.5); cres.rotation.z = Math.PI * 0.35;
        add(halo, cres);
      } else if (look === 'rival') {
        const moon = mesh(sharedGeo('wzMoon', () => new THREE.TorusGeometry(0.2, 0.035, 6, 16, Math.PI * 1.3)), toon(0xb8b0c8, { metal: 0.5, rough: 0.4 }), 0, 1.12, 0);
        moon.rotation.z = -Math.PI * 0.15 - Math.PI / 2 + Math.PI;
        add(moon);
      } else {
        for (let i = 0; i < 3; i++) {
          const a = (i / 3) * Math.PI * 2;
          const prong = mesh(sharedGeo('wzProng', () => new THREE.ConeGeometry(0.025, 0.24, 4)), toon(WOOD, { flat: true }), Math.sin(a) * 0.1, 1.06, Math.cos(a) * 0.1);
          prong.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
          add(prong);
        }
      }
    }
    add(this.orb);
    this.orb.userData.keep = true;
  }

  /** Change the staff in the hand (gear): the old one goes, the new one is merged like the rest, and the roll is
   * measured again (a longer or shorter staff changes how high the ball must ride). */
  setStaff(look) {
    if (look === this.staffLook) return;
    this.staffLook = look;
    this.staff.remove(this.staffKit);
    this.staffKit.traverse((o) => { if (o.isMesh && !o.geometry.userData?.shared) o.geometry.dispose?.(); });
    this.buildStaff(look);
    this.staffKit.traverse((o) => { if (o.isMesh) { o.geometry.computeBoundingSphere(); o.castShadow = o.geometry.boundingSphere.radius > 0.2; } });
    compact(this.staffKit, { protect: Object.values(this.mats) });
    // measure the roll again in a plain pose (not sitting, not mid-blow), then put the pose back
    const keys = ['seated', 'sitK', 'swing', 'guard', 'guardK', 'castT', 'drinkT', 'downT', 'downK', 'reelT', 'reelK', 'jolt', 'parryT', 'hurtT', 'kneel', 'rollBack', 'sprintK'];
    const was = Object.fromEntries(keys.map((k) => [k, this[k]]));
    Object.assign(this, { seated: false, sitK: 0, swing: null, guard: 0, guardK: 0, castT: 0, drinkT: 0, downT: 0, downK: 0, reelT: 0, reelK: 0, jolt: 0, parryT: 0, hurtT: 0, kneel: false, sprintK: 0 });
    const G = this.group, pos = G.position.clone(), rot = G.rotation.clone(), scale = G.scale.x;
    G.position.set(0, 0, 0); G.rotation.set(0, 0, 0); G.scale.setScalar(1); // (measured at the origin, as when made)
    this.rollLift = null;
    this.rollLift = [this.measureRoll(false), this.measureRoll(true)];
    G.position.copy(pos); G.rotation.copy(rot); G.scale.setScalar(scale);
    Object.assign(this, was);
    this.update(0, 0);
  }

  /** The golden band of a later night seen through (Soulspire's night.js): gold round the hat, with a star for each. */
  goldBand(n) {
    if (this.bandN === n) return;
    this.bandN = n;
    if (this.bandG) this.hat.remove(this.bandG);
    const g = this.bandG = new THREE.Group(), gold = toon(0xffd24a, { metal: 0.7, rough: 0.25, emissive: 0x7a4a00, glow: 0.7 }), star = toon(0xfff2b0, { emissive: 0xffd060, glow: 2 });
    g.add(mesh(sharedGeo('wzGold', () => new THREE.CylinderGeometry(0.382, 0.398, 0.075, 20)), gold, 0, 0.08, 0));
    for (const y of [0.045, 0.118]) { const r = mesh(sharedGeo(`wzGoldR${y}`, () => new THREE.TorusGeometry(y > 0.1 ? 0.382 : 0.4, 0.014, 5, 24).rotateX(Math.PI / 2)), gold, 0, y, 0); g.add(r); }
    // (at the back, where you see them as you walk, and in front)
    for (const side of [0, Math.PI]) for (let i = 0; i < n; i++) { const a = side + (i - (n - 1) / 2) * 0.36, s = mesh(sharedGeo('wzGoldS', () => new THREE.OctahedronGeometry(0.055, 0)), star, Math.sin(a) * 0.41, 0.085, Math.cos(a) * 0.41); s.scale.set(1, 1.3, 0.6); s.rotation.y = a; g.add(s); }
    this.hat.add(g);
  }

  setOutfit({ hat, band, cape, orb }) {
    const P = this.parts, M = this.mats;
    M.hat.color.setHex(hat);
    M.hatD.color.setHex(darken(hat, 0.7));
    M.trim.color.setHex(band);
    M.ribbon.color.setHex(band);
    M.robe.color.setHex(cape);
    for (const k of ['dark', 'lining']) M[k].color.setHex(darken(cape, 0.55));
    M.hose.color.setHex(darken(cape, 0.4));
    P.tip.material = toon(band, { emissive: darken(band, 0.4) });
    this.orbMat = toon(orb, { emissive: darken(orb, 0.55) });
    this.orb.material = this.orbMat;
    this.charmMat = toon(orb, { emissive: darken(orb, 0.6), glow: 2 });
    this.charm.material = this.charmMat;
  }

  /** A spell: the staff thrust forward and the free hand out, held for d seconds. */
  cast(d = 0.3) { this.castT = d; this.castDur = d; }
  /** A parry: the staff snaps up and out (the attacker's blow knocked aside). */
  parried() { this.parryT = 0.3; }
  /** A blow taken on the guard: the staff jolts back. */
  blockHit() { this.jolt = 0.18; }
  hurt() { this.hurtT = 0.3; }
  /** A roll of d seconds: forward, or backward (back) when you roll away without a direction. */
  roll(d = 0.45, back = false) { this.rollT = d; this.rollDur = d; this.rollBack = back; this.seated = false; this.sitK = 0; }
  drink(d = 1) { this.drinkT = d; }

  update(dt, speed) {
    this.t += dt * (2 + speed * 2.2);
    const step = Math.min(1, speed / 3), sw = Math.sin(this.t * 2), A = this.armR, L = this.armL;
    const breathe = Math.sin(this.t * 0.9) * 0.02;
    this.pivot.position.y = Math.abs(sw) * 0.06 * step + breathe * 0.5;
    this.pivot.rotation.z = sw * 0.04 * step;
    // walking: the legs step, the free arm swings against them, the robe and the cape sway
    this.legs[0].rotation.x = sw * 0.75 * step; this.legs[1].rotation.x = -sw * 0.75 * step;
    this.robe.rotation.x = -step * 0.12; this.robe.rotation.z = sw * 0.05 * step;
    this.cape.rotation.x = 0.08 + step * 0.45 + Math.sin(this.t * 3) * 0.05;
    // rest: the staff stands beside you (right forearm forward); the left arm hangs
    let rS = -0.35, rE = -0.75, lS = -sw * 0.55 * step + breathe, lE = -0.25 - step * 0.2;
    this.staff.rotation.x = -rS - rE; // the staff stays upright
    // cast: the staff thrusts forward and the left hand pushes out; the orb flares
    this.castT = Math.max(0, this.castT - dt);
    if (this.castT > 0) {
      const k = Math.min(1, (this.castDur - this.castT) / 0.1, this.castT / 0.12);
      rS = -0.35 - k * 1.25; rE = -0.75 + k * 0.6; lS = -k * 1.35; lE = -k * 0.2;
      this.staff.rotation.x = -rS - rE - k * 0.9;
    }
    this.orb.scale.setScalar(1 + (this.castT > 0 ? 0.6 : 0.08 * Math.sin(this.t * 3)));
    // drinking: the left hand brings a flask to the face
    this.drinkT = Math.max(0, this.drinkT - dt);
    this.flask.visible = this.drinkT > 0;
    if (this.drinkT > 0) { lS = -2.3; lE = -1.6; }
    // staff blows, the guard, a flinch or a stagger, a fall (blended from the pose so far)
    let rZ = 0, lZ = 0, sx = null, sZ = 0, tw = 0, ln = 0;
    this.guardK += ((this.guard ? 1 : 0) - this.guardK) * Math.min(1, dt * 18);
    const SW = this.swing && !(this.rollT > 0) ? this.swing : null;
    if (SW) {
      const P = SWING[SW.kind] || SWING.l1;
      let a, b, k;
      if (SW.phase === 'wind') { a = N; b = P.w; k = ease(Math.min(1, SW.k)); }
      else if (SW.phase === 'act') { a = P.w; b = P.s; k = 1 - (1 - SW.k) ** 2; }
      else { a = P.s; b = N; k = ease(Math.max(0, (SW.k - 0.25) / 0.75)); } // (it holds a moment at the end of the blow)
      const g = (key) => a[key] + (b[key] - a[key]) * k, shiver = SW.charge ? Math.sin(this.t * 55) * 0.04 * SW.charge : 0;
      rS = g('rS') + shiver; rE = g('rE'); rZ = g('rZ'); lS = g('lS'); lE = g('lE'); lZ = g('lZ'); sx = g('sx'); sZ = g('sz'); tw = g('tw'); ln = g('ln');
    } else if (this.guardK > 0.01) {
      const k = this.guardK, G = GUARD_POSE, j = this.jolt > 0 ? Math.sin((this.jolt / 0.18) * Math.PI) * 0.3 : 0;
      rS += (G.rS - rS) * k + j; rE += (G.rE - rE) * k; lS += (G.lS - lS) * k + j; lE += (G.lE - lE) * k;
      rZ = G.rZ * k; lZ = G.lZ * k; sx = G.sx * k; sZ = G.sz * k; ln = G.ln * k - j * 0.3;
    }
    this.jolt = Math.max(0, this.jolt - dt);
    if (this.parryT > 0) {
      // the parry: the guard snaps up and out
      this.parryT = Math.max(0, this.parryT - dt);
      const k = Math.sin((this.parryT / 0.3) * Math.PI);
      rS = -2.2 * k + rS * (1 - k); rZ = -0.8 * k; sx = -0.5 * k + (sx ?? 0) * (1 - k); sZ *= 1 - k; tw = -0.4 * k; ln = -0.15 * k;
    }
    this.reelK += ((this.reelT > 0 ? 1 : 0) - this.reelK) * Math.min(1, dt * 14);
    if (this.reelK > 0.01) {
      // reeling back: the arms thrown out, the body leaning back, a wobble
      const k = this.reelK, wob = Math.sin(this.t * 9) * 0.12;
      rS += (-0.9 - rS) * k; lS += (-0.9 - lS) * k; rZ += (-0.6 - rZ) * k; lZ += (0.6 - lZ) * k; ln += (-0.35 - ln) * k; tw += wob * k;
    }
    this.sprintK += ((this.sprint ? 1 : 0) - this.sprintK) * Math.min(1, dt * 8);
    if (this.sprintK > 0.01 && !SW) { ln += 0.28 * this.sprintK; rS += 0.25 * this.sprintK; }
    if (sx !== null) this.staff.rotation.x = -rS - rE + sx;
    // roll: a dive into a tucked forward somersault round the middle of the body, and up again. Knees to the chest,
    // arms round the knees with the staff along the body, the hat held flat against the back; the ball squashes a
    // little, and the spin joint rises just enough that nothing dips below the feet (rollLift, measured on the model).
    const S = this.spin;
    this.hat.rotation.x = this.hatRest;
    if (this.rollT > 0) {
      this.rollT = Math.max(0, this.rollT - dt);
      const k = 1 - this.rollT / this.rollDur, tuck = Math.sin(Math.min(1, k * 1.25) * Math.PI) ** 0.6;
      S.rotation.x = (this.rollBack ? -1 : 1) * ease(k) * Math.PI * 2;
      S.scale.set(1, 1 - 0.26 * tuck, 1 + 0.08 * tuck);
      this.pivot.position.y = -0.1 * tuck;
      this.pivot.rotation.x = 0.5 * tuck; // the head down towards the knees
      for (const l of this.legs) l.rotation.x = -1.9 * tuck;
      rS = -0.35 - 0.85 * tuck; rE = -0.75 - 0.6 * tuck; lS = -1.3 * tuck; lE = -1.4 * tuck;
      this.staff.rotation.x = -rS - rE - 1.3 * tuck; // along the body, not sticking out
      rZ = 0; lZ = 0; sZ = 0;
      this.hat.rotation.x = this.hatRest - 1.7 * tuck;
      const f = k * ROLL_STEPS, i = Math.min(ROLL_STEPS - 1, Math.floor(f));
      const L = this.rollLift && this.rollLift[this.rollBack ? 1 : 0];
      S.position.y = SPIN_Y + (L ? L[i] + (L[i + 1] - L[i]) * (f - i) : 0);
    } else {
      S.rotation.x = 0; S.scale.set(1, 1, 1); S.position.y = SPIN_Y;
    }
    // knocked down: over onto the back (round the middle of the body, lowered to the ground), then up again
    this.downK += ((this.downT > 0 ? Math.min(1, this.downT * 1.6) : 0) - this.downK) * Math.min(1, dt * 12);
    if (this.downK > 0.01 && !(this.rollT > 0)) {
      const k = ease(Math.min(1, this.downK));
      S.rotation.x = -1.35 * k; S.position.y = SPIN_Y - 0.5 * k;
      for (const l of this.legs) l.rotation.x = -0.6 * k;
      lS = -1.6 * k + lS * (1 - k); rS = -1.2 * k + rS * (1 - k);
    }
    if (this.rollT > 0) {
      // (posed above)
    } else if (this.kneel) {
      // kneeling: down on one knee, leaning on the staff, head bowed
      this.pivot.rotation.x = 0.35; this.pivot.position.y -= 0.16;
      this.legs[0].rotation.x = -1.35; this.legs[1].rotation.x = 0.5;
      rS = -0.7; rE = -0.3; lS = -0.4; lE = -0.9;
      this.staff.rotation.x = -rS - rE - 0.35;
    } else this.pivot.rotation.x = step * 0.08 + ln;
    this.pivot.rotation.y = this.rollT > 0 || this.kneel ? 0 : tw;
    // seated by the fire: down on the ground with the legs out in front (heels down, toes up) and a little apart, the
    // robe pooled round you and the cape spread behind; the staff laid on the ground at your right side (the right
    // hand resting on it) and the left hand held out to the fire; the eyes half closed. sitK blends it in and out.
    this.sitK += ((this.seated && !(this.rollT > 0) ? 1 : 0) - this.sitK) * Math.min(1, dt * (this.seated ? 3.2 : 6));
    const sk = this.rollT > 0 ? 0 : ease(Math.min(1, Math.max(0, this.sitK)));
    const mix = (a, b) => a + (b - a) * sk;
    let sz = [0, 0], staffZ = 0, staffX = this.staff.rotation.x;
    if (sk > 0.001) {
      S.position.y = SPIN_Y - SIT_DROP * sk;
      this.pivot.position.y = mix(this.pivot.position.y, breathe * 0.6);
      this.pivot.rotation.x = mix(this.pivot.rotation.x, 0.1 + breathe);
      this.pivot.rotation.z *= 1 - sk;
      this.legs.forEach((l, i) => { l.rotation.x = mix(l.rotation.x, -1.8); sz[i] = (i ? 1 : -1) * 0.34 * sk; });
      this.robe.rotation.x = mix(this.robe.rotation.x, -0.42); // the front lifts over the legs
      this.cape.rotation.x = mix(this.cape.rotation.x, 0.24); // (its hem on the ground behind)
      rS = mix(rS, 0.05); rE = mix(rE, -0.1);
      lS = mix(lS, -1.25 + breathe * 2); lE = mix(lE, -0.3);
      staffX = mix(-rS - rE, -rS - rE + Math.PI / 2 - 0.1); // lying forward along the ground
      staffZ = 0.8 * sk; // (angled out to the side, not into the fire)
    }
    this.legs[0].rotation.z = sz[0]; this.legs[1].rotation.z = sz[1];
    for (const l of this.legs) l.position.z = 0.2 * sk; // the hips come forward: the boots stick out from under the robe
    this.robe.scale.set(1 + 0.06 * sk, 1 - 0.42 * sk, 1 + 0.06 * sk); // gathered up (the boots show)
    if (sk > 0.001) this.staff.rotation.x = staffX;
    this.staff.rotation.z = staffZ + sZ * (1 - sk);
    A.sh.rotation.z = this.armZ[0] + 0.1 * sk + rZ; L.sh.rotation.z = this.armZ[1] - 0.3 * sk + lZ;
    A.sh.rotation.x = rS; A.el.rotation.x = rE; L.sh.rotation.x = lS; L.el.rotation.x = lE;
    // a blink every few seconds; the staff's ribbons trail behind when walking and flutter
    this.blinkT = (this.blinkT ?? 2 + Math.random() * 2) - dt;
    if (this.blinkT < -0.14) this.blinkT = 2.5 + Math.random() * 2.5;
    this.eyeBalls.scale.y = this.blinkT < 0 ? 0.12 : 1 - 0.45 * sk; // (half closed by the fire)
    this.tails.rotation.x = 0.25 * step + Math.sin(this.t * 4.3) * 0.12;
    this.tails.rotation.z = Math.sin(this.t * 3.1) * 0.15;
    // hurt: a quick white blink
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.body.material = this.hurtT > 0 && Math.floor(this.hurtT * 20) % 2 === 0 ? toon(0xffffff) : this.bodyMat;
  }
}
