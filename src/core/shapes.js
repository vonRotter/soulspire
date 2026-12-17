import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { sharedGeo } from './palette.js';

// Shapes for detailed models (the foes and the wizards). All shared through sharedGeo, so a second model of a kind
// costs no new geometry.
/** A small seeded random: the same lumps and chips every time. */
export function seeded(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Moves every vertex by f (vertices at the same place move together, so no cracks open), then fresh normals. */
export function displace(geo, f) {
  const p = geo.attributes.position, seen = new Map(), v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = `${v.x.toFixed(4)},${v.y.toFixed(4)},${v.z.toFixed(4)}`;
    let o = seen.get(k);
    if (!o) { o = f(v.clone()); seen.set(k, o); }
    p.setXYZ(i, o.x, o.y, o.z);
  }
  geo.computeVertexNormals();
  return geo;
}
/** A rock: a chipped ball (with flat-shaded stone it looks chiselled). */
export const rock = (r, seed, [sx, sy, sz] = [1, 1, 1], det = 1, amt = 0.24) => sharedGeo(`rock${r}|${seed}|${sx}|${sy}|${sz}|${det}|${amt}`, () => {
  const rnd = seeded(seed), s = new THREE.Vector3(sx, sy, sz);
  return displace(new THREE.IcosahedronGeometry(r, det), (v) => v.multiplyScalar(1 + (rnd() - 0.5) * amt).multiply(s));
});
/** A soft lumpy ball (moss, a body): gentle bumps from a few crossing waves. */
export const lumpy = (r, seed, [sx, sy, sz] = [1, 1, 1], amt = 0.08, w = 18, h = 14) => sharedGeo(`lumpy${r}|${seed}|${sx}|${sy}|${sz}|${amt}|${w}|${h}`, () => {
  const rnd = seeded(seed), ph = [rnd() * 6, rnd() * 6, rnd() * 6], fq = [3 + rnd() * 3, 3 + rnd() * 3, 3 + rnd() * 3], s = new THREE.Vector3(sx, sy, sz);
  return displace(new THREE.SphereGeometry(r, w, h), (v) => {
    const n = v.clone().normalize(), b = Math.sin(n.x * fq[0] + ph[0]) + Math.sin(n.y * fq[1] + ph[1]) + Math.sin(n.z * fq[2] + ph[2]);
    return v.multiplyScalar(1 + (b / 3) * amt).multiply(s);
  });
});
/** A ribbed ball (a bud): n ridges from top to bottom, flatter at the front where the mouth is. */
export const ribbed = (r, n, amt, w = 24, h = 16) => sharedGeo(`ribbed${r}|${n}|${amt}|${w}|${h}`, () => displace(new THREE.SphereGeometry(r, w, h), (v) => {
  const a = Math.atan2(v.x, v.z), side = Math.hypot(v.x, v.z) / r;
  return v.multiplyScalar(1 + Math.abs(Math.cos((a * n) / 2)) * amt * side * (0.4 + 0.6 * (1 - Math.max(0, Math.cos(a)))));
}));
/** A rounded box (bevelled plates read as forged or cut, not as blocks). */
export const rbox = (w, h, d, r = 0.035) => sharedGeo(`rbox${w}|${h}|${d}|${r}`, () => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.2, h / 2.2, d / 2.2)));
export const hangRbox = (w, h, d, r = 0.035) => sharedGeo(`hrbox${w}|${h}|${d}|${r}`, () => new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.2, h / 2.2, d / 2.2)).translate(0, -h / 2, 0));
/** A turned shape from [radius, height] points (helms, cups, drops); the points are put bottom to top, so it faces out. */
export const lathe = (key, pts, segs = 14) => sharedGeo(`lathe-${key}`, () => {
  const p = pts[0][1] > pts[pts.length - 1][1] ? [...pts].reverse() : pts;
  return new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), segs);
});
/** Turns a blade so it points along dir with its face (cupped side) towards up. */
export function aim(m, dir, up = new THREE.Vector3(0, 1, 0)) {
  const y = dir.clone().normalize(), x = new THREE.Vector3().crossVectors(y, up).normalize(), z = new THREE.Vector3().crossVectors(x, y);
  m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, z));
  return m;
}
/** A blade along +y (a leaf, petal, feather vane or flipper): pointed at the tip, cupped across, curled forward (+z). */
export const blade = (len, wid, { curl = 0.25, cup = 0.3, base = 0.18, seg = 6 } = {}) => sharedGeo(`blade${len}|${wid}|${curl}|${cup}|${base}|${seg}`, () => {
  const geo = new THREE.PlaneGeometry(1, 1, 4, seg), p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const u = p.getX(i) * 2, v = p.getY(i) + 0.5, w = (wid / 2) * Math.pow(Math.sin(Math.PI * (base + v * (1 - base))), 0.75);
    p.setXYZ(i, u * w, v * len, cup * wid * Math.abs(u) ** 1.6 * 0.5 + curl * len * v * v);
  }
  geo.computeVertexNormals();
  return geo;
});
export const twoSided = (color, rough = 0.85) => new THREE.MeshStandardMaterial({ color, roughness: rough, side: THREE.DoubleSide });
/** Points a part along its outward direction from a centre (thorns, tufts, spikes). */
export function outward(m, cx = 0, cy = 0, cz = 0) { m.lookAt(m.position.x * 2 - cx, m.position.y * 2 - cy, m.position.z * 2 - cz); m.rotateX(Math.PI / 2); return m; }
/** Moves the parts of a still group (built on its own for easy placing) onto parent, where they merge with the rest. */
export function bake(parent, grp) {
  grp.updateMatrix();
  for (const c of [...grp.children]) { c.applyMatrix4(grp.matrix); parent.add(c); }
  return parent;
}
