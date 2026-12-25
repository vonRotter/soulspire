import * as THREE from 'three';
import { sharedGeo } from '../core/palette.js';

// Short-lived effects: sparkle poofs, spell rings and waves, the boss's warning circles. Each has its own
// transparent material (faded out, then disposed).

const sph = sharedGeo('fxSph', () => new THREE.SphereGeometry(1, 8, 6));
const ringGeo = sharedGeo('fxRing', () => new THREE.RingGeometry(0.86, 1, 40).rotateX(-Math.PI / 2));
const discGeo = sharedGeo('fxDisc', () => new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2));

function fade(color, opacity = 0.8) {
  return new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
}

/** Is someone at (x, z), rad wide, where the warning w will burst? (A hollow one spares its middle.) */
export const inWarn = (w, x, z, rad = 0) => { const d = Math.hypot(x - w.x, z - w.z); return d < w.r + rad && d > (w.inner || 0) - rad * 0.3; };

export class Fx {
  constructor(scene) { this.scene = scene; this.list = []; }

  add(obj, life, tick) {
    this.scene.add(obj);
    const e = { obj, life, t: 0, tick };
    this.list.push(e);
    return e;
  }

  /** Sparkles flying out and fading (a foe turning into a soul, a spell hitting). */
  poof(x, y, z, color = 0xffffff, n = 10, size = 0.12, speed = 3) {
    const g = new THREE.Group(), mat = fade(color, 0.9), parts = [];
    for (let i = 0; i < n; i++) {
      const p = new THREE.Mesh(sph, mat);
      p.scale.setScalar(size * (0.6 + Math.random() * 0.8));
      const a = Math.random() * Math.PI * 2, u = Math.random() * 0.8 + 0.2;
      parts.push({ p, v: new THREE.Vector3(Math.cos(a) * speed * u, (Math.random() * 0.8 + 0.4) * speed, Math.sin(a) * speed * u) });
      g.add(p);
    }
    g.position.set(x, y, z);
    this.add(g, 0.6, (e, dt) => {
      for (const q of parts) { q.p.position.addScaledVector(q.v, dt); q.v.y -= 6 * dt; }
      mat.opacity = 0.9 * (1 - e.t / e.life);
    });
  }

  /** A ring spreading on the ground to radius r (Flame Ring, a slam). */
  ring(x, y, z, r, color, dur = 0.4) {
    const mat = fade(color, 0.85);
    const m = new THREE.Mesh(ringGeo, mat);
    m.position.set(x, y + 0.1, z);
    this.add(m, dur, (e) => { const k = e.t / e.life; m.scale.setScalar(0.3 + k * r); mat.opacity = 0.85 * (1 - k); });
    const disc = new THREE.Mesh(discGeo, fade(color, 0.35));
    disc.position.set(x, y + 0.08, z);
    this.add(disc, dur, (e) => { const k = e.t / e.life; disc.scale.setScalar(0.3 + k * r); disc.material.opacity = 0.35 * (1 - k); });
  }

  /** A fan of water spreading forward (Tide Wave): yaw is the facing, half the cone's angle. */
  wave(x, y, z, yaw, r, half, color) {
    const geo = new THREE.CircleGeometry(1, 24, -half, half * 2).rotateX(-Math.PI / 2);
    const mat = fade(color, 0.6);
    mat.side = THREE.DoubleSide;
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y + 0.3, z);
    m.rotation.y = yaw - Math.PI / 2;
    this.add(m, 0.45, (e) => { const k = e.t / e.life; m.scale.setScalar(0.5 + k * r); mat.opacity = 0.6 * (1 - k); }).geo = geo;
  }

  /** A warning circle on the ground that fills up until it bursts (the boss's rune slam). onBurst() then. inner: a
   * hollow one, with a safe middle that wide (pale and still, with an edge of its own): stand in it. */
  warn(x, y, z, r, dur, onBurst, color = 0xff5d73, inner = 0) {
    if (inner) return this.warnHollow(x, y, z, r, inner, dur, onBurst, color);
    const g = new THREE.Group();
    const edge = new THREE.Mesh(ringGeo, fade(color, 0.9));
    edge.scale.setScalar(r);
    const fill = new THREE.Mesh(discGeo, fade(color, 0.3));
    g.add(edge, fill);
    g.position.set(x, y + 0.06, z);
    const e = this.add(g, dur, (q) => { const k = q.t / q.life; fill.scale.setScalar(Math.max(0.01, r * k)); edge.material.opacity = 0.6 + 0.4 * Math.abs(Math.sin(q.t * 10)); });
    e.done = onBurst;
    e.warn = { x, z, r }; // where it will burst (the tests' autopilot steps out)
    return e;
  }

  warnHollow(x, y, z, r, inner, dur, onBurst, color) {
    const g = new THREE.Group(), geo = new THREE.RingGeometry(inner / r, 1, 48).rotateX(-Math.PI / 2);
    const edge = new THREE.Mesh(ringGeo, fade(color, 0.9)), fill = new THREE.Mesh(geo, fade(color, 0.12));
    const safe = new THREE.Mesh(discGeo, fade(0xd8fff0, 0.3)), rim = new THREE.Mesh(ringGeo, fade(0xe8fff4, 0.95));
    edge.scale.setScalar(r); fill.scale.setScalar(r); safe.scale.setScalar(inner); rim.scale.setScalar(inner);
    g.add(edge, fill, safe, rim);
    g.position.set(x, y + 0.06, z);
    const e = this.add(g, dur, (q) => { const k = q.t / q.life; fill.material.opacity = 0.1 + 0.42 * k; edge.material.opacity = 0.6 + 0.4 * Math.abs(Math.sin(q.t * 10)); rim.scale.setScalar(inner * (1 + 0.06 * Math.sin(q.t * 6))); });
    e.done = onBurst; e.geo = geo;
    e.warn = { x, z, r, inner };
    return e;
  }

  /** A warning strip on the ground (the rival's charge): from (x,z) along yaw for len, w wide; fills, then onBurst(). */
  warnLine(x, y, z, yaw, len, w, dur, onBurst, color = 0xff5d73) {
    const g = new THREE.Group();
    const geo = new THREE.PlaneGeometry(w, len).rotateX(-Math.PI / 2).translate(0, 0, len / 2);
    const edge = new THREE.Mesh(geo, fade(color, 0.22));
    const fillGeo = new THREE.PlaneGeometry(w * 0.9, 1).rotateX(-Math.PI / 2).translate(0, 0.01, 0.5);
    const fill = new THREE.Mesh(fillGeo, fade(color, 0.45));
    g.add(edge, fill);
    g.position.set(x, y + 0.08, z);
    g.rotation.y = yaw;
    const e = this.add(g, dur, (q) => { const k = q.t / q.life; fill.scale.z = Math.max(0.01, len * k); edge.material.opacity = 0.18 + 0.15 * Math.abs(Math.sin(q.t * 10)); });
    e.done = onBurst;
    e.line = { x, z, yaw, len, w }; // (the tests' autopilot steps aside)
    e.geo = geo;
    return e;
  }

  /** A warning strip that lies on uneven ground (ground(x, z): its height), and can be turned while it shows: lay(). */
  warnPath(ground, x, z, yaw, len, w, dur, color = 0xff5d73) {
    const N = 14, strip = (k) => new THREE.PlaneGeometry(w * k, len, 2, N).rotateX(-Math.PI / 2).translate(0, 0, len / 2);
    const g = new THREE.Group(), edge = new THREE.Mesh(strip(1), fade(color, 0.22)), fill = new THREE.Mesh(strip(0.86), fade(color, 0.45));
    g.add(edge, fill);
    // (the plane's rows run from the far end to the near one: the fill grows from the near end)
    const all = fill.geometry.index.count, row = all / N;
    const e = this.add(g, dur, (q) => { const n = Math.min(N, Math.ceil(N * (q.t / q.life))) * row; fill.geometry.setDrawRange(all - n, n); edge.material.opacity = 0.18 + 0.15 * Math.abs(Math.sin(q.t * 10)); });
    e.line = { x, z, yaw, len, w }; // (the tests' autopilot steps aside)
    e.lay = (x, z, yaw) => {
      const s = Math.sin(yaw), c = Math.cos(yaw), y0 = ground(x, z);
      g.position.set(x, y0, z); g.rotation.y = yaw; Object.assign(e.line, { x, z, yaw });
      for (const [m, up] of [[edge, 0.1], [fill, 0.13]]) { const p = m.geometry.attributes.position; for (let i = 0; i < p.count; i++) { const lx = p.getX(i), lz = p.getZ(i); p.setY(i, ground(x + lx * c + lz * s, z - lx * s + lz * c) - y0 + up); } p.needsUpdate = true; }
    };
    e.geo = { dispose: () => { edge.geometry.dispose(); fill.geometry.dispose(); } };
    for (const m of [edge, fill]) m.frustumCulled = false;
    e.lay(x, z, yaw);
    return e;
  }

  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i];
      e.t += dt;
      e.tick?.(e, dt);
      if (e.t >= e.life) {
        e.done?.();
        this.scene.remove(e.obj);
        e.obj.traverse((o) => { if (o.material && !o.material.userData?.shared) o.material.dispose(); });
        e.geo?.dispose();
        this.list.splice(i, 1);
      }
    }
  }

  clear() { for (const e of this.list) this.scene.remove(e.obj); this.list = []; }
}
