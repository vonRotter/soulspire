import * as THREE from 'three';
import { COLORS, toon, sharedGeo } from './palette.js';

// The bean from Couch Party Island (core/character.js there), dressed as a wizard: a pointed hat, a short cape and
// a staff with an orb. group sits at the feet; front faces +z. update(dt, speed) bobs and steps; roll, cast, hurt.

const BODY_R = 0.42, BODY_LEN = 0.36;
export const BEAN_H = BODY_LEN + BODY_R * 2;
const sphere = (r, w = 16, h = 12) => sharedGeo(`sph${r}|${w}|${h}`, () => new THREE.SphereGeometry(r, w, h));

function mesh(geo, mat, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  return m;
}

export function darken(hex, f) {
  const c = new THREE.Color(hex);
  c.multiplyScalar(f);
  return c.getHex();
}

export class Wizard {
  /** color: the body; hat / cape / orb: the outfit (a god's colours). */
  constructor(color, { hat = 0x5b3fa8, band = 0xffc93c, cape = 0x3b2a6b, orb = 0xffc93c, scale = 1 } = {}) {
    this.group = new THREE.Group();
    this.pivot = new THREE.Group(); // rolls and leans
    this.group.add(this.pivot);
    this.body = mesh(sharedGeo('beanBody', () => new THREE.CapsuleGeometry(BODY_R, BODY_LEN, 8, 18)), toon(color), 0, BEAN_H / 2, 0);
    this.body.castShadow = true;
    this.pivot.add(this.body);
    const belly = mesh(sphere(0.3), toon(0xffffff, { transparent: true, opacity: 0.35 }), 0, 0.42, 0.2);
    belly.scale.set(1, 0.9, 0.7);
    this.pivot.add(belly);
    this.eyes = new THREE.Group();
    for (const s of [-1, 1]) {
      const white = mesh(sphere(0.13), toon(COLORS.white), s * 0.15, 0, 0);
      white.scale.set(1, 1.15, 0.6);
      this.eyes.add(white, mesh(sphere(0.07), toon(COLORS.ink), s * 0.15, -0.01, 0.07), mesh(sphere(0.025, 8, 6), toon(COLORS.white), s * 0.15 + 0.025, 0.03, 0.12));
    }
    this.eyes.position.set(0, 0.83, 0.33);
    this.pivot.add(this.eyes);
    for (const s of [-1, 1]) {
      const cheek = mesh(sphere(0.07), toon(COLORS.blush), s * 0.28, 0.66, 0.29);
      cheek.scale.set(1, 0.6, 0.4);
      this.pivot.add(cheek);
    }
    // the hat: a brim and a bent cone with a band
    this.hat = new THREE.Group();
    this.hat.position.set(0, 1.12, -0.02);
    this.hat.rotation.x = -0.12;
    const brim = mesh(sharedGeo('wizBrim', () => new THREE.CylinderGeometry(0.58, 0.6, 0.06, 20)), toon(hat), 0, 0, 0);
    const cone = mesh(sharedGeo('wizCone', () => new THREE.ConeGeometry(0.36, 0.95, 16)), toon(hat), 0, 0.48, 0);
    cone.rotation.x = -0.25;
    const bandM = mesh(sharedGeo('wizBand', () => new THREE.CylinderGeometry(0.37, 0.38, 0.1, 16)), toon(band), 0, 0.08, 0);
    const tip = mesh(sharedGeo('wizTip', () => new THREE.IcosahedronGeometry(0.07, 0)), toon(band, { emissive: darken(band, 0.4) }), 0, 0.93, -0.22);
    this.hat.add(brim, cone, bandM, tip);
    this.parts = { brim, cone, band: bandM, tip };
    this.pivot.add(this.hat);
    // a short cape at the back
    this.cape = mesh(sharedGeo('wizCape', () => new THREE.CylinderGeometry(0.4, 0.62, 0.9, 14, 1, true, Math.PI * 0.55, Math.PI * 0.9)), toon(cape), 0, 0.62, -0.04);
    this.cape.material = this.cape.material.clone();
    this.cape.material.side = THREE.DoubleSide;
    this.pivot.add(this.cape);
    // the staff, held on the right
    this.arm = new THREE.Group();
    this.arm.position.set(-0.5, 0.62, 0.12);
    this.arm.add(mesh(sharedGeo('wizStaff', () => new THREE.CylinderGeometry(0.035, 0.045, 1.35, 6)), toon(0x8a5a32), 0, 0.2, 0));
    this.orbMat = toon(orb, { emissive: darken(orb, 0.55) });
    this.orb = mesh(sphere(0.13, 14, 10), this.orbMat, 0, 0.95, 0);
    this.arm.add(this.orb);
    this.pivot.add(this.arm);
    this.feet = [];
    for (const s of [-1, 1]) {
      const foot = mesh(sphere(0.13), toon(darken(color, 0.65)), s * 0.18, 0.07, 0.04);
      foot.scale.set(1, 0.6, 1.35);
      foot.castShadow = true;
      this.group.add(foot);
      this.feet.push(foot);
    }
    this.group.scale.setScalar(scale);
    this.t = 0; this.castT = 0; this.hurtT = 0; this.rollT = 0; this.rollDur = 0.45;
    this.bodyMat = this.body.material;
  }

  setOutfit({ hat, band, cape, orb }) {
    const P = this.parts;
    P.brim.material = P.cone.material = toon(hat);
    P.band.material = toon(band);
    P.tip.material = toon(band, { emissive: darken(band, 0.4) });
    this.cape.material.color.setHex(cape);
    this.orbMat = toon(orb, { emissive: darken(orb, 0.55) });
    this.orb.material = this.orbMat;
  }

  cast() { this.castT = 0.3; }
  hurt() { this.hurtT = 0.3; }
  roll(d = 0.45) { this.rollT = d; this.rollDur = d; }

  update(dt, speed) {
    this.t += dt * (2 + speed * 2.2);
    const step = Math.min(1, speed / 3);
    this.pivot.position.y = Math.abs(Math.sin(this.t * 2)) * 0.08 * step;
    this.feet[0].position.z = 0.04 + Math.sin(this.t * 2) * 0.18 * step;
    this.feet[1].position.z = 0.04 - Math.sin(this.t * 2) * 0.18 * step;
    this.cape.rotation.x = -0.1 - step * 0.25 + Math.sin(this.t * 3) * 0.04;
    // cast: the staff swings forward and the orb flares
    this.castT = Math.max(0, this.castT - dt);
    this.arm.rotation.x = this.castT > 0 ? -1.3 * Math.sin((this.castT / 0.3) * Math.PI) : Math.sin(this.t) * 0.05;
    this.orb.scale.setScalar(1 + (this.castT > 0 ? 0.6 : 0.08 * Math.sin(this.t * 3)));
    // roll: a forward somersault (the hat stays on)
    if (this.rollT > 0) {
      this.rollT = Math.max(0, this.rollT - dt);
      const k = 1 - this.rollT / this.rollDur;
      this.pivot.rotation.x = k * Math.PI * 2;
      this.pivot.position.y += Math.sin(k * Math.PI) * 0.25;
    } else { this.pivot.rotation.x = this.kneel ? 0.5 : 0; if (this.kneel) this.pivot.position.y -= 0.18; }
    // hurt: a quick white blink
    this.hurtT = Math.max(0, this.hurtT - dt);
    this.body.material = this.hurtT > 0 && Math.floor(this.hurtT * 20) % 2 === 0 ? toon(0xffffff) : this.bodyMat;
  }
}
