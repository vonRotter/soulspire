import * as THREE from 'three';
import { COLORS, toon, sharedGeo, compact } from './palette.js';

// The bean from Couch Party Island (core/character.js there), dressed as a wizard. The bean is the torso and the face
// (the island profile's colour shows there); the wizard has jointed arms and legs, a layered robe, a mantle, a belt
// with pouches, a cape, a pointed hat, and a staff held in the right hand. group sits at the feet; front faces +z.
// update(dt, speed) walks; cast(), hurt(), roll(d), drink(d), and kneel (a flag) pose the limbs.

const BODY_R = 0.42, BODY_LEN = 0.36, LEG = 0.34;
export const BEAN_H = BODY_LEN + BODY_R * 2 + LEG;
const BODY_Y = LEG + (BODY_LEN + BODY_R * 2) / 2; // the bean's middle
const SPIN_Y = 0.95; // the roll turns round this height: the middle of the body when tucked into a ball (knees up, hat flat)
const ROLL_STEPS = 24;
/** 0 to 1 with a slow start and end: the turn of a roll (most of it in the middle, where you are tucked). */
const ease = (k) => k * k * (3 - 2 * k);
const sphere = (r, w = 16, h = 12) => sharedGeo(`sph${r}|${w}|${h}`, () => new THREE.SphereGeometry(r, w, h));
const cyl = (key, a, b, h, s = 12, open = false) => sharedGeo(`wz-${key}`, () => new THREE.CylinderGeometry(a, b, h, s, 1, open));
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
    this.mats = { robe: own(cape, { side: THREE.DoubleSide }), dark: own(darken(cape, 0.55)), lining: own(darken(cape, 0.55), { side: THREE.BackSide }), trim: own(band, { metal: 0.3, rough: 0.5 }), hat: own(hat), hose: own(darken(cape, 0.4)) };
    const M = this.mats;
    // ---- the bean: torso and face ----
    this.body = mesh(sharedGeo('beanBody', () => new THREE.CapsuleGeometry(BODY_R, BODY_LEN, 8, 18)), toon(color), 0, BODY_Y, 0);
    this.pivot.add(this.body);
    this.eyes = new THREE.Group();
    for (const s of [-1, 1]) {
      const white = mesh(sphere(0.13), toon(COLORS.white), s * 0.15, 0, 0);
      white.scale.set(1, 1.15, 0.6);
      this.eyes.add(white, mesh(sphere(0.07), toon(COLORS.ink), s * 0.15, -0.01, 0.07), mesh(sphere(0.025, 8, 6), toon(COLORS.white), s * 0.15 + 0.025, 0.03, 0.12));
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
    const skirt = mesh(hang('skirt', 0.43, 0.49, RL, 18, true), M.robe);
    const lining = mesh(hang('lining', 0.42, 0.48, RL - 0.01, 18, true), M.lining);
    const hem = mesh(sharedGeo('wzHem', () => new THREE.TorusGeometry(0.49, 0.03, 6, 24)), M.trim, 0, -(RL - 0.01), 0);
    hem.rotation.x = Math.PI / 2;
    const panel = mesh(sharedGeo('wzPanel', () => new THREE.BoxGeometry(0.16, RL - 0.04, 0.03).translate(0, -(RL - 0.04) / 2, 0)), M.trim, 0, -0.02, 0.47);
    panel.rotation.x = -0.2;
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
    this.cape.add(mesh(hang('cape', 0.42, 0.62, 0.68, 16, true, Math.PI * 0.6, Math.PI * 0.8), M.robe)); // to the knee: the steps show from behind
    // ---- the hat: a brim and a bent cone in two parts with a band and a star at the tip ----
    this.hat = new THREE.Group();
    this.hat.position.set(0, LEG + 1.12, -0.02);
    this.hat.rotation.x = -0.12;
    const brim = mesh(cyl('brim', 0.58, 0.6, 0.06, 20), M.hat, 0, 0, 0);
    const cone = mesh(cyl('cone1', 0.24, 0.37, 0.5, 16), M.hat, 0, 0.27, 0);
    const tipJ = joint(this.hat, 0, 0.5, 0);
    tipJ.rotation.x = -0.45;
    const cone2 = mesh(sharedGeo('wz-cone2', () => new THREE.ConeGeometry(0.24, 0.5, 16).translate(0, 0.25, 0)), M.hat, 0, 0, 0);
    tipJ.add(cone2);
    const bandM = mesh(cyl('band', 0.375, 0.385, 0.1, 16), M.trim, 0, 0.08, 0);
    const tip = mesh(sharedGeo('wzTip', () => new THREE.IcosahedronGeometry(0.07, 0)), toon(band, { emissive: darken(band, 0.4) }), 0, 0.5, 0);
    tipJ.add(tip);
    this.hat.add(brim, cone, bandM);
    if (owl) for (const s of [-1, 1]) {
      // feather tufts like an owl's ears
      const tuft = mesh(sharedGeo('wzTuft', () => new THREE.ConeGeometry(0.09, 0.42, 5).translate(0, 0.21, 0)), M.trim, s * 0.33, 0.05, 0.05);
      tuft.rotation.set(0.1, 0, -s * 0.6);
      this.hat.add(tuft);
    }
    this.parts = { brim, cone, cone2, band: bandM, tip };
    this.pivot.add(this.hat);
    // ---- arms: shoulder, sleeve, elbow, cuffed forearm, a glove ----
    const glove = toon(LEATHER);
    const arm = (s) => {
      const sh = joint(this.pivot, s * 0.42, LEG + 0.58, 0.02);
      sh.rotation.z = s * 0.32;
      const up = mesh(hang('upper', 0.085, 0.11, 0.26, 10), M.dark);
      const el = joint(sh, 0, -0.25, 0);
      const fore = mesh(hang('fore', 0.085, 0.105, 0.22, 10), M.robe);
      const cuff = mesh(sharedGeo('wzCuff', () => new THREE.TorusGeometry(0.105, 0.02, 5, 14)), M.trim, 0, -0.2, 0);
      cuff.rotation.x = Math.PI / 2;
      const hand = joint(el, 0, -0.26, 0);
      hand.add(mesh(sphere(0.075, 10, 8), glove));
      el.add(fore, cuff);
      sh.add(up);
      return { sh, el, hand };
    };
    this.armR = arm(-1); this.armL = arm(1);
    // the staff, in the right hand: a knotted shaft, a claw head round the orb (Morrow's: a crescent)
    this.staff = joint(this.armR.hand, 0, 0, 0.02);
    const shaft = mesh(sharedGeo('wzShaft', () => new THREE.CylinderGeometry(0.03, 0.04, 1.55, 6).translate(0, 0.2, 0)), toon(WOOD, { flat: true }));
    this.staff.add(shaft);
    for (const y of [-0.25, 0.3, 0.7]) this.staff.add(mesh(sphere(0.045, 6, 5), toon(darken(WOOD, 0.8), { flat: true }), 0.005, y, 0));
    this.staff.add(mesh(cyl('wrap', 0.046, 0.046, 0.14, 8), M.trim, 0, 0.02, 0));
    this.orbMat = toon(orb, { emissive: darken(orb, 0.55) });
    this.orb = mesh(sphere(0.12, 14, 10), this.orbMat, 0, 1.12, 0);
    this.staff.add(this.orb);
    if (owl) {
      // the moon: a pale halo round the orb, and a small crescent above
      const halo = mesh(sharedGeo('wzHalo', () => new THREE.TorusGeometry(0.2, 0.02, 5, 20)), toon(0xd8e0f0, { metal: 0.5, rough: 0.35 }), 0, 1.12, 0);
      const cres = mesh(sharedGeo('wzMoon', () => new THREE.TorusGeometry(0.2, 0.035, 6, 16, Math.PI * 1.3)), toon(0xd8e0f0, { metal: 0.5, rough: 0.4 }), 0, 1.42, 0);
      cres.scale.setScalar(0.5); cres.rotation.z = Math.PI * 0.35;
      this.staff.add(halo, cres);
    } else if (rival) {
      const moon = mesh(sharedGeo('wzMoon', () => new THREE.TorusGeometry(0.2, 0.035, 6, 16, Math.PI * 1.3)), toon(0xb8b0c8, { metal: 0.5, rough: 0.4 }), 0, 1.12, 0);
      moon.rotation.z = -Math.PI * 0.15 - Math.PI / 2 + Math.PI;
      this.staff.add(moon);
    } else {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        const prong = mesh(sharedGeo('wzProng', () => new THREE.ConeGeometry(0.025, 0.24, 4)), toon(WOOD, { flat: true }), Math.sin(a) * 0.1, 1.06, Math.cos(a) * 0.1);
        prong.rotation.set(Math.cos(a) * 0.5, 0, -Math.sin(a) * 0.5);
        this.staff.add(prong);
      }
    }
    // a flask in the left hand, only while drinking
    this.flask = new THREE.Group();
    this.flask.add(mesh(sphere(0.08, 10, 8), toon(0xff8a6a, { emissive: 0xc04020, glow: 2 }), 0, -0.02, 0.05), mesh(cyl('neck', 0.025, 0.03, 0.08, 6), toon(0xe8e0d0), 0, 0.07, 0.05));
    this.flask.visible = false;
    this.armL.hand.add(this.flask);
    // ---- legs: a hip, a leg in dark hose, a boot with a cuff ----
    this.legs = [-1, 1].map((s) => {
      const hip = joint(this.group, s * 0.17, LEG + 0.02, 0);
      hip.add(mesh(hang('leg', 0.07, 0.065, LEG - 0.06, 8), M.hose));
      const boot = mesh(sphere(0.13), toon(LEATHER_D), 0, -LEG + 0.07, 0.04);
      boot.scale.set(0.95, 0.6, 1.4);
      const cuffB = mesh(cyl('bootCuff', 0.095, 0.1, 0.06, 10), toon(LEATHER), 0, -LEG + 0.22, 0);
      hip.add(mesh(cyl('bootShaft', 0.085, 0.09, 0.16, 10), toon(LEATHER_D), 0, -LEG + 0.13, 0));
      hip.add(boot, cuffB);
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
    this.t = 0; this.castT = 0; this.hurtT = 0; this.rollT = 0; this.rollDur = 0.45; this.drinkT = 0;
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

  setOutfit({ hat, band, cape, orb }) {
    const P = this.parts, M = this.mats;
    M.hat.color.setHex(hat);
    M.trim.color.setHex(band);
    M.robe.color.setHex(cape);
    for (const k of ['dark', 'lining']) M[k].color.setHex(darken(cape, 0.55));
    M.hose.color.setHex(darken(cape, 0.4));
    P.tip.material = toon(band, { emissive: darken(band, 0.4) });
    this.orbMat = toon(orb, { emissive: darken(orb, 0.55) });
    this.orb.material = this.orbMat;
    this.charmMat = toon(orb, { emissive: darken(orb, 0.6), glow: 2 });
    this.charm.material = this.charmMat;
  }

  cast() { this.castT = 0.3; }
  hurt() { this.hurtT = 0.3; }
  /** A roll of d seconds: forward, or backward (back) when you roll away without a direction. */
  roll(d = 0.45, back = false) { this.rollT = d; this.rollDur = d; this.rollBack = back; }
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
      const k = Math.sin((this.castT / 0.3) * Math.PI);
      rS = -0.35 - k * 1.25; rE = -0.75 + k * 0.6; lS = -k * 1.35; lE = -k * 0.2;
      this.staff.rotation.x = -rS - rE - k * 0.9;
    }
    this.orb.scale.setScalar(1 + (this.castT > 0 ? 0.6 : 0.08 * Math.sin(this.t * 3)));
    // drinking: the left hand brings a flask to the face
    this.drinkT = Math.max(0, this.drinkT - dt);
    this.flask.visible = this.drinkT > 0;
    if (this.drinkT > 0) { lS = -2.3; lE = -1.6; }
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
      this.hat.rotation.x = this.hatRest - 1.7 * tuck;
      const f = k * ROLL_STEPS, i = Math.min(ROLL_STEPS - 1, Math.floor(f));
      const L = this.rollLift && this.rollLift[this.rollBack ? 1 : 0];
      S.position.y = SPIN_Y + (L ? L[i] + (L[i + 1] - L[i]) * (f - i) : 0);
    } else {
      S.rotation.x = 0; S.scale.set(1, 1, 1); S.position.y = SPIN_Y;
    }
    if (this.rollT > 0) {
      // (posed above)
    } else if (this.kneel) {
      // kneeling: down on one knee, leaning on the staff, head bowed
      this.pivot.rotation.x = 0.35; this.pivot.position.y -= 0.16;
      this.legs[0].rotation.x = -1.35; this.legs[1].rotation.x = 0.5;
      rS = -0.7; rE = -0.3; lS = -0.4; lE = -0.9;
      this.staff.rotation.x = -rS - rE - 0.35;
    } else this.pivot.rotation.x = step * 0.08;
    A.sh.rotation.x = rS; A.el.rotation.x = rE; L.sh.rotation.x = lS; L.el.rotation.x = lE;
    // hurt: a quick white blink
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.body.material = this.hurtT > 0 && Math.floor(this.hurtT * 20) % 2 === 0 ? toon(0xffffff) : this.bodyMat;
  }
}
