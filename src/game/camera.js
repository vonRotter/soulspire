import * as THREE from 'three';
import { Solids, seeThrough, eye } from '../core/trace.js';
import { heightAt } from './terrain.js';
import { inTower } from './towermap.js';

// The view over the wizard's shoulder. It hangs on a point by his head and is held off it at a distance. What stands in
// the way is looked for in the scenery as drawn (core/trace.js):
//   - a wall, a rock or a cliff: the view glides in before it, and a little sooner than it must (it feels for the wall
//     beside it too, so turning along one does not jerk); it goes out again more slowly. Close in, it rises a little.
//   - something thin (a column, a tree, a post): the view stays, and what hides the wizard opens up (seeThrough).
const HOLD = 0.3, CLOSE = 3.3; // HOLD: how far off a wall the view stays; CLOSE: how near it comes at most
const FEEL = [[0, 0], [0.16, 0.25], [-0.16, 0.25], [0.34, 0.8], [-0.34, 0.8], [0.6, 1.7], [-0.6, 1.7]]; // beside it (radians), and how much farther a wall there may let it be

/** Glide from a towards b: it starts and stops softly (a spring that does not swing), in about t seconds, at most `fast` a second. */
function glide(V, vel, a, b, t, fast, dt) {
  const w = 2 / t, x = w * dt, e = 1 / (1 + x + 0.48 * x * x + 0.235 * x * x * x), d = Math.max(-fast * t, Math.min(fast * t, a - b)), q = (V[vel] + w * d) * dt;
  V[vel] = (V[vel] - w * q) * e;
  return a - d + (d + q) * e;
}

export const CameraMixin = {
  /** The solid scenery, for the view (once the world stands). */
  makeSolids() {
    const W = this.world; this.solids = new Solids();
    for (const t of W.tiles.values()) { this.solids.add(t.g, t.x0 - 6, t.z0 - 6, t.x0 + 46, t.z0 + 46); t.g.traverse((m) => { if (m.isMesh) seeThrough(m.material); }); }
    seeThrough(W.groundTiles[0].m.material); // (all the ground is one material)
    const b = new THREE.Box3().setFromObject(W.spire); this.solids.add(W.spire, b.min.x, b.min.z, b.max.x, b.max.z);
    this.view = { dist: this.camDist, distV: 0, lift: 0, liftV: 0, up: 0, upV: 0, x: 0, y: 0, z: 0, fresh: true };
  },

  /** The ground under the view. In the tower that is the floor he stands on: its walls and stairs are scenery there. */
  floorBehind(x, z) { return inTower(this.player.x) ? this.player.y - 0.6 : heightAt(x, z); },

  /** From the head (x,y,z) backwards at a yaw and pitch: how far the view can be. */
  roomBehind(x, y, z, yaw, pitch, max) {
    const c = Math.cos(pitch), dx = Math.sin(yaw) * c, dy = Math.sin(pitch), dz = Math.cos(yaw) * c;
    let t = this.solids.cast(x, y, z, dx, dy, dz, max + HOLD);
    // (a great beast is no scenery, but the view does not go inside one either)
    for (const B of this.beasts || []) if (B.solid && B.solid.r > 1 && Math.abs(B.x - x) + Math.abs(B.z - z) < 24) {
      const ox = x - B.x, oz = z - B.z, a = dx * dx + dz * dz || 1e-6, b = ox * dx + oz * dz, q = b * b - a * (ox * ox + oz * oz - (B.solid.r + 0.25) ** 2);
      if (q <= 0 || b >= 0) continue;
      const s = (-b - Math.sqrt(q)) / a; if (s > 0 && s < t && y + dy * s < heightAt(B.x, B.z) + B.solid.h) t = s;
    }
    // the ground (a slope or a cliff): walk along it, then halve in to where it is met
    const under = (s) => this.floorBehind(x + dx * s, z + dz * s) + 0.35 > y + dy * s;
    for (let s = 0.5; s < t; s += 0.5) if (under(s)) { let a = s - 0.5, b = s; for (let i = 0; i < 6; i++) { const m = (a + b) / 2; if (under(m)) b = m; else a = m; } t = Math.min(t, a + HOLD); break; }
    return Math.max(0, t - HOLD);
  },

  /** The room for the view, felt for all round: something narrow in the way does not count (it opens up instead). */
  feelBehind(x, y, z, yaw, pitch, max) {
    const at = (a) => this.roomBehind(x, y, z, yaw + a, pitch, max), t = FEEL.map(([a]) => at(a));
    const beside = Math.min(t[1], t[2]), one = Math.max(t[1], t[2]);
    // narrow: it blocks the middle (or one side) while there is room on both sides of it, one and a half metres apart or so
    const wideL = Math.max(t[2], t[4]), wideR = Math.max(t[1], t[3]);
    if (Math.min(wideL, wideR) > Math.min(t[0], beside) + 0.6) { const open = Math.min(wideL, wideR); for (let i = 0; i < 3; i++) t[i] = Math.max(t[i], open); }
    let room = max; FEEL.forEach(([, slack], i) => { room = Math.min(room, t[i] + (i ? slack * Math.min(1, t[i] / 2.5) : 0)); });
    return { room, one };
  },

  /** The view behind the wizard (updateCamera, when nothing else has the view). */
  follow(dt) {
    const P = this.player, V = this.view, snap = this.camSnap || V.fresh, f = this.camBasis().f; V.fresh = false;
    // the point it hangs on: his head, gliding after him (slower up and down: steps and stairs)
    const kx = snap ? 1 : 1 - Math.exp(-dt * 14), ky = snap ? 1 : 1 - Math.exp(-dt * 9);
    V.x += (P.x - V.x) * kx; V.z += (P.z - V.z) * kx; V.y += (P.y + 1.45 - V.y) * ky;
    const pitch = this.camPitch, max = this.camDist + (this.camFar || 0); // (camFar: farther off while a great beast is up: beasts.js)
    const flat = this.feelBehind(V.x, V.y, V.z, this.camYaw, pitch, max).room;
    // no room behind: look down from higher up
    const low = Math.min(1, Math.max(0, (4.6 - flat) / 3.2)), lift = low * low * (3 - 2 * low) * Math.max(0, 0.75 - pitch);
    V.lift = snap ? lift : glide(V, 'liftV', V.lift, lift, 0.45, 0.6, dt);
    const p = pitch + V.lift, room = Math.max(CLOSE, V.lift > 0.02 ? this.feelBehind(V.x, V.y, V.z, this.camYaw, p, max).room : flat);
    if (snap) V.distV = V.liftV = 0;
    V.dist = snap ? room : glide(V, 'distV', V.dist, room, room < V.dist ? 0.16 : 0.5, room < V.dist ? 9 : 4, dt);
    const c = Math.cos(p), d = V.dist;
    this.camPos.set(V.x + Math.sin(this.camYaw) * c * d, V.y + Math.sin(p) * d, V.z + Math.cos(this.camYaw) * c * d);
    // over the ground it stands on: it begins to rise before a slope it is turning towards, and is never under one
    const over = (a, less) => { const w = this.camYaw + a; return this.floorBehind(V.x + Math.sin(w) * c * d, V.z + Math.cos(w) * c * d) + 0.45 - less - this.camPos.y; };
    const up = Math.max(0, Math.min(3, Math.max(over(0, 0), over(0.18, 0.25), over(-0.18, 0.25), over(0.4, 0.9), over(-0.4, 0.9))));
    V.up = snap ? up : Math.max(0, glide(V, 'upV', V.up, up, up > V.up ? 0.14 : 0.5, 7, dt)); this.camPos.y += V.up;
    this.camPos.y = Math.max(this.camPos.y, this.floorBehind(this.camPos.x, this.camPos.z) + 0.3);
    // it looks a little ahead of him, less so when it is close
    const near = d / max; this.camLook.set(V.x + f.x * 1.6 * near, V.y + 0.1, V.z + f.z * 1.6 * near);
  },

  /** What the scenery needs to know to open up: where the view is and whom it looks at. */
  seeWho() { const P = this.player; eye.uEye.value.copy(this.camera.position); if (this.viewCam || this.state === 'title' || this.state === 'god') eye.uWho.value.set(0, -9999, 0); else eye.uWho.value.set(P.x, P.y + 1.1, P.z); },
};
