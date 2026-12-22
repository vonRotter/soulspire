// The grass (src/game/grass.js): it grows on the meadows and never on a road, a floor or in a rock, its roots are on the
// ground, it bends away from the wizard, it is thinner on simple graphics, and what it costs.  node tests/grass.mjs
import { open, close, check, done } from './helper.mjs';
const page = await open({ width: 640, height: 360, query: '?gfx=high' });
const r = await page.evaluate(async () => {
  const T = await import('/src/game/terrain.js'), Y = await import('/src/game/layout.js'), W = game.world, M = W.meadow, { nx, nz } = T.gridHeights(), G = T.GRID, cells = W.whatGrows(), o = { grown: 0, bad: {} };
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const d = cells[(j * nx + i) * 3]; if (!(d > 0)) continue; o.grown++; const x = G.x0 + i, z = G.z0 + j, s = T.shapeAt(x, z);
    if (['road', 'stone', 'flag', 'wood'].includes(s.ground)) o.bad.floor = (o.bad.floor || 0) + 1;
    if (T.outside(x, z, true) > 2.2) o.bad.cliff = (o.bad.cliff || 0) + 1;
    if (T.inArena(x, z) || T.inRead(x, z) || Math.hypot(x - Y.SUMMIT.x, z - Y.SUMMIT.z) < Y.SUMMIT.r) o.bad.arena = (o.bad.arena || 0) + 1;
    if (W.obstacles.some((q) => q.r > 0.6 && Math.hypot(q.x - x, q.z - z) < q.r - 0.15)) o.bad.rock = (o.bad.rock || 0) + 1;
  }
  game.save.god = 'hearth'; game.begin(); game.state = 'play'; game.opening = null; game.loop = () => {};
  const P = game.player; P.x = -20; P.z = 20; P.y = T.heightAt(P.x, P.z); game.updateCamera(1 / 60);
  const time = (n) => { const gl = game.renderer.getContext(), px = new Uint8Array(4), t = []; for (let i = 0; i < n; i++) { const a = performance.now(); game.render(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); t.push(performance.now() - a); } t.sort((a, b) => a - b); return +t[n >> 1].toFixed(1); };
  game.render(); const on = time(15), vis = M.group.visible; const wg = game.walkGrass; game.walkGrass = () => { M.group.visible = false; }; const off = time(15); game.walkGrass = wg;
  const c0 = performance.now(); for (let i = 0; i < 200; i++) game.walkGrass(1 / 60); o.cpu = +((performance.now() - c0) / 200).toFixed(3);
  game.friends.push({ x: P.x + 2, z: P.z, alive: true }); game.walkGrass(1 / 60); o.friend = M.u.uBend.value.some((v) => v.x === P.x + 2); game.friends.pop();
  o.ms = [on, off]; o.bend = M.u.uBend.value.map((v) => v.toArray().map((q) => +q.toFixed(1)))[0]; o.high = M.near.geometry.instanceCount + M.far.geometry.instanceCount; game.setGfx('low'); o.low = [M.near.geometry.instanceCount, M.far.visible]; o.lowMs = time(9); M.group.visible = false; game.walkGrass = () => { M.group.visible = false; }; o.lowOff = time(9); o.vis = vis;
  return o;
});
check(r.grown > 15000 && !Object.keys(r.bad).length, `grass on ${r.grown} m² of the vale, none on a road, a floor, an arena, a cliff or in a rock ${JSON.stringify(r.bad)}`);
check(r.vis && r.bend[0] === -20 && r.bend[1] === 20 && r.bend[2] > 1, 'it bends away where the wizard stands');
check(r.friend, 'and where his creatures walk');
check(r.low[0] < r.high / 5 && !r.low[1], `simple graphics draw ${r.low[0]} blades instead of ${r.high}`);
check(r.cpu < 1, `the computer's part costs ${r.cpu} ms a frame`);
console.log(`     drawn in software: full graphics ${r.ms[0]} ms a frame with grass, ${r.ms[1]} without; simple ${r.lowMs} and ${r.lowOff}`);
check(!page.errors.length, `no console errors ${page.errors.slice(0, 2).join(' ')}`);
await close(page); done();
