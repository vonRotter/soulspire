import * as THREE from 'three';
import { toon, sharedGeo, compact, COLORS } from '../core/palette.js';
import { Wizard } from '../core/bean.js';

// Alma, the keeper of the lamp at the top of the Soulspire, and the lamplings that tend it.
// Alma is a Wizard (the same bean, robe, limbs and poses as you and her three pupils), tall and pale, in worn gold and
// ivory. Her silhouette: a lamp for a hat (a wide brim, a glass with a flame in it, a pointed roof), two long silver
// braids down to the hem, a high open collar like a lamp's shade, and a tall crook with a great round lantern hanging
// from it. Kept souls circle her (soulsK), and a pair of wings of light opens behind her when she rises (wingK).
// Her eyes are tired and kind.

const GOLD = 0xc9a24a, IVORY = 0xe8dcc0, HAIR = 0xe4e2ec, LEG = 0.34;
const m = (geo, mat, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); return o; };

export class LampWizard extends Wizard {
  constructor(color = 0xf0c9a8, { scale = 1 } = {}) {
    super(color, { hat: IVORY, band: GOLD, cape: 0x8a6a3c, orb: 0xffdf90, scale });
    const gold = toon(GOLD, { metal: 0.65, rough: 0.35 }), ivory = toon(IVORY, { rough: 0.9 }), dark = toon(0x6a5430, { metal: 0.4, rough: 0.5 });
    const glass = new THREE.MeshStandardMaterial({ color: 0xfff0c8, emissive: 0xffc860, emissiveIntensity: 0.9, transparent: true, opacity: 0.55, roughness: 0.1, depthWrite: false });
    this.flameMat = new THREE.MeshStandardMaterial({ color: 0xffe9b0, emissive: 0xffc050, emissiveIntensity: 2.6 });
    // ---- the hat: a lamp ----
    for (const c of [...this.hat.children]) this.hat.remove(c);
    const hat = new THREE.Group();
    hat.add(m(sharedGeo('kpBrim', () => new THREE.CylinderGeometry(0.72, 0.8, 0.05, 22)), ivory), m(sharedGeo('kpBrimR', () => new THREE.TorusGeometry(0.79, 0.022, 4, 22).rotateX(Math.PI / 2)), gold, 0, -0.02, 0));
    for (const c of hat.children) c.castShadow = true;
    hat.add(m(sharedGeo('kpBase', () => new THREE.CylinderGeometry(0.33, 0.42, 0.14, 12)), gold, 0, 0.08, 0));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const b = m(sharedGeo('kpBar', () => new THREE.CylinderGeometry(0.016, 0.02, 0.44, 5)), gold, Math.sin(a) * 0.29, 0.36, Math.cos(a) * 0.29); hat.add(b); }
    const roof = m(sharedGeo('kpRoof', () => new THREE.LatheGeometry([[0.4, 0], [0.34, 0.07], [0.2, 0.2], [0.1, 0.36], [0.035, 0.5], [0, 0.6]].map(([x, y]) => new THREE.Vector2(x, y)), 16)), ivory, 0, 0.57, 0); roof.castShadow = true;
    hat.add(roof, m(sharedGeo('kpRoofR', () => new THREE.TorusGeometry(0.39, 0.022, 4, 16).rotateX(Math.PI / 2)), gold, 0, 0.58, 0), m(sharedGeo('kpBall', () => new THREE.SphereGeometry(0.055, 8, 6)), gold, 0, 1.19, 0));
    compact(hat);
    this.hatFlame = m(sharedGeo('kpFlame', () => new THREE.SphereGeometry(0.13, 10, 8).scale(1, 1.5, 1)), this.flameMat, 0, 0.34, 0);
    this.hat.add(hat, this.hatFlame, m(sharedGeo('kpGlass', () => new THREE.CylinderGeometry(0.27, 0.27, 0.42, 14, 1, true)), glass, 0, 0.36, 0));
    // ---- two long braids, over the shoulders and down the back, tied with gold ----
    this.braids = [-1, 1].map((s) => {
      const j = new THREE.Group(); j.position.set(s * 0.3, LEG + 0.98, -0.2); this.pivot.add(j);
      const g = new THREE.Group(), hair = toon(HAIR, { rough: 0.8 });
      for (let i = 0; i < 7; i++) { const b = m(sharedGeo('kpBraid', () => new THREE.SphereGeometry(0.085, 7, 4).scale(1, 0.85, 0.9)), hair, (i % 2 ? 0.018 : -0.018) + s * i * 0.02, -0.06 - i * 0.115, -0.12 - Math.sin(i * 0.5) * 0.09); b.scale.setScalar(1 - i * 0.05); g.add(b); }
      g.add(m(sharedGeo('kpTie', () => new THREE.CylinderGeometry(0.06, 0.07, 0.06, 8)), gold, s * 0.13, -0.8, -0.2), m(sharedGeo('kpTuft', () => new THREE.ConeGeometry(0.06, 0.16, 6).rotateX(Math.PI)), hair, s * 0.13, -0.9, -0.2));
      compact(g); j.add(g);
      return j;
    });
    // a fringe under the brim, and soft lids over tired eyes
    { const g = new THREE.Group(), hair = toon(HAIR, { rough: 0.8 }); for (let i = -3; i <= 3; i++) { const f = m(sharedGeo('kpFringe', () => new THREE.SphereGeometry(0.1, 7, 5).scale(1, 0.75, 0.55)), hair, i * 0.09, LEG + 1.06 - Math.abs(i) * 0.012, 0.36 - Math.abs(i) * 0.03); g.add(f); } compact(g); this.pivot.add(g); }
    for (const s of [-1, 1]) { const lid = m(sharedGeo('kpLid', () => new THREE.SphereGeometry(0.137, 10, 5, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1, 1.15, 0.72)), this.bodyMat, s * 0.15, 0.03, 0.012); lid.rotation.set(0.25, 0, -s * 0.2); this.eyes.add(lid); }
    // ---- the collar: open in front, high behind, like a lamp's shade ----
    const collar = new THREE.Group();
    collar.add(m(sharedGeo('kpCollar', () => new THREE.CylinderGeometry(0.62, 0.36, 0.42, 20, 1, true, Math.PI * 0.42, Math.PI * 1.16)), toon(IVORY, { side: THREE.DoubleSide, rough: 0.9 }), 0, LEG + 0.76, -0.02));
    for (let i = 0; i <= 6; i++) { const a = Math.PI * 0.42 + (i / 6) * Math.PI * 1.16, r = m(sharedGeo('kpRib', () => new THREE.CylinderGeometry(0.014, 0.014, 0.5, 4)), gold, Math.sin(a) * 0.5, LEG + 0.77, Math.cos(a) * 0.5 - 0.02); r.rotation.set(Math.cos(a) * 0.55, 0, -Math.sin(a) * 0.55); collar.add(r); }
    compact(collar); this.pivot.add(collar);
    // ---- the crook with the great lantern (the orb is its light) ----
    for (const c of [...this.staff.children]) if (c !== this.orb && c !== this.tails) this.staff.remove(c);
    const crook = new THREE.Group(), R = 0.21, top = 1.12;
    crook.add(m(sharedGeo('kpShaft', () => new THREE.CylinderGeometry(0.03, 0.044, 1.8, 7).translate(0, 0.24, 0)), dark), m(sharedGeo('kpHook', () => new THREE.TorusGeometry(R, 0.03, 6, 14, Math.PI * 1.15).rotateZ(-Math.PI * 0.15).rotateY(-Math.PI / 2)), gold, 0, top, R));
    for (const y of [-0.45, 0.3, 0.85]) crook.add(m(sharedGeo('kpBand', () => new THREE.CylinderGeometry(0.05, 0.05, 0.05, 8)), gold, 0, y, 0));
    const lz = 2 * R, ly = top - 0.4;
    crook.add(m(sharedGeo('kpChain', () => new THREE.CylinderGeometry(0.01, 0.01, 0.18, 4)), gold, 0, top - 0.1, lz), m(sharedGeo('kpLTop', () => new THREE.ConeGeometry(0.17, 0.12, 10)), gold, 0, ly + 0.24, lz), m(sharedGeo('kpLBot', () => new THREE.CylinderGeometry(0.1, 0.05, 0.07, 10)), gold, 0, ly - 0.22, lz));
    for (let i = 0; i < 4; i++) { const h = m(sharedGeo('kpLRib', () => new THREE.TorusGeometry(0.2, 0.012, 3, 12)), gold, 0, ly, lz); h.rotation.y = (i / 4) * Math.PI; crook.add(h); }
    compact(crook);
    this.staff.add(crook);
    this.staff.add(this.orb); // (it was in the staff's own kit)
    this.orb.position.set(0, ly, lz); this.orb.scale.setScalar(1.15);
    // ---- kept souls that circle her ----
    this.souls = new THREE.Group();
    const soul = new THREE.MeshStandardMaterial({ color: 0xe8f6ff, emissive: 0x9ac0ff, emissiveIntensity: 2.6 });
    for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI * 2, s = m(sharedGeo('kpSoul', () => new THREE.SphereGeometry(0.06, 7, 5)), soul, Math.sin(a) * 0.95, 0.35 * Math.sin(i * 2.4), Math.cos(a) * 0.95); this.souls.add(s); }
    compact(this.souls);
    this.souls.position.y = LEG + 0.75; this.pivot.add(this.souls);
    this.soulsK = 1;
    // ---- wings of light (when she rises into the lamp) ----
    this.wingMat = new THREE.MeshBasicMaterial({ color: 0xffe6b0, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending, fog: false });
    this.wings = new THREE.Group();
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { const w = m(sharedGeo('kpWing', () => new THREE.CircleGeometry(0.5, 12).scale(0.34, 1, 1).translate(0, 0.52, 0)), this.wingMat, s * 0.1, 0, 0); w.rotation.z = -s * (0.5 + i * 0.42); w.scale.setScalar(1.5 - i * 0.22); this.wings.add(w); }
    compact(this.wings);
    this.wings.position.set(0, LEG + 0.6, -0.5); this.wings.visible = false; this.pivot.add(this.wings);
    this.wingK = 0;
  }

  update(dt, speed) {
    super.update(dt, speed);
    if (!this.wings) return; // (the base constructor poses once before these exist)
    const t = this.t;
    this.hatFlame.scale.set(1 + Math.sin(t * 11) * 0.06, 1 + Math.sin(t * 13.7) * 0.12, 1);
    this.braids.forEach((b, i) => { b.rotation.x = 0.06 + Math.sin(t * 1.5 + i) * 0.04 + Math.min(0.5, (speed || 0) * 0.05); b.rotation.z = Math.sin(t * 1.1 + i * 2) * 0.05; });
    this.souls.rotation.y += dt * 0.9; this.souls.position.y = LEG + 0.75 + Math.sin(t * 1.2) * 0.08;
    this.souls.visible = this.soulsK > 0.02; this.souls.scale.setScalar(Math.max(0.05, this.soulsK));
    this.wings.visible = this.wingK > 0.01;
    this.wingMat.opacity = 0.3 * this.wingK; this.wings.scale.set(0.5 + this.wingK * 0.7 + Math.sin(t * 2.2) * 0.05, 0.6 + this.wingK * 0.6, 1);
  }
}

/** A lampling: a small round paper lantern on two stubby feet, a face glowing through the paper, a flame on its head
 * and a wick for a tail. It tends the lamps. About 1 m tall. */
export function makeLampling() {
  const g = new THREE.Group(), paper = new THREE.MeshStandardMaterial({ color: 0xffdca0, emissive: 0xffa040, emissiveIntensity: 0.55, roughness: 0.9 }), gold = toon(0xa8843c, { metal: 0.5, rough: 0.45 }), ink = toon(COLORS.ink), blush = toon(COLORS.blush), rib = toon(0xc07a34, { emissive: 0x5a2c08 });
  const body = new THREE.Group(); body.position.y = 0.48; g.add(body);
  const fixed = new THREE.Group();
  const ball = m(sharedGeo('lpBall', () => new THREE.LatheGeometry([[0.12, -0.3], [0.27, -0.24], [0.3, -0.2], [0.35, -0.12], [0.36, -0.08], [0.375, 0], [0.36, 0.08], [0.35, 0.12], [0.3, 0.2], [0.27, 0.24], [0.12, 0.3]].map(([x, y]) => new THREE.Vector2(x, y)), 16)), paper); ball.castShadow = true;
  body.add(ball);
  fixed.add(m(sharedGeo('lpCap', () => new THREE.CylinderGeometry(0.13, 0.15, 0.07, 10)), gold, 0, 0.31, 0), m(sharedGeo('lpCap', () => new THREE.CylinderGeometry(0.13, 0.15, 0.07, 10)), gold, 0, -0.31, 0));
  for (const [y, rr] of [[-0.19, 0.31], [-0.1, 0.362], [0.1, 0.362], [0.19, 0.31]]) fixed.add(m(sharedGeo(`lpRib${rr}`, () => new THREE.TorusGeometry(rr, 0.01, 3, 18).rotateX(Math.PI / 2)), rib, 0, y, 0));
  for (const s of [-1, 1]) {
    const e = m(sharedGeo('lpEye', () => new THREE.SphereGeometry(0.055, 8, 6).scale(0.85, 1.25, 0.5)), ink, s * 0.12, 0.05, 0.35); fixed.add(e);
    fixed.add(m(sharedGeo('lpCheek', () => new THREE.SphereGeometry(0.05, 7, 5).scale(1, 0.6, 0.4)), blush, s * 0.2, -0.05, 0.31));
  }
  const mouth = m(sharedGeo('lpMouth', () => new THREE.TorusGeometry(0.04, 0.012, 4, 8, Math.PI).rotateZ(Math.PI)), ink, 0, -0.02, 0.365); fixed.add(mouth);
  compact(fixed); body.add(fixed);
  const flame = m(sharedGeo('lpFlame', () => new THREE.ConeGeometry(0.1, 0.3, 7).translate(0, 0.15, 0)), toon(0xffe0a0, { emissive: 0xffb040, glow: 2.4 }), 0, 0.34, 0); body.add(flame);
  const feet = [-1, 1].map((s) => { const f = m(sharedGeo('lpFoot', () => new THREE.SphereGeometry(0.09, 8, 6).scale(1, 0.6, 1.3)), gold, s * 0.13, 0.07, 0.03); g.add(f); return f; });
  const arms = [-1, 1].map((s) => { const j = new THREE.Group(); j.position.set(s * 0.35, -0.02, 0.05); j.rotation.z = s * 0.7; const a = m(sharedGeo('lpArm', () => new THREE.CapsuleGeometry(0.035, 0.16, 3, 6).translate(0, -0.1, 0)), gold); j.add(a); body.add(j); return j; });
  g.userData = {
    glow: [paper],
    anim(s) {
      const w = s.wind >= 0 ? s.wind : 0, st = s.strike || 0;
      body.position.y = 0.48 + Math.abs(Math.sin(s.t * 7)) * 0.07 * (s.move || 0) + Math.sin(s.t * 2.4) * 0.015;
      body.rotation.x = -w * 0.35 + st * 0.5; body.rotation.z = Math.sin(s.t * 7) * 0.09 * (s.move || 0) + (s.stagger || 0) * 0.4;
      body.scale.set(1 + w * 0.12, 1 - w * 0.1, 1 + w * 0.12);
      flame.scale.set(1 + w * 0.5, 1 + w * 0.8 + Math.sin(s.t * 13) * 0.12, 1 + w * 0.5);
      feet.forEach((f, i) => { f.position.z = 0.03 + Math.sin(s.t * 7 + i * Math.PI) * 0.09 * (s.move || 0); f.position.y = 0.07 + Math.max(0, Math.cos(s.t * 7 + i * Math.PI)) * 0.05 * (s.move || 0); });
      for (const a of arms) a.rotation.x = -w * 2.2 - (s.move || 0) * 0.3 - (s.busy ? 2.4 + Math.sin(s.t * 12) * 0.2 : 0);
    },
  };
  return g;
}
