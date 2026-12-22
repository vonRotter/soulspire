// The camera near walls, columns, trees and cliffs: the player is put close to scenery all over the vale and in the
// tower, the view is turned all the way round, and he walks past. Measured on the scenery as drawn: is he hidden, is the
// camera inside something, does it jump, and does the view swing up and down by itself?  node tests/camera.mjs [show]
import { open, close, check, done } from './helper.mjs';
const page = await open({ width: 640, height: 360, query: '?gfx=low' });
const res = await page.evaluate(async () => {
  const T = await import('/src/game/terrain.js'), { Vector3, Raycaster } = await import('/node_modules/.vite/deps/three.js').catch(() => import('three'));
  game.loop = () => {}; game.save.god = 'hearth'; game.begin(); game.state = 'play'; game.opening = null;
  const P = game.player, W = game.world, dt = 1 / 60; P.lock = null; game.input.look = { x: 0, y: 0 };
  const ray = new Raycaster(), blocks = (a, b, stone) => {
    const d = b.clone().sub(a), L = d.length(); ray.set(a, d.divideScalar(L)); ray.far = L; ray.camera = game.camera;
    for (const t of W.tiles.values()) { if (Math.max(t.x0 - a.x, a.x - t.x0 - 40, t.z0 - a.z, a.z - t.z0 - 40) > 20) continue; const h = ray.intersectObject(t.g, true).filter((q) => !q.object.material.transparent); if (h.length) return true; }
    if (stone) return false;
    for (let i = 1; i < 12; i++) { const k = i / 12, x = a.x + (b.x - a.x) * k, y = a.y + (b.y - a.y) * k, z = a.z + (b.z - a.z) * k; if (T.heightAt(x, z) > y + 0.05) return true; }
    return false;
  };
  const every = (() => { for (const t of W.tiles.values()) { let all = true; t.g.traverse((m) => { if (m.isMesh && !m.material.transparent && !m.material.userData.see) all = false; }); if (!all) return false; } return !!W.groundTiles[0].m.material.userData.see; })(), opens = () => every; // (every solid thing can open up)
  // where: close to obstacles of every size, and close to the edge of the walkable ground, spread over the map
  let s = 5; const r = () => (s = (s * 16807) % 2147483647) / 2147483647, spots = [];
  const free = (x, z) => T.outside(x, z) < -0.45 && !W.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.42);
  const add = (kind, x, z) => { if (free(x, z) && !spots.some((q) => q.kind === kind && Math.hypot(q.x - x, q.z - z) < 9)) { spots.push({ kind, x, z }); return true; } return false; };
  const want = { thin: 14, thick: 14, edge: 14, tower: 6 }, n = {};
  for (let i = 0; i < 20000 && Object.keys(want).some((k) => (n[k] || 0) < want[k]); i++) {
    const o = W.obstacles[Math.floor(r() * W.obstacles.length)], a = r() * 6.28, kind = o.x > 600 ? 'tower' : i % 3 === 0 ? 'edge' : o.r < 0.7 ? 'thin' : 'thick';
    if ((n[kind] || 0) >= want[kind]) continue;
    let x = o.x + Math.sin(a) * (o.r + 0.5), z = o.z + Math.cos(a) * (o.r + 0.5);
    if (kind === 'edge') { x = o.x; z = o.z; for (let k = 0; k < 60 && T.outside(x, z) < -0.7; k++) { x += Math.sin(a) * 0.5; z += Math.cos(a) * 0.5; } if (T.outside(x, z) < -1.2) continue; }
    if (add(kind, x, z)) n[kind] = (n[kind] || 0) + 1;
  }
  const openly = !!game.solids, out = {}; // (openly: what stands between opens up round him, checked in pictures below)
  let q0 = ''; // (in the tower: his own floor; what is round it are walls and stairs)
  const frame = (o, st) => {
    game.updateCamera(dt); const c = game.camera.position.clone(), head = new Vector3(P.x, P.y + 1.5, P.z), d = c.distanceTo(head), pitch = Math.asin((c.y - head.y) / d);
    if (st.d !== undefined) { o.f++; if (Math.abs(d - st.d) > 0.1) o.jump++; o.worst = Math.max(o.worst, Math.abs(d - st.d)); if (Math.abs(pitch - st.p) > 0.012) o.swing++; if (d < 1.6) o.close++; o.dist += d;
      if (++st.i % 6 === 0) { o.seen++; if (blocks(c, head)) { if (openly && opens()) o.opened++; else o.hidden++; } if (c.y < (q0 === 'tower' ? P.y : T.heightAt(c.x, c.z)) + 0.1) o.under++; let into = false; for (const v of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (blocks(c, new Vector3(c.x + v[0] * 0.12, c.y, c.z + v[1] * 0.12))) into = true; if (into) o.inside++; } }
    st.d = d; st.p = pitch;
  };
  const put = (x, z) => { P.x = x; P.z = z; P.y = T.heightAt(x, z); P.vx = P.vz = 0; game.camSnap = true; W.setTowerView?.(x, z); W.cull(x, z, true); };
  for (const q of spots) {
    q0 = q.kind;
    const o = (out[q.kind] ??= { spots: 0, f: 0, jump: 0, worst: 0, swing: 0, close: 0, dist: 0, seen: 0, hidden: 0, opened: 0, under: 0, inside: 0 }); o.spots++;
    for (const pitch of [0.32]) { game.camPitch = pitch; game.camYaw = 0; put(q.x, q.z); let st = { i: 0 }; for (let i = 0; i < 180; i++) { game.camYaw += (Math.PI * 2) / 180; frame(o, st); }
      // and past it, with the view still
      for (const a of [0.4, 2.5]) { game.camYaw = a * 1.7; st = { i: 0 }; const dx = Math.sin(a), dz = Math.cos(a); let on = false; for (let i = -40; i <= 40; i++) { const x = q.x + dx * i * 0.09, z = q.z + dz * i * 0.09; if (!free(x, z)) { on = false; continue; } if (!on) { put(x, z); st = { i: 0 }; game.updateCamera(dt); on = true; } P.x = x; P.z = z; P.y = T.heightAt(x, z); frame(o, st); } } }
  }
  for (const k in out) { const o = out[k]; o.jumpPct = +(100 * o.jump / o.f).toFixed(1); o.swingPct = +(100 * o.swing / o.f).toFixed(1); o.hiddenPct = +(100 * o.hidden / o.seen).toFixed(1); o.openedPct = +(100 * o.opened / o.seen).toFixed(1); o.underPct = +(100 * o.under / o.seen).toFixed(1); o.insidePct = +(100 * o.inside / o.seen).toFixed(1); o.closePct = +(100 * o.close / o.f).toFixed(1); o.mean = +(o.dist / o.f).toFixed(2); o.worst = +o.worst.toFixed(2); }
  return out;
});
for (const [k, o] of Object.entries(res)) console.log(k.padEnd(6), `spots ${o.spots}, hidden ${o.hiddenPct}%, seen through an opening ${o.openedPct}%, under the ground ${o.underPct}%, inside ${o.insidePct}%, jumps ${o.jumpPct}% (worst ${o.worst} m a frame), swings ${o.swingPct}%, closer than 1.6 m ${o.closePct}%, mean ${o.mean} m`);
for (const [k, o] of Object.entries(res)) {
  check(o.hiddenPct < 0.5 && o.underPct === 0, `${k}: the wizard is never hidden, and the view never under the ground`);
  check(o.worst < 0.25, `${k}: the view never jumps (at most ${o.worst} m a frame)`);
  check(o.swingPct < 12, `${k}: it seldom swings up or down by itself (${o.swingPct}% of the frames)`);
}
check(!page.errors.length, `no console errors ${page.errors.slice(0, 2).join(' ')}`);
await close(page); done();
