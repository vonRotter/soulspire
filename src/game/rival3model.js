import * as THREE from 'three';
import { toon, sharedGeo, compact } from '../core/palette.js';
import { Wizard } from '../core/bean.js';

// Tansy's model: a Wizard (the same bean, robe, limbs and poses as you, Morrow and Quill) dressed as the beekeeper of
// the Amber Queen. Her silhouette: a round straw skep for a hat on a wide brim, a beekeeper's veil hanging round the
// back and sides of it, a collar of amber honeycomb over the mantle, and a shepherd's crook for a staff with a hive
// lantern hanging from its hook (the staff's orb glows inside it, and flares when she casts). A few bees circle her
// hat (faster, and wider, as she calls a swarm), and she can coat herself in a shell of hard amber (shellK).

const AMBER = 0xf0a020, STRAW = 0xd9b25a, STRAW_D = 0x8a6a2a, WOOD = 0x8a6440, IRON = 0x3a3028;
const LEG = 0.34;

/** A skep: a dome of coiled straw (ridges round it), its open bottom at y = 0. */
const skepGeo = () => sharedGeo('t3Skep', () => {
  // coils of straw: the profile alternates in and out, a ridge every other point, narrowing to the top
  const pts = [];
  for (let i = 0; i <= 20; i++) {
    const k = i / 20, y = 0.56 * k, r = 0.5 * Math.sqrt(Math.max(0, 1 - k ** 2.2)) * (i % 2 ? 1.06 : 0.98) + (i === 0 ? -0.03 : 0);
    pts.push(new THREE.Vector2(Math.max(0, r), y));
  }
  pts.push(new THREE.Vector2(0, 0.565));
  return new THREE.LatheGeometry(pts, 18);
});

/** A fine net (the veil): a grid of thin lines on a see-through ground. */
function netTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.fillStyle = 'rgba(240,232,208,0.18)'; g.fillRect(0, 0, 64, 64);
  g.strokeStyle = 'rgba(250,244,226,0.9)'; g.lineWidth = 1.4;
  for (let i = 0; i <= 64; i += 8) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 64); g.stroke(); g.beginPath(); g.moveTo(0, i); g.lineTo(64, i); g.stroke(); }
  const tx = new THREE.CanvasTexture(c);
  tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(10, 3);
  tx.colorSpace = THREE.SRGBColorSpace;
  return tx;
}
let NET = null;

const m = (geo, mat, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(x, y, z); return o; };

export class HiveWizard extends Wizard {
  /** color: the bean (a pale sage); scale as the other rivals'. */
  constructor(color = 0xa8cf9a, { scale = 1 } = {}) {
    super(color, { hat: STRAW, band: AMBER, cape: 0x56622c, orb: 0xffb22a, scale });
    const straw = toon(STRAW, { flat: true, rough: 1 }), strawD = toon(STRAW_D, { flat: true }), amber = toon(AMBER, { emissive: 0x7a4000, glow: 1.2, rough: 0.35 });
    const dark = toon(0x2a2018), wood = toon(WOOD, { flat: true }), iron = toon(IRON, { metal: 0.5, rough: 0.5 });
    // ---- the hat: the pointed hat goes; a straw skep on a wide brim, a band of amber, the hive's little door ----
    for (const c of [...this.hat.children]) this.hat.remove(c);
    const hat = new THREE.Group();
    hat.add(m(skepGeo(), straw, 0, 0.02, 0));
    hat.add(m(sharedGeo('t3Brim', () => new THREE.CylinderGeometry(0.76, 0.79, 0.04, 26)), straw));
    for (const c of hat.children) c.castShadow = true;
    hat.add(m(sharedGeo('t3BrimU', () => new THREE.RingGeometry(0.4, 0.76, 26).rotateX(Math.PI / 2)), strawD, 0, -0.022, 0));
    const band = m(sharedGeo('t3Band', () => new THREE.TorusGeometry(0.485, 0.035, 5, 22)), amber, 0, 0.09, 0);
    band.rotation.x = Math.PI / 2;
    hat.add(band);
    const door = m(sharedGeo('t3Door', () => new THREE.CircleGeometry(0.08, 10, 0, Math.PI)), dark, 0, 0.13, 0.49);
    door.rotation.x = -0.12;
    hat.add(door);
    // a knob of honeycomb on top
    hat.add(m(sharedGeo('t3Knob', () => new THREE.CylinderGeometry(0.08, 0.09, 0.07, 6)), amber, 0, 0.58, 0));
    compact(hat);
    this.hat.add(hat);
    // the veil: a fine net hanging from the brim round the back and the sides (open in front, so the face shows)
    NET ??= netTex();
    const veilMat = new THREE.MeshStandardMaterial({ map: NET, color: 0xf2ead2, transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide, roughness: 1 });
    const veil = m(sharedGeo('t3Veil', () => new THREE.CylinderGeometry(0.72, 0.78, 0.44, 22, 1, true, 1.1, Math.PI * 2 - 2.2).translate(0, -0.22, 0)), veilMat, 0, -0.01, 0);
    this.hat.add(veil);
    this.veil = veil;
    // ---- a collar of honeycomb over the mantle: amber cells round the shoulders ----
    const comb = new THREE.Group(), cell = sharedGeo('t3Cell', () => new THREE.CylinderGeometry(0.085, 0.085, 0.05, 6));
    for (let row = 0; row < 2; row++) for (let i = 0; i < 9; i++) {
      const a = Math.PI * 0.32 + (i / 8) * Math.PI * 1.36 + row * 0.09, r = 0.47 - row * 0.07;
      const c = m(cell, row ? amber : toon(0xd89018, { emissive: 0x6a3000, glow: 1 }), Math.sin(a) * r, LEG + 0.53 + row * 0.09, Math.cos(a) * r);
      c.lookAt(Math.sin(a) * 2, LEG + 0.53 + row * 0.09 + 0.9, Math.cos(a) * 2); c.rotateX(Math.PI / 2);
      comb.add(c);
    }
    compact(comb);
    this.pivot.add(comb);
    // ---- the staff becomes a crook: a long shaft, a hook, and a hive lantern hanging from it (the orb inside) ----
    for (const c of [...this.staff.children]) if (c !== this.orb && c !== this.tails) this.staff.remove(c);
    const crook = new THREE.Group(), R = 0.16, top = 1.08;
    crook.add(m(sharedGeo('t3Shaft', () => new THREE.CylinderGeometry(0.032, 0.042, 1.7, 6).translate(0, 0.23, 0)), wood));
    const hook = m(sharedGeo('t3Hook', () => new THREE.TorusGeometry(R, 0.032, 5, 12, Math.PI).rotateY(-Math.PI / 2)), wood, 0, top, R);
    crook.add(hook);
    crook.add(m(sharedGeo('t3Wrap', () => new THREE.CylinderGeometry(0.047, 0.047, 0.14, 8)), amber, 0, 0.02, 0));
    // the lantern: a cord, a little straw cap, an iron cage round the light
    const lx = 0, ly = top - 0.26, lz = 2 * R;
    crook.add(m(sharedGeo('t3Cord', () => new THREE.CylinderGeometry(0.008, 0.008, 0.1, 4)), iron, lx, top - 0.05, lz));
    crook.add(m(sharedGeo('t3LCap', () => new THREE.ConeGeometry(0.15, 0.12, 8)), straw, lx, ly + 0.17, lz));
    for (const y of [-0.13, 0.11]) { const ring = m(sharedGeo('t3LRing', () => new THREE.TorusGeometry(0.13, 0.014, 4, 12)), iron, lx, ly + y, lz); ring.rotation.x = Math.PI / 2; crook.add(ring); }
    for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2 + 0.4; crook.add(m(sharedGeo('t3Bar', () => new THREE.CylinderGeometry(0.01, 0.01, 0.26, 4)), iron, lx + Math.sin(a) * 0.13, ly - 0.01, lz + Math.cos(a) * 0.13)); }
    compact(crook);
    this.staff.add(crook);
    this.staff.add(this.orb); // (it was in the staff's own kit, which is gone: the hive's light)
    this.orb.position.set(lx, ly, lz);
    this.orb.scale.setScalar(0.85);
    // ---- the bees round her hat: a body, a dark head and stripe, two wings ----
    this.bees = new THREE.Group();
    const body = sharedGeo('t3Bee', () => new THREE.SphereGeometry(0.05, 6, 4)), head = sharedGeo('t3BeeH', () => new THREE.SphereGeometry(0.032, 5, 4)), wing = sharedGeo('t3Wing', () => new THREE.CircleGeometry(0.045, 5));
    const yellow = toon(0xffc23a, { emissive: 0x7a5000, glow: 0.8 }), wingM = toon(0xf4f4ff, { side: THREE.DoubleSide, rough: 0.4 });
    for (let i = 0; i < 6; i++) {
      const b = new THREE.Group(), a = (i / 6) * Math.PI * 2;
      const bd = m(body, yellow); bd.scale.set(0.9, 0.9, 1.4); b.add(bd);
      b.add(m(head, dark, 0, 0.005, 0.07));
      const stripe = m(head, dark, 0, 0, -0.015); stripe.scale.set(1.55, 1.55, 0.35); b.add(stripe);
      for (const s of [-1, 1]) { const w = m(wing, wingM, s * 0.04, 0.045, -0.01); w.rotation.set(-Math.PI / 2 + 0.3, 0, s * 0.5); b.add(w); }
      b.position.set(Math.sin(a) * 0.72, 0.15 * Math.sin(a * 3), Math.cos(a) * 0.72);
      b.rotation.y = a + Math.PI / 2; // (flying round)
      // (each bee's parts onto the ring, where they merge: the ring turns and bobs as one)
      b.updateMatrix();
      for (const c of [...b.children]) { c.applyMatrix4(b.matrix); this.bees.add(c); }
    }
    compact(this.bees);
    this.bees.position.y = LEG + 1.55;
    this.pivot.add(this.bees);
    this.buzz = 0; // 0..1: the bees gather (a swarm coming)
    // ---- the amber shell: hard, faceted amber over the body (hidden until she hardens) ----
    this.shellMat = new THREE.MeshStandardMaterial({ color: 0xf2a428, emissive: 0x7a3c00, emissiveIntensity: 1, transparent: true, opacity: 0, roughness: 0.12, metalness: 0.1, flatShading: true, depthWrite: false });
    this.shell = m(sharedGeo('t3Shell', () => new THREE.IcosahedronGeometry(1, 1)), this.shellMat, 0, LEG + 0.5, 0);
    this.shell.scale.set(0.72, 0.95, 0.72);
    this.shell.visible = false;
    this.pivot.add(this.shell);
    this.shellK = 0; // 0..1: how much of the shell shows
  }

  update(dt, speed) {
    super.update(dt, speed);
    if (!this.bees) return; // (the base constructor poses once before the bees exist)
    const bz = this.buzz;
    this.bees.rotation.y += dt * (1.6 + bz * 6);
    this.bees.scale.set(1 + bz * 0.6, 1, 1 + bz * 0.6);
    this.bees.position.y = LEG + 1.55 + Math.sin(this.t * 1.7) * 0.05 + bz * 0.3;
    this.shell.visible = this.shellK > 0.01;
    if (this.shell.visible) {
      this.shellMat.opacity = 0.62 * this.shellK;
      this.shell.scale.set(0.72, 0.2 + 0.75 * this.shellK, 0.72);
      this.shell.position.y = LEG + 0.5 - (1 - this.shellK) * 0.35;
    }
  }
}
