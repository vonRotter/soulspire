// The connected world: each region reachable from the hub in any order (without passing another region's rival),
// shortcuts closed from the hub's side and opened from the far side (and kept), the secrets, no invisible walls,
// the camps, the third region and the sealed spire, and old saves.
// Needs the dev server: npx vite --port 5174 --strictPort (or SPIRE_URL=...)
import { open, close, check, done } from './helper.mjs';

const page = await open();
await page.evaluate(() => { localStorage.clear(); game.save = { ...game.save, god: 'hearth' }; game.begin(); });

// ---- reachability: from the hub's shrine to each region's shrine, wells, secret and rival's door, walking only
// in the hub and that region, with every rival's arena left out (so no other region and no boss is passed) ----
const reach = await page.evaluate(async () => {
  const F = await import('/tests/flood.js');
  const L = await import('/src/game/layout.js');
  const T = await import('/src/game/terrain.js');
  const WW = await import('/src/game/world.js');
  const W = game.world, hub = WW.shrineSeat(L.SHRINES.find((s) => s.id === 'landing'), 2.4);
  const inSummit = (x, z) => Math.hypot(x - L.SUMMIT.x, z - L.SUMMIT.z) < L.SUMMIT.r;
  const arena = (x, z) => T.inArena(x, z) || T.inRead(x, z) || inSummit(x, z);
  const doors = { ruins: [L.ARENA.gate[0] - 1.5, L.ARENA.gate[1]], library: [L.READ.x, L.READ.gateZ + 2.5], terraces: [L.SUMMIT.gate.x - 2.5, L.SUMMIT.gate.z - 0.5] };
  const out = {};
  for (const reg of ['ruins', 'library', 'terraces']) {
    const m = F.walkMask(W, (x, z) => arena(x, z) || !['hub', reg].includes(F.regionAt(x, z)));
    const f = F.flood(m, hub.x, hub.z);
    const r = { shrine: f.at(...[L.SHRINES.find((s) => s.region === reg || s.id === reg)].map((s) => [s.x, s.z])[0]), door: f.at(...doors[reg]) };
    r.wells = L.WELLS.filter((w) => w.region === reg).map((w) => f.at(w.x, w.z));
    r.secret = f.at(...[L.SECRETS.find((s) => s.region === reg)].map((s) => [s.x, s.z])[0]);
    // the far end: the rival's altar, through the arena (doors as they are: the ring's back bars are opened for this)
    const bars = W.barsK; W.barsK = 1;
    const fa = F.flood(F.walkMask(W, (x, z) => !['hub', reg].includes(F.regionAt(x, z))), hub.x, hub.z);
    W.barsK = bars;
    const alt = L.ALTARS.find((a) => a.region === reg);
    r.altar = fa.at(alt.x, alt.z);
    for (const k of Object.keys(r)) r[k] = Array.isArray(r[k]) ? r[k].map(Math.round) : Math.round(r[k]);
    out[reg] = r;
  }
  // the hub on its own: the spire's door and the hub's well, and each region's sign
  const mh = F.walkMask(W, (x, z) => F.regionAt(x, z) !== 'hub');
  const fh = F.flood(mh, hub.x, hub.z);
  out.hub = { spire: Math.round(fh.at(L.SPIRE.door.x, L.SPIRE.door.z + 1.8)), well: Math.round(fh.at(L.WELLS[0].x, L.WELLS[0].z)), signs: L.SIGNS.map((s) => Math.round(fh.at(s.x + Math.sign(-s.x) * 2.5, s.z + Math.sign(-s.z) * 2.5))) };
  // the third region whole: its summit (the rival's arena) and the altar beyond it
  const mt = F.walkMask(W, (x, z) => !['hub', 'terraces'].includes(F.regionAt(x, z)));
  const ft = F.flood(mt, hub.x, hub.z);
  const alt = L.ALTARS.find((a) => a.rival === 'third');
  out.third = { summit: Math.round(ft.at(L.SUMMIT.x, L.SUMMIT.z)), altar: Math.round(ft.at(alt.x - 2, alt.z)) };
  return out;
});
const SPEED = 5.4; // the wizard's walking speed (m/s)
for (const reg of ['ruins', 'library', 'terraces']) {
  const r = reach[reg];
  const ok = [r.shrine, r.door, r.secret, ...r.wells].every(Number.isFinite);
  check(ok, `${reg}: shrine, wells, secret and the rival's door reachable from the hub through the hub and ${reg} alone, no arena crossed (${JSON.stringify(r)})`);
  check(r.altar / SPEED > 60 && r.altar / SPEED < 120, `${reg}: from the hub's shrine to the far end (the rival's altar) is a walk of ${Math.round(r.altar / SPEED)} s at full speed (${r.altar} m; the rival's door at ${Math.round(r.door / SPEED)} s)`);
}
check(Object.values(reach.hub).flat().every(Number.isFinite), `the hub: the spire's door, the hub's well and each region's sign are reachable (${JSON.stringify(reach.hub)})`);
check(Number.isFinite(reach.third.summit) && Number.isFinite(reach.third.altar), `the third region: its summit (the arena) and the altar site are reachable (${JSON.stringify(reach.third)})`);

// ---- the spire: sealed (three seals, none open), you cannot go in, and its door says so ----
const spire = await page.evaluate(async () => {
  const L = await import('/src/game/layout.js');
  const { t } = await import('/src/core/i18n.js');
  const P = game.player, I = game.input, d = L.SPIRE.door, out = {};
  for (const f of game.foes) f.alive = false;
  out.seals = Object.keys(game.world.seals).sort().join();
  out.shut = Object.values(game.world.seals).every((s) => !s.open);
  P.x = d.x; P.z = d.z + 2; P.face = Math.PI; game.camYaw = 0; game.step(1 / 30);
  out.hint = game.placeHint() === t('p.sealed') && game.hud.prompt.textContent.includes(t('p.sealed'));
  I.fake = { held: new Set(), move: { x: 0, y: 1 } };
  game.simulate(2); I.fake = null;
  out.stoppedAt = +P.z.toFixed(2);
  out.held = P.z > d.z - 0.3;
  return out;
});
check(spire.seals === 'morrow,quill,third' && spire.shut, `the spire has three seals, all shut (${JSON.stringify(spire)})`);
check(spire.held, 'walking into the spire\'s door, you stay outside');
check(spire.hint, 'the door says it is sealed');

// ---- shortcuts: closed from the hub's side (no way across, nothing to use, a word that it opens from elsewhere),
// opened from the far side, a short way after; kept after reloading ----
const sc = await page.evaluate(async () => {
  const F = await import('/tests/flood.js');
  const { t } = await import('/src/core/i18n.js');
  const T = await import('/src/game/terrain.js');
  const P = game.player, out = [];
  for (const f of game.foes) f.alive = false;
  const arenas = (x, z) => T.inArena(x, z) || T.inRead(x, z);
  for (const s of game.world.shortcuts) {
    const r = { id: s.id };
    const f0 = F.flood(F.walkMask(game.world, arenas), s.hub[0], s.hub[1]);
    r.closedToUse = Math.round(f0.at(s.use.x, s.use.z));
    r.straight = Math.round(Math.hypot(s.use.x - s.hub[0], s.use.z - s.hub[1]));
    // at the hub's side: nothing to use, and the word that it opens from the other side
    P.x = s.hub[0]; P.z = s.hub[1]; game.step(1 / 30);
    r.hubUse = !!game.nearUse();
    r.hubHint = game.placeHint() === t('p.otherSide') && game.hud.prompt.textContent.includes(t('p.otherSide'));
    // from the far side: open it
    P.x = s.use.x; P.z = s.use.z; game.step(1 / 30);
    const u = game.nearUse();
    r.farLabel = u?.label;
    u?.act();
    game.simulate(2.5);
    r.saved = !!JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /soulspire\.v1$/.test(k)))).open[s.id];
    const f1 = F.flood(F.walkMask(game.world, arenas), s.hub[0], s.hub[1]);
    r.openToUse = Math.round(f1.at(s.use.x, s.use.z));
    P.x = s.hub[0]; P.z = s.hub[1]; game.step(1 / 30);
    r.hubHintAfter = game.placeHint();
    out.push(r);
  }
  return out;
});
for (const r of sc) {
  check(r.closedToUse > r.straight * 4 + 30 && !r.hubUse && r.hubHint, `${r.id}: closed from the hub's side: no way across, nothing to use there, and it says it opens from elsewhere (${JSON.stringify(r)})`);
  check(!!r.farLabel && r.saved, `${r.id}: opened from the far side (${r.farLabel}), and saved`);
  check(r.openToUse < r.straight * 2.5 + 6 && r.hubHintAfter === '', `${r.id}: once open, a short way across from the hub's side`);
}

// ---- secrets: off the way, each holds souls or a flask, taken once ----
const sec = await page.evaluate(async () => {
  const L = await import('/src/game/layout.js');
  const P = game.player, out = [];
  // how far a point is from the routes through the regions (the ways a child walks)
  const segD = (x, z, [ax, az], [bx, bz]) => { const lx = bx - ax, lz = bz - az, t = Math.max(0, Math.min(1, ((x - ax) * lx + (z - az) * lz) / (lx * lx + lz * lz))); return Math.hypot(x - ax - lx * t, z - az - lz * t); };
  const routeD = (x, z) => Math.min(...Object.values(L.ROUTES).flatMap((r) => r.slice(1).map((b, i) => segD(x, z, r[i], b))));
  for (const s of L.SECRETS) {
    const r = { id: s.id, kind: s.kind, off: +routeD(s.x, s.z).toFixed(1) };
    const souls0 = game.save.souls, max0 = game.maxFlasks;
    P.x = s.x + 0.8; P.z = s.z; game.step(1 / 30);
    const u = game.nearUse(); r.label = u?.label; u?.act();
    game.simulate(3);
    r.souls = game.save.souls - souls0; r.flasks = game.maxFlasks - max0;
    game.step(1 / 30); r.again = !!game.nearUse();
    out.push(r);
  }
  return out;
});
for (const r of sec) {
  const what = r.kind === 'cache' ? r.souls >= 5 && r.flasks === 0 : r.flasks === 1;
  check(r.off > 5 && !!r.label && what && !r.again, `${r.id}: ${r.off} m off the way, holds ${r.kind === 'cache' ? `${r.souls} souls` : 'one more flask'}, taken once (${JSON.stringify(r)})`);
}

// ---- the camps: every foe's home on walkable ground outside the arenas, a few to a camp, the camps apart ----
const camps = await page.evaluate(async () => {
  const L = await import('/src/game/layout.js');
  const T = await import('/src/game/terrain.js');
  const bad = [], sizes = [];
  for (const c of L.CAMPS) {
    sizes.push(c.foes.length);
    for (const f of c.foes) if (T.outside(f.x, f.z) > -0.3 || T.inArena(f.x, f.z) || T.inRead(f.x, f.z)) bad.push(`${c.id}:${f.kind}`);
  }
  let closest = Infinity;
  const mid = (c) => [c.foes.reduce((a, f) => a + f.x, 0) / c.foes.length, c.foes.reduce((a, f) => a + f.z, 0) / c.foes.length];
  for (let i = 0; i < L.CAMPS.length; i++) for (let j = i + 1; j < L.CAMPS.length; j++) { const [ax, az] = mid(L.CAMPS[i]), [bx, bz] = mid(L.CAMPS[j]); closest = Math.min(closest, Math.hypot(ax - bx, az - bz)); }
  const per = {}; for (const c of L.CAMPS) per[c.region] = (per[c.region] || 0) + c.foes.length;
  return { bad, max: Math.max(...sizes), closest: +closest.toFixed(1), per, spawned: game.foes.filter((f) => !f.guard).length, guards: game.foes.filter((f) => f.guard).length, total: sizes.reduce((a, b) => a + b, 0) };
});
check(camps.bad.length === 0 && camps.spawned === camps.total, `every foe stands on walkable ground outside the arenas, and all are spawned (${JSON.stringify(camps)})`);
check(camps.max <= 3 && camps.closest > 8 && Object.values(camps.per).every((n) => n <= 12), 'camps of at most three, apart from each other, twelve at most a region (over the larger regions)');

// ---- no invisible walls: wherever the walkable space ends, you can see why. Just beyond its edge (0.6 to 1.75 m
// out) the ground is never flat at the height of the nearest walkable ground: it rises or falls, or a rock, wall or
// tree stands there (obstacles). Checked with the shortcuts shut and open. ----
const walls = await page.evaluate(async () => {
  const T = await import('/src/game/terrain.js');
  const G = T.GRID, S = 0.5, NX = Math.round((G.x1 - G.x0) / S) + 1, NZ = Math.round((G.z1 - G.z0) / S) + 1;
  const obst = game.world.obstacles, out = { points: 0, flat: [] };
  const nearObstacle = (x, z) => obst.some((o) => Math.abs(o.x - x) < o.r + 1.5 && Math.abs(o.z - z) < o.r + 1.5 && Math.hypot(o.x - x, o.z - z) < o.r + 1.5);
  for (const on of [false, true]) {
    for (const s of game.world.shortcuts) T.setShortcutOpen(s.id, on);
    const O = new Float32Array(NX * NZ);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NX; i++) O[j * NX + i] = T.outside(G.x0 + i * S, G.z0 + j * S);
    for (let j = 4; j < NZ - 4; j++) for (let i = 4; i < NX - 4; i++) {
      const o = O[j * NX + i];
      if (o < 0.6 || o > 1.75) continue;
      const x = G.x0 + i * S, z = G.z0 + j * S, h = T.heightAt(x, z);
      // the height of the nearest walkable ground (the closest cells within 2 m)
      let dh = Infinity, bd = Infinity;
      for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) {
        if (O[(j + b) * NX + i + a] > -0.2) continue;
        const d = a * a + b * b, v = Math.abs(T.heightAt(G.x0 + (i + a) * S, G.z0 + (j + b) * S) - h);
        if (d < bd) { bd = d; dh = v; } else if (d === bd) dh = Math.min(dh, v);
      }
      if (!Number.isFinite(dh)) continue;
      out.points++;
      const slope = Math.hypot(T.heightAt(x + 0.5, z) - T.heightAt(x - 0.5, z), T.heightAt(x, z + 0.5) - T.heightAt(x, z - 0.5));
      // a thin sliver (under 1.25 m out) only counts when it is quite flat; farther out, the ground must have moved
      const flat = o < 1.25 ? dh < 0.15 && slope < 0.3 : dh < 0.4 && slope < 0.5;
      if (flat && !nearObstacle(x, z)) out.flat.push([x, z, +dh.toFixed(2), on ? 'open' : 'shut']);
    }
  }
  for (const s of game.world.shortcuts) T.setShortcutOpen(s.id, !!game.save.open[s.id]);
  out.n = out.flat.length; out.flat = out.flat.slice(0, 12);
  return out;
});
check(walls.points > 5000 && walls.n === 0, `no invisible walls: beyond every edge of the walkable space the ground rises or falls, or something stands there (${walls.points} points, ${walls.n} flat: ${JSON.stringify(walls.flat)})`);

// ---- after reloading: the shortcuts are still open, the secrets still taken, the found flask kept ----
const before = await page.evaluate(() => ({ max: game.maxFlasks, secrets: Object.keys(game.save.secrets).sort().join() }));
await page.reload();
await page.waitForFunction(() => !!window.game, null, { timeout: 30000 });
const after = await page.evaluate(async () => {
  const L = await import('/src/game/layout.js');
  game.begin();
  const P = game.player, out = { open: game.world.shortcuts.map((s) => !!game.save.open[s.id] && game.shortcutWalkable(s.id)), max: game.maxFlasks, secrets: Object.keys(game.save.secrets).sort().join() };
  out.offered = L.SECRETS.some((s) => { P.x = s.x + 0.8; P.z = s.z; game.step(1 / 30); return !!game.nearUse(); });
  return out;
});
check(after.open.length === 3 && after.open.every(Boolean), `after reloading, all three shortcuts are still open (${JSON.stringify(after)})`);
check(after.secrets === before.secrets && after.max === before.max && !after.offered, 'after reloading, the secrets stay taken and the found flask is kept');

// ---- an old save (the one-valley world): at the hub's shrine with what it had; the souls on the ground come back ----
const old = await page.evaluate(() => {
  const key = Object.keys(localStorage).find((k) => /soulspire\.v1$/.test(k));
  localStorage.setItem(key, JSON.stringify({ god: 'tide', souls: 4, collected: 20, faded: 2, lit: { landing: true, ruins: true }, respawn: 'ruins', beaten: true, pile: { x: 0, z: -60, n: 5 }, tips: {}, gentle: false }));
  return key;
});
await page.reload();
await page.waitForFunction(() => !!window.game, null, { timeout: 30000 });
const mig = await page.evaluate(() => {
  const s = game.save;
  game.begin(); game.step(1 / 30);
  const P = game.player, sh = game.world.shrines.find((q) => q.id === 'landing');
  return { world: s.world, respawn: s.respawn, souls: s.souls, pile: s.pile, god: s.god, beaten: s.beaten, lit: Object.keys(s.lit).filter((k) => s.lit[k]).sort().join(), open: s.open, near: +Math.hypot(P.x - sh.x, P.z - sh.z).toFixed(1), state: game.state, bars: game.world.barsK };
});
check(mig.world === 2 && mig.respawn === 'landing' && mig.near < 4 && mig.state === 'play', `an old save starts at the hub's shrine (${JSON.stringify(mig)})`);
check(mig.souls === 9 && !mig.pile && mig.god === 'tide' && mig.beaten && mig.lit === 'landing,ruins' && mig.bars > 0.5, 'it keeps what it had: god, Morrow beaten (the bars up), shrines lit, and the souls it left on the ground');

check(page.errors.length === 0, 'no console errors' + (page.errors.length ? ': ' + page.errors.join(' | ') : ''));
await close(page);
done();
