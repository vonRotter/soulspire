// The Soulspire (spire.js, keeper.js, ending.js): the door leads in only with three seals; each of the three halls
// keeps its way on shut until it is solved, and can be solved; nowhere in the tower can you get stuck, fall out, or meet
// a wall that is not drawn; the fire near the top, and fading below and above it; each move of the keeper's (its glow,
// its time, what stops it); each part of the fight and what ends it; that neither an army alone nor standing back wins;
// calling the army again in the fight; Gentle; both endings, the changed vale, and all of it after loading; old saves;
// the first look of a new game (the wizard and the spire in the picture); and what the island is told.
// The whole way played by the autopilot is in play.mjs.
// Needs the dev server: npx vite --port 5174 --strictPort (or SPIRE_URL=...)
import { open, close, check, done } from './helper.mjs';

let page = await open();
const setup = () => page.evaluate(async () => {
  const M = await import('/src/game/towermap.js'), K = await import('/src/game/keeper.js'), S = await import('/src/game/spire.js'), A = await import('/src/game/army.js'), X = await import('/src/game/terrain.js'), L = await import('/src/game/layout.js'), C = await import('/src/game/combat.js');
  game.loop = () => {}; game.gfxPinned = true;
  const quiet = new Proxy({}, { get: () => true });
  window.T = {
    M, K, S, A, X, L, C,
    /** A journey with all three seals broken, at the landing. */
    start({ god = 'hearth', army = [], souls = 0, spire = null, gentle = false, seals = 3, spirit = 10 } = {}) {
      const base = game.load.call({ ...game }), s = { ...base, god, army, souls, gentle, respawn: 'landing', lit: { landing: true }, tips: quiet, pile: null, order: 'follow', ended: false };
      s.stats = { ...s.stats, spirit }; s.spire = { ...S.freshSpire(), ...(spire || {}) };
      s.seals = {}; s.altars = {}; ['morrow', 'quill', 'third'].slice(0, seals).forEach((id) => { s.seals[id] = true; s.altars[id] = 'banished'; });
      game.save = s; game.begin(); game.setGentle?.(gentle); game.state = 'play'; game.hitStop = 0; game.shake = 0;
      game.input.fake = { held: new Set(), move: { x: 0, y: 0 } };
    },
    hold(n, held = [], move = { x: 0, y: 0 }, each = null, dt = 1 / 30) { const I = game.input; for (let i = 0; i < n; i++) { I.fake = { held: new Set(held), move }; game.step(dt); if (each?.(i)) break; } I.fake = { held: new Set(), move: { x: 0, y: 0 } }; },
    tap(b) { T.hold(1, [b]); T.hold(1); },
    talk() { let n = 0; while (game.state === 'dialog' && n < 20) { n++; game.dialogNext(); } return n; },
    pass() { for (let i = 0; i < 90 && game.state === 'pass'; i++) T.hold(1); },
    /** Walk (through the stick) straight to a place in the tower; true when there. */
    walk(x, z, n = 240, near = 0.4, dt = 1 / 30) {
      const P = game.player;
      for (let i = 0; i < n; i++) { const dx = x - P.x, dz = z - P.z, l = Math.hypot(dx, dz); if (l < near) return true; if (game.state === 'dialog') T.talk(); const { f, r } = game.camBasis(); T.hold(1, [], { x: (dx * r.x + dz * r.z) / l, y: (dx * f.x + dz * f.z) / l }, null, dt); }
      return Math.hypot(x - P.x, z - P.z) < near;
    },
    /** Into the crown, the fight begun and her words said. */
    fight(o = {}) { T.start({ spire: { stage: 2, met: { door: true, quill: true } }, ...o }); game.toFloor('crown'); const P = game.player; P.x = M.FLOOR.crown.cx; P.z = 6; T.hold(2); T.talk(); return game.keeper; },
    /** You and her, so far apart, along z in the middle; nobody else about. */
    face(d, alone = true) {
      const P = game.player, k = game.keeper, c = M.FLOOR.crown;
      Object.assign(P, { x: c.cx, z: d - 1, vx: 0, vz: 0, face: Math.PI, hp: P.maxHp, stam: P.maxStam ?? 100, stamWait: 0, atk: null, buf: null, cast: null, roll: 0, stun: 0, down: 0, getUp: 0, inv: 0, block: false, parryT: 0, parryCd: 0, drink: 0 });
      k.x = c.cx; k.z = -1; k.face = 0; k.push = { x: 0, z: 0 }; game.camYaw = 0; game.hitStop = 0;
      if (alone) { for (const f of game.foes) { f.alive = false; game.scene.remove(f.obj); } game.foes = []; game.clearShots(); game.fx.clear(); game.helpT = 99; }
    },
  };
});
await page.evaluate(() => localStorage.clear());
await setup();

// ---------- the first look of a new game ----------
const onScreen = () => page.evaluate(() => {
  game.render();
  const cam = game.camera, P = game.player, s = game.world.shrines.find((q) => q.id === 'landing'), V = cam.position.constructor, H = T.X.heightAt;
  cam.updateMatrixWorld();
  const at = (x, y, z) => { const v = new V(x, y, z).project(cam); return { x: +v.x.toFixed(2), y: +v.y.toFixed(2), in: v.z < 1 && Math.abs(v.x) < 0.95 && Math.abs(v.y) < 0.95 }; };
  const see = (x, y, z, m) => game.world.seen(cam.position.x, cam.position.y, cam.position.z, x, y, z, m), d = new V(); cam.getWorldDirection(d);
  return { wizard: at(P.x, P.y + 1, P.z), fire: at(s.x, H(s.x, s.z) + 0.6, s.z), spire: at(0, 16, 6), door: at(0, H(0, 14) + 3, 11), wizardSeen: see(P.x, P.y + 1.2, P.z), spireSeen: see(0, 14, 9, 25), pitch: +(Math.asin(d.y) * 57.3).toFixed(1), dist: +Math.hypot(cam.position.x - P.x, cam.position.y - P.y - 1, cam.position.z - P.z).toFixed(1), at: P.z };
});
await page.evaluate(() => { localStorage.clear(); game.save = { ...game.load(), god: 'hearth' }; game.begin(); game.state = 'play'; game.input.fake = { held: new Set(), move: { x: 0, y: 0 } }; T.hold(1); });
for (const [when, s] of [['the first moment', 0], ['two seconds later', 60]]) {
  if (s) await page.evaluate((n) => T.hold(n), s);
  const v = await onScreen();
  check(v.wizard.in && v.wizardSeen && v.fire.in && v.spire.in && v.spireSeen && v.pitch > -15, `a new game, ${when}: the wizard (${v.wizard.x}, ${v.wizard.y}), the fire (${v.fire.x}, ${v.fire.y}) and the spire (${v.spire.x}, ${v.spire.y}) in the picture, nothing before them, the view level (${v.pitch} degrees, ${v.dist} m off)`);
}

// ---------- what waits inside is not drawn outside ----------
const drawn = await page.evaluate(() => { T.start({ seals: 0 }); game.simulate(0.2); const on = [game.keeper, game.echo, ...game.tellers].map((q) => (q.obj || q.model.group).visible);
  T.start({ seals: 3 }); game.toFloor('crown'); game.simulate(0.2); return { on, top: game.keeper.obj.visible }; });
check(drawn.on.every((v) => !v) && drawn.top, `out in the vale none of the tower's figures is drawn (${drawn.on.filter(Boolean).length} of ${drawn.on.length}), and at the top Alma is`);

// ---------- the door ----------
const door = await page.evaluate(() => {
  const out = [], d = T.L.SPIRE.door;
  for (const seals of [0, 2, 3]) {
    T.start({ seals, army: ['pup', 'moth'] }); const P = game.player; P.x = d.x; P.z = d.z + 1.6; P.face = Math.PI; T.hold(2);
    const o = { seals, label: game.nearUse()?.label || null, y: P.y };
    T.hold(1, ['use']); o.state = game.state; const t0 = game.time; let n = 0; while (game.state === 'pass' && n < 90) { T.hold(1); n++; } o.s = n / 30;
    T.hold(2);
    o.in = game.world.towerFloor?.id || null; o.play = game.state; o.friends = game.friends.filter((c) => T.M.inTower(c.x)).length; o.face = Math.cos(P.face - Math.PI) > 0.9; out.push(o);
  }
  // out by the same door, and in again
  const P = game.player; P.x = T.M.FLOOR.moss.cx; P.z = T.M.VEIL.in + 0.3; T.hold(1); T.pass(); T.hold(2);
  out.push({ out: !T.M.inTower(P.x) && Math.hypot(P.x, P.z) < 40, friends: game.friends.filter((c) => !T.M.inTower(c.x)).length, drawn: game.world.spire.visible });
  return out;
});
check(!door[0].in && !door[1].in && door[0].state === 'play' && door[1].state === 'play' && T3(door[2]), `the door: shut with no seal or two broken, open with three ("${door[2].label}")`);
function T3(o) { return o.in === 'moss' && o.play === 'play'; }
check(door[2].s < 1.2 && door[2].friends === 2 && door[2].face, `in through the light in ${door[2].s.toFixed(1)} s, walking on the same way, both creatures with you`);
check(door[3].out && door[3].friends === 2 && door[3].drawn, 'and out again by the same door, creatures too');

// ---------- the floors: nowhere to fall or be stuck, no wall that is not drawn ----------
const floors = await page.evaluate(() => {
  const M = T.M, W = game.world, H = T.X.heightAt, O = T.X.outside, out = [];
  T.start({ spire: { stage: 0 } }); game.toFloor('moss'); game.simulate(0.1);
  for (const f of M.FLOORS) {
    game.world.setTowerView(f.cx, f.cz); game.world.cull(f.cx, f.cz);
    // a flood over half-metre... quarter cells from the way in, by the game's own rules
    const S = 0.25, N = 66, key = (i, j) => (i + N) * (2 * N + 1) + j + N, free = new Set(), obs = W.obstacles.filter((o) => Math.hypot(o.x - f.cx, o.z - f.cz) < 20), R = 0.45;
    const shut = (x, z) => W.doors.some((d) => { if (d.kind !== 'bars' || Math.hypot(d.a[0] - f.cx, d.a[1] - f.cz) > 20) return false; const lx = d.b[0] - d.a[0], lz = d.b[1] - d.a[1], q = Math.max(0, Math.min(1, ((x - d.a[0]) * lx + (z - d.a[1]) * lz) / (lx * lx + lz * lz))); return Math.hypot(x - d.a[0] - lx * q, z - d.a[1] - lz * q) < d.r + R; });
    for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) { const x = f.cx + i * S, z = f.cz + j * S; if (O(x, z) <= -R * 0.5 + 0.02 && !obs.some((o) => Math.hypot(x - o.x, z - o.z) < o.r + R)) free.add(key(i, j)); }
    const start = M.at(f, f.in, 9.6), seen = (bars) => {
      const st = [[Math.round((start.x - f.cx) / S), Math.round((start.z - f.cz) / S)]], got = new Set([key(...st[0])]); let drop = 0;
      while (st.length) { const [i, j] = st.pop(), y = H(f.cx + i * S, f.cz + j * S); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const k = key(i + a, j + b); if (got.has(k) || !free.has(k)) continue; const x = f.cx + (i + a) * S, z = f.cz + (j + b) * S; if (bars && shut(x, z)) continue; drop = Math.max(drop, Math.abs(H(x, z) - y)); got.add(k); st.push([i + a, j + b]); } }
      return { got, drop };
    };
    const open = seen(false), barred = seen(true), has = (g, p) => { for (let a = -5; a <= 5; a++) for (let b = -5; b <= 5; b++) if (g.has(key(Math.round((p.x - f.cx) / S) + a, Math.round((p.z - f.cz) / S) + b))) return true; return false; };
    // islands: free ground the flood does not reach (you could only be there by being pushed in)
    const cut = [...free].filter((k) => !open.got.has(k)).filter((k, _, all) => all.filter((o) => { const di = Math.abs(Math.floor(o / (2 * N + 1)) - Math.floor(k / (2 * N + 1))), dj = Math.abs((o % (2 * N + 1)) - (k % (2 * N + 1))); return di <= 1 && dj <= 1; }).length > 1), // (a lone quarter-metre spot between two stones is no place)
      lost = cut.length, where = cut.slice(0, 9).map((k) => `${((Math.floor(k / (2 * N + 1)) - N) * S).toFixed(1)},${((k % (2 * N + 1)) - N) * S}`).join(' ');
    const r = { id: f.id, cells: open.got.size, lost, where, drop: +open.drop.toFixed(2) };
    if (!f.crown) { const head = M.at(f, f.out + M.STAIR.sweep, 12.6); r.up = has(open.got, head); r.barred = f.id !== 'gallery' && has(barred.got, head); // (the gallery has no bars)
     r.steep = +open.drop.toFixed(2); }
    const spots = f.id === 'amber' ? M.SCALES : f.id === 'gallery' ? [...M.LOOKS, W.shrineSeat ? M.TOWER_SHRINE : M.TOWER_SHRINE] : f.crown ? M.LAMPS : [];
    r.spots = spots.every((p) => has(open.got, p)) && spots.length;
    // every edge has something drawn: rays out from the walkable edge, at knee height
    const bare = [];
    const wall = (x0, y, z0, x1, z1) => !W.seen(x0, y + 0.35, z0, x1, y + 0.35, z1) || !W.seen(x0, y + 0.8, z0, x1, y + 0.8, z1);
    const passage = (a) => [f.in, f.out].some((b) => b !== null && Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 0.2);
    const R0 = f.crown ? M.CROWN_R : M.HALL;
    for (let k = 0; k < 120; k++) { const a = (k / 120) * Math.PI * 2; if (passage(a)) continue; const p = M.at(f, a, R0 - 0.9), q = M.at(f, a, R0 + 1.4); if (!wall(p.x, f.y, p.z, q.x, q.z)) bare.push(`hall ${Math.round(a * 57.3)}`); }
    if (!f.crown) for (let k = 3; k < 44; k++) { const s = (k / 46) * M.STAIR.sweep, a = f.out + s, y = M.stairY(f, s) + 0.1; for (const dr of [1, -1]) { if (dr < 0 && s > M.STAIR.sweep - 0.2) continue; const p = M.at(f, a, M.STAIR.r + dr * (M.STAIR.w - 0.6)), q = M.at(f, a, M.STAIR.r + dr * (M.STAIR.w + 1.3)); if (!wall(p.x, y, p.z, q.x, q.z)) bare.push(`stair ${Math.round(s * 57.3)} ${dr > 0 ? 'out' : 'in'}`); } }
    // every solid thing has something drawn in it (the two echoes and the fire are drawn live)
    for (const o of obs) { if (W.shrines.some((q) => Math.hypot(q.x - o.x, q.z - o.z) < 0.6) || game.tellers.some((q) => Math.hypot(q.x - o.x, q.z - o.z) < 0.1)) continue; const y = H(o.x + o.r + 0.3, o.z), d = o.r + 0.5; const any = [0, 1, 2, 3].some((i) => { const a = i * 1.57 + 0.4; return [0.3, 0.9].some((h) => !W.seen(o.x + Math.sin(a) * d, f.y + h, o.z + Math.cos(a) * d, o.x - Math.sin(a) * d, f.y + h, o.z - Math.cos(a) * d)); }); if (!any) bare.push(`solid ${(o.x - f.cx).toFixed(1)},${(o.z - f.cz).toFixed(1)}`); }
    r.bare = bare; out.push(r);
  }
  return out;
});
for (const f of floors) {
  check(f.lost === 0 && f.drop < 0.35 && (f.id === 'crown' || (f.up && !f.barred)) && (f.spots === true || f.spots > 0 || f.spots === 0 || f.id === 'moss'), `${f.id}: all its ground hangs together (${f.cells} spots, ${f.lost} cut off${f.lost ? ' at ' + f.where : ''}), no drop (${f.drop} m at most between neighbours)${f.id === 'crown' ? '' : f.id === 'gallery' ? ', the way up open' : ', the way up shut by bars until they rise'}`);
  check(f.bare.length === 0, `${f.id}: every edge and every solid thing is drawn${f.bare.length ? ': NOT ' + f.bare.slice(0, 8).join('; ') + ` (${f.bare.length})` : ''}`);
}
const pushed = await page.evaluate(() => {
  // running and rolling into the edges, every way, from the middle of each floor and from half-way up each stair
  const M = T.M, P = game.player, bad = []; let runs = 0;
  T.start({ spire: { stage: 2, met: { door: 1, quill: 1, third: 1, morrow: 1 }, won: true, choice: 'home' } }); game.toFloor('moss');
  for (const f of M.FLOORS) for (const from of f.crown ? ['hall'] : ['hall', 'stair']) for (let k = 0; k < 16; k++) {
    const p = from === 'hall' ? M.at(f, 0.3, 1.5) : M.at(f, f.out + M.STAIR.sweep * 0.5, M.STAIR.r), a = (k / 16) * Math.PI * 2;
    game.placeInTower(p, a); T.hold(1); const f0 = game.world.towerFloor; game.camYaw = a + Math.PI; runs++;
    let low = 0;
    T.hold(100, [], { x: 0, y: 1 }, (i) => { game.camYaw = a + Math.PI; P.stam = 100; if (i % 25 === 20) game.input.fake.held.add('dodge'); if (game.state === 'pass') return true; if (!M.inTower(P.x)) return true; const g = M.floorAt(P.x); if (P.y < g.y - 0.3 || M.towerAt(P.x, P.z).d > 0.15) low++; return false; });
    if (low) bad.push(`${f.id} ${from} ${k * 22.5}`);
    T.pass();
  }
  return { bad, runs };
});
check(pushed.bad.length === 0, `running and rolling at the edges from the middle of every floor and stair, ${pushed.runs} ways: never outside, never below the floor${pushed.bad.length ? ': NOT ' + pushed.bad.join('; ') : ''}`);

// ---------- the view on the winding stairs: it follows the way you walk, and no lamp, window or wall fills it ----------
const stairs = await page.evaluate(() => {
  const M = T.M, out = [], st = M.STAIR.sweep / M.STAIR.steps, P = game.player;
  for (const f of M.FLOORS.filter((q) => !q.crown)) for (const mode of ['up', 'down', 'turned', 'forward']) {
    T.start({ spire: { stage: 2, met: { door: true, quill: true } } }); game.toFloor(f.id);
    const lamps = []; for (let i = 0; i < M.STAIR.steps; i += 24) { const p = M.at(f, f.out + (i + 0.5) * st, M.STAIR.post); lamps.push([p.x, M.stairY(f, (i + 0.5) * st) + 2.05, p.z]); }
    const lo = 0.06, hi = M.STAIR.sweep * 0.95, from = mode === 'down' ? hi : lo, p = M.at(f, f.out + from, M.STAIR.r);
    Object.assign(P, { x: p.x, z: p.z, vx: 0, vz: 0 });
    const w = M.stairWay(P.x, P.z), s = mode === 'down' ? -1 : 1; game.camYaw = Math.atan2(-w.x * s, -w.z * s); game.camSnap = true; game.lookT = 0;
    const q = { id: f.id, mode, lamp: 99, r: 99, hidden: 0, n: 0, off: 0 };
    const look = () => { const c = game.camera.position, v = M.stairWay(P.x, P.z); q.n++;
      for (const l of lamps) q.lamp = Math.min(q.lamp, Math.hypot(c.x - l[0], c.y - l[1], c.z - l[2]));
      q.r = Math.min(q.r, Math.hypot(c.x - f.cx, c.z - f.cz));
      if (!game.world.seen(c.x, c.y, c.z, P.x, P.y + 1.3, P.z)) q.hidden++;
      if (v && q.n > 3) q.off = Math.max(q.off, 1 - s * (-Math.sin(game.camYaw) * v.x - Math.cos(game.camYaw) * v.z)); };
    if (mode === 'forward') { for (let i = 0; i < 480 && M.towerAt(P.x, P.z).part === 'stair'; i++) { T.hold(1, [], { x: 0, y: 1 }); if (i % 4 === 0) look(); } }
    else for (let a = from; mode === 'down' ? a > lo : a < hi; a += 0.1 * s) { if (mode === 'turned') game.lookT = 9; const g = M.at(f, f.out + a, M.STAIR.r); T.walk(g.x, g.z, 60); look(); }
    q.up = +(P.y - f.y).toFixed(1); out.push(q);
  }
  return out;
});
const of = (m) => stairs.filter((q) => q.mode === m), worst = (l, k, fn = Math.min) => fn(...l.map((q) => q[k])).toFixed(2);
check(stairs.every((q) => q.lamp > 1.1 && q.hidden <= 1), `on every stair the view keeps off the lamps (${worst(stairs, 'lamp')} m at the nearest) and sees the wizard, also turned away by hand`);
check([...of('up'), ...of('down'), ...of('forward')].every((q) => q.r > 12.5 && q.off < 0.3), `walking up or down, it turns with the stair and stays off the tower's wall (${worst([...of('up'), ...of('down'), ...of('forward')], 'r')} m from the middle, the wall at ${11.9})`);
check(of('forward').every((q) => q.up > 11), `the stick held straight forward takes you all the way up (${of('forward').map((q) => q.up).join(', ')} m of 12)`);

// ---------- the echo hall ----------
const echo = await page.evaluate(() => {
  const M = T.M, out = {}, E = game.echo; T.start({ army: ['pup', 'coal'], spire: { met: { door: true } } }); game.toFloor('moss'); const P = game.player;
  out.wait = E.state; T.walk(M.FLOOR.moss.cx, 5); T.talk(); T.hold(2); out.duel = E.state; out.sealed = game.world.tower.mossSeal.on && game.world.tower.mossSeal.fog.visible;
  P.x = M.FLOOR.moss.cx; P.z = 8; T.hold(60, [], { x: 0, y: 0 }, () => { P.hp = P.maxHp; game.input.fake.move = { x: 0, y: -1 }; P.z = Math.max(P.z, 8); }); out.inside = M.inTower(P.x) && P.z < 11;
  E.hp = E.max; game.hurt(E, 20, null, false, { creature: true }); out.creature = E.max - E.hp;
  game.hurt(E, 20, null, false, { staff: true }); out.chip = E.max - E.hp; E.mode = 'stagger'; E.st = 2; const h = E.hp; game.hurt(E, 20, null, false, { staff: true }); out.open = h - E.hp;
  // its gold swing, parried by the guard just before it lands
  E.mode = 'duel'; E.hp = E.max; E.poise = 62; P.x = E.x = M.FLOOR.moss.cx; P.z = 2.2; E.z = 0; P.face = Math.PI; E.face = 0; P.inv = 0; P.hp = P.maxHp; P.stun = 0; P.lock = E; game.rivalStart(E, 'swing');
  for (let i = 0; i < 60 && E.mode === 'melee'; i++) T.hold(1, E.mt < 0.12 ? ['block'] : []); out.parried = E.mode;
  game.friends.forEach((c) => { c.tg = null; }); T.hold(20); out.leave = game.friends.every((c) => c.tg !== E);
  E.mode = 'stagger'; E.st = 3; E.hp = 5; game.hurt(E, 20, null, false, { staff: true, crit: true }); const s0 = game.souls.length; T.talk(); T.hold(80); out.stage = game.save.spire.stage; out.bars = game.world.tower.bars.moss.k; out.seal2 = game.world.tower.mossSeal.on; out.souls = game.souls.length + game.save.souls - s0;
  // up the stair to the next hall, on your feet
  const f = M.FLOOR.moss; T.walk(...Object.values(M.at(f, f.out, 8))); T.walk(...Object.values(M.at(f, f.out, 13.9))); const y0 = P.y; for (let a = 0.15; a < M.STAIR.sweep; a += 0.15) T.walk(...Object.values(M.at(f, f.out + a, M.STAIR.r)), 60, 0.6);
  out.climbed = +(P.y - y0).toFixed(1); let y1, cam; const q = M.at(f, f.out + M.STAIR.sweep, 10); for (let i = 0; i < 1500 && M.floorAt(P.x) === f; i++) { y1 = P.y; cam = [game.camPos.x - P.x, game.camPos.y, game.camPos.z - P.z]; T.walk(q.x, q.z, 1, 0.4, 1 / 300); } out.next = M.floorAt(P.x).id; out.smooth = Math.abs(P.y - y1) + Math.hypot(game.camPos.x - P.x - cam[0], game.camPos.y - cam[1], game.camPos.z - P.z - cam[2]); out.army = game.friends.length; T.hold(30); out.near = game.friends.every((c) => Math.hypot(c.x - P.x, c.z - P.z) < 8); out.state = game.state;
  return out;
});
check(echo.wait === 'wait' && echo.duel === 'duel' && echo.sealed && echo.inside, 'the echo hall: it wakes as you come in, a fog closes the door behind you while it duels');
check(echo.creature === 0 && echo.leave && echo.chip > 0 && echo.chip < 20 && echo.open === 20, `creatures cannot touch the echo and leave it be; your blows hardly bite (${echo.chip} of 20) until it is off balance (${echo.open} of 20)`);
check(echo.parried === 'stagger', 'its gold swing parried: off balance');
check(echo.stage === 1 && echo.bars > 0.9 && !echo.seal2 && echo.souls >= 3, `beaten: the bars rise, the fog goes, and it leaves souls (${echo.souls})`);
check(echo.climbed > 11 && echo.next === 'amber' && echo.smooth < 0.35 && echo.army === 2 && echo.near, `up the stair (${echo.climbed} m) and through the light into the next hall without a jump (you and the view against each other: ${echo.smooth.toFixed(2)} m in that step of 1/300 s), creatures beside you`);

// ---------- the amber hall ----------
const amber = await page.evaluate(() => {
  const M = T.M, W = T.S.WEIGH, out = {}, [a, b] = M.SCALES, go = (o = {}) => { T.start({ spire: { stage: 1, met: { door: true, third: true } }, ...o }); game.toFloor('amber'); game.weigh.drip = 99; return game.player; };
  // alone on one scale: nothing; with nobody to help and no souls: the spring
  let P = go(); P.x = a.x; P.z = a.z; P.mana = 0; T.hold(60, [], undefined, () => { P.x = a.x; P.z = a.z; P.mana = 0; }); out.alone = game.weigh.k; out.needs = game.springNeeded();
  const s = game.world.tower.spring; P.x = s.x + 1.2; P.z = s.z; P.mana = 0; out.label = game.nearUse()?.label; T.tap('use'); out.can = !game.summonBlock(T.A.GOD_ARMY.hearth[0]); out.again = game.springNeeded();
  // the creatures on hold on one, you on the other
  P = go({ army: ['pup', 'coal'] }); P.x = a.x; P.z = a.z; game.armyHome(); T.tap('orderHold'); T.hold(60); P.x = b.x; P.z = b.z; P.inv = 0; P.hp = P.maxHp = 1e4; const t0 = game.time; let foes = 0, hold = 0;
  T.hold(400, [], undefined, () => { P.x = b.x; P.z = b.z; game.weigh.drip = 99; foes = Math.max(foes, game.foes.filter((e) => e.alive && e.kind === 'lampling').length); if (game.save.spire.stage < 2) hold = game.time - t0; return game.save.spire.stage >= 2; });
  out.t = +hold.toFixed(1); out.stage = game.save.spire.stage; out.foes = foes; T.talk(); T.hold(60); out.bars = game.world.tower.bars.amber.k; out.left = game.foes.filter((e) => e.alive && e.kind === 'lampling').length;
  // amber falls: the warning, the blow, not on the scales
  P = go({ army: [] }); const f = M.FLOOR.amber; P.x = f.cx; P.z = f.cz; P.hp = P.maxHp; game.weigh.drip = 0; T.hold(1); out.warn = game.fx.list.find((q) => q.warn)?.life; const h = P.hp; T.hold(Math.ceil(1.4 * 30)); out.hit = h - P.hp;
  game.fx.clear(); P.x = f.cx; P.z = f.cz; P.hp = P.maxHp; P.inv = 0; P.down = P.getUp = P.stun = 0; game.weigh.drip = 0; T.hold(1); T.hold(20, [], { x: 0, y: 1 }); T.hold(24); out.step = P.maxHp - P.hp; game.fx.clear();
  P.x = a.x; P.z = a.z; game.weigh.drip = 0; T.hold(3); out.roof = !game.fx.list.some((q) => q.warn);
  return out;
});
check(amber.alone === 0 && amber.needs && !!amber.label && amber.can && !amber.again, `the amber hall: alone on a scale nothing moves; with no creature and no souls the spring gives enough for one ("${amber.label}")`);
check(amber.stage === 2 && amber.bars > 0.9 && amber.t >= 6 && amber.t < 9 && amber.foes >= 2 && amber.left === 0, `creatures on hold on one scale, you on the other: ${amber.t} s, lamplings come (${amber.foes} at once), and the bars rise`);
check(Math.abs(amber.warn - 1.35) < 0.01 && amber.hit === 12 && amber.step === 0 && amber.roof, `amber falls: a circle ${amber.warn} s ahead, ${amber.hit} if you stay, nothing if you step out, never on the scales`);

// ---------- the gallery: the windows, the fire, fading ----------
const gallery = await page.evaluate(() => {
  const M = T.M, out = {}; T.start({ souls: 9, army: ['pup'], spire: { stage: 1, met: { door: true, third: true } } }); game.toFloor('amber'); let P = game.player;
  const fade = () => { game.hurtPlayer(9999, null, { unblockable: true }); for (let i = 0; i < 200 && game.state !== 'play'; i++) T.hold(1); T.hold(2); P = game.player; };
  fade(); out.low = [game.save.respawn, M.inTower(P.x), game.save.spire.stage, game.save.pile?.n]; 
  T.start({ souls: 9, army: ['pup'], spire: { stage: 2, met: { door: true, third: true } } }); game.toFloor('gallery'); P = game.player; const f = M.FLOOR.gallery; T.hold(60, [], undefined, () => { P.x += Math.sin(f.in + Math.PI) * 0.08; P.z += Math.cos(f.in + Math.PI) * 0.08; return game.state === 'dialog'; }); out.lines = T.talk(); T.hold(2); out.lit = !!game.save.lit.spire; out.foes = game.foes.filter((e) => e.alive && M.inTower(e.x)).length;
  out.looks = M.LOOKS.map((l) => { P.x = l.x; P.z = l.z; T.hold(2); const label = game.nearUse()?.label; T.tap('use'); const talk = game.state; T.hold(60); const c = game.camPos, d = game.camLook, a = Math.atan2(d.x - c.x, d.z - c.z), out2 = Math.hypot(c.x - f.cx, c.z - f.cz) > M.HALL, ok = Math.abs(Math.atan2(Math.sin(a - l.a), Math.cos(a - l.a))) < 0.9; T.talk(); T.hold(2); return !!label && talk === 'dialog' && out2 && ok && game.state === 'play' && !!game.save.spire.looks[l.id]; });
  const s = game.world.shrines.find((q) => q.id === 'spire'); P.x = s.x + s.ox * 1.6; P.z = s.z + s.oz * 1.6; P.hp = 20; T.hold(2); T.tap('use'); T.hold(30); out.rest = [!!P.rest, P.hp === P.maxHp, game.save.respawn]; game.standUp(true);
  // in the fight: you come back here, and the fight is as new
  game.toFloor('crown'); P.x = M.FLOOR.crown.cx; P.z = 6; T.hold(2); T.talk(); const K = game.keeper; K.hp -= 100; game.save.souls = 7; T.hold(2); out.duel = [K.state, game.world.tower.seal.on]; fade();
  out.high = [M.floorAt(P.x).id, K.state, K.hp === K.max, K.phase, game.world.tower.seal.on, game.save.spire.stage, M.floorAt(game.save.pile.x).id, game.foes.filter((e) => e.alive && M.inTower(e.x)).length];
  // up again, straight: no hall to do over, and the souls lie where you fell
  game.toFloor('crown'); P.x = game.save.pile.x; P.z = game.save.pile.z; T.hold(3); T.talk(); T.hold(3); out.back = game.save.souls;
  return out;
});
check(gallery.low[0] === 'landing' && !gallery.low[1] && gallery.low[2] === 1, 'faded below the gallery: back at the landing, the hall you solved still solved');
check(gallery.lit && gallery.lines === 3 && gallery.foes === 0 && gallery.looks.every(Boolean), `the gallery: nobody to fight, the fire lit as you come in, three windows that each look out over their region (${gallery.looks})`);
check(gallery.rest[0] && gallery.rest[1] && gallery.rest[2] === 'spire', 'its fire: rest, and it is where you come back');
check(gallery.duel[0] === 'duel' && gallery.duel[1] && gallery.high[0] === 'gallery' && gallery.high[1] === 'wait' && gallery.high[2] && gallery.high[3] === 1 && !gallery.high[4] && gallery.high[5] === 2 && gallery.high[6] === 'crown' && gallery.high[7] === 0, `faded in the fight: back at the gallery's fire, the fight as new, the halls still solved (${gallery.high})`);
check(gallery.back >= 7, `and your souls lie at the top where you fell (${gallery.back})`);

// ---------- the keeper's moves ----------
const moves = await page.evaluate(() => {
  const K = T.fight(), P = game.player, GOLD = game.keeperGlow.material.color.clone(), out = {};
  const run = (phase, id, act, gentle = false) => {
    game.setGentle(gentle); K.phase = phase; K.rival = T.K.KEEPER_MOVES[phase === 3 ? 'p3' : 'p1']; K.mode = 'duel'; K.pace = 0; K.ringOn = false; K.held = 0; K.hp = Math.round(K.max * (phase === 3 ? 0.3 : 0.95)); game.resetRival(K); K.cool = 99; K.mcool = 99; K.pcool = 99;
    const mv = K.rival.moves[id], d = mv.ring ? 2.4 : Math.min(2.4, mv.reach); T.face(d); const rnd = Math.random; Math.random = () => 0.99; K.mtg = P; game.rivalStart(K, id); Math.random = rnd; // (no held-back blow)
    let t = 0, glow = null, cue = null; const h = P.hp;
    for (let i = 0; i < 240 && K.mode === 'melee' && K.mv === mv; i++) {
      if (i === 12) { const c = game.keeperGlow.material; glow = c.opacity > 0.3 ? (c.color.g > 0.5 ? 'gold' : 'red') : 'none'; }
      let held = [], move = { x: 0, y: 0 };
      if (act === 'guard' && K.mt < 0.1) held = ['block'];
      if (act === 'roll') { if (K.mt < 0.24 && !P.rolled) { P.rolled = true; held = ['dodge']; } move = { x: 0.3, y: -1 }; if (K.mt > 0.24) move = { x: 0, y: 0 }; }
      if (K.cue && cue === null) cue = K.mt;
      P.stam = 100; T.hold(1, held, move, null, 1 / 60); t += 1 / 60;
    }
    P.rolled = false; const r = { t: +t.toFixed(2), glow, cue: cue === null ? null : +cue.toFixed(2), hurt: h - P.hp, mode: K.mode, say: mv.wind, parry: mv.parry, poise: K.poise, full: K.rival.poise };
    K.mode = 'duel'; return r;
  };
  for (const [ph, set] of [[1, 'p1'], [3, 'p3']]) for (const id of Object.keys(T.K.KEEPER_MOVES[set].moves)) { out[`${set} ${id}`] = { stand: run(ph, id, 'stand'), guard: run(ph, id, 'guard'), roll: run(ph, id, 'roll'), gentle: run(ph, id, 'stand', true) }; }
  game.setGentle(false);
  return out;
});
for (const [n, m] of Object.entries(moves)) {
  const w = m.stand.say, gold = m.stand.parry;
  check(Math.abs(m.stand.t - w) < 0.05 && m.stand.glow === (gold ? 'gold' : 'red') && m.stand.hurt > 0 && (gold ? m.stand.cue > 0.2 && m.guard.hurt === 0 && m.guard.mode === 'after' && m.guard.poise < m.guard.full : m.guard.mode !== 'stagger') && m.roll.hurt === 0, `${n}: ${m.stand.glow}, lands after ${m.stand.t} s, ${m.stand.hurt} if you stand there; ${gold ? `a glint ${m.stand.cue} s before, and a guard then takes ${Math.round(m.guard.full - m.guard.poise)} of her ${m.guard.full} balance (three parries, or two and a few blows, make her reel)` : `a guard does not parry it`}; a roll away: 0`);
  check(Math.abs(m.gentle.t - w * 1.5) < 0.05 && m.gentle.hurt < m.stand.hurt, `${n}, Gentle: ${m.gentle.t} s, ${m.gentle.hurt}`);
}
const acts = await page.evaluate(() => {
  const K = T.fight({ army: ['coal', 'pup'] }), P = game.player, out = {}, A = T.K.ACTS;
  const base = () => { game.setGentle(false); K.phase = 1; K.rival = T.K.KEEPER_MOVES.p1; K.mode = 'duel'; game.resetRival(K); K.cool = K.mcool = K.pcool = 99; T.face(8); game.friends.forEach((c, i) => { c.hp = c.max; c.x = P.x + 9; c.z = 5 + i; }); game.save.order = 'hold'; game.holdAt = { x: P.x + 9.5, z: 5, face: 0 }; }; // (out of the way: a creature between you takes a light for you)
  const rnd = Math.random;
  const act = (id, move) => { base(); Math.random = () => 0.99; game.keeperAct(id); Math.random = rnd; const h = P.hp, col = []; let t = 0, seen = 0, waves = 0; T.hold(150, [], move, () => { t += 1 / 60; K.cool = K.mcool = 99; if (K.mode === id && !(K.waves > 0)) seen = t; waves = Math.max(waves, K.mode === id ? K.waves + 1 : 0); }, 1 / 60); return { waves, tell: +seen.toFixed(2), hurt: h - P.hp }; };
  out.lights = act('lights'); out.lightsStep = act('lights', { x: 1, y: 0.0 }); out.beam = act('beam'); out.beamStep = act('beam', { x: 1, y: 0 });
  base(); game.keeperAct('lights'); let n = 0; T.hold(80, [], undefined, () => { n = Math.max(n, game.shots.length); K.cool = 99; }, 1 / 60); out.n = n;
  // the lamp's gaze, on creatures and on you (part 2)
  const gaze = (on, stay) => { base(); K.phase = 2; K.mode = 'lamp'; K.away = true; K.pace = 0; game.gazeT = 99; const c = game.friends[0]; game.friends.forEach((q, i) => { q.x = P.x - 6; q.z = 3 + i * 0.9; }); game.save.order = 'hold'; game.holdAt = { x: P.x - 6, z: 3, face: 0 }; T.hold(5); const q = on === 'army' ? game.armyClump(3) : P, h = P.hp, ch = game.friends.map((v) => v.hp); game.lampGaze(q, on === 'army' ? A.gazeArmy : A.gazeYou); const life = game.fx.list.find((e) => e.warn).life; if (!stay && on === 'army') T.hold(1, ['orderFollow']); T.hold(Math.round(life * 30) + 3, !stay && on === 'army' ? ['orderFollow'] : [], stay || on === 'army' ? undefined : { x: 1, y: 0 }, () => { game.gazeT = 99; game.helpT = 99; }); return { life: +life.toFixed(2), hurt: h - P.hp, army: Math.max(0, ...game.friends.map((v, i) => ch[i] - v.hp)), left: game.friends.length }; };
  out.gazeArmy = gaze('army', true); game.friends.length < 2 && game.spawnCreature('pup', P.x, P.z + 2); out.gazeBack = gaze('army', false); out.gazeYou = gaze('you', true); out.gazeStep = gaze('you', false);
  return out;
});
check(Math.abs(acts.lights.tell - 0.95) < 0.06 && acts.n === 3 && acts.lights.waves === 2 && acts.lights.hurt > 0 && acts.lightsStep.hurt === 0, `slow lights: ${acts.lights.tell} s of raising the lantern, then ${acts.n} at once, and ${acts.n} more aimed anew; ${acts.lights.hurt} if you stand, 0 if you walk aside`);
check(Math.abs(acts.beam.tell - 1.1) < 0.06 && acts.beam.hurt === 25 && acts.beamStep.hurt === 0, `the beam: a red strip ${acts.beam.tell} s ahead, ${acts.beam.hurt} if you stay in it, 0 if you step off`);
check(Math.abs(acts.gazeArmy.life - 2.3) < 0.02 && acts.gazeArmy.army >= 30 && acts.gazeBack.army === 0, `the lamp's gaze on your creatures: ${acts.gazeArmy.life} s ahead, ${acts.gazeArmy.army} to those that stay; called back in time: ${acts.gazeBack.army}`);
check(Math.abs(acts.gazeYou.life - 1.5) < 0.02 && acts.gazeYou.hurt === 24 && acts.gazeStep.hurt === 0, `the gaze on you: ${acts.gazeYou.life} s ahead, ${acts.gazeYou.hurt}, or 0 if you walk off`);

// ---------- the parts of the fight ----------
const parts = await page.evaluate(() => {
  const out = {}, k = T.K.KEEPER; let K = T.fight({ army: ['pup', 'coal'], souls: 0 }); const P = game.player, lamps = Object.values(game.world.tower.lamps), hit = (d, o) => { const h = K.hp; const r = game.hurt(K, d, null, false, o); return h - K.hp; }, staff = { staff: true };
  const still = () => { P.hp = P.maxHp; P.inv = 9; };
  out.max = K.max; out.seal = game.world.tower.seal.on;
  // part 1: whose blows count for what, and who can end it
  K.cool = K.mcool = 99; out.shares = [hit(20, staff), hit(20, {}), hit(20, { creature: true })]; K.mode = 'stagger'; K.st = 5; out.openShare = hit(20, { creature: true }); K.mode = 'duel';
  const floor = Math.round(K.max * k.part2); hit(9999, { creature: true }); out.army1 = K.hp - floor; hit(9999, {}); out.spell1 = K.hp - floor; T.hold(3); out.still1 = K.phase; hit(9999, staff); out.staff1 = K.hp - floor; T.hold(2); out.phase2 = [K.phase, K.away, K.mode]; out.away = hit(50, staff);
  T.hold(110, [], undefined, () => { still(); game.helpT = 99; game.gazeT = 99; }); out.lift = +K.lift.toFixed(1); out.beams = lamps.every((l) => l.lit && l.beamOn && l.ring.visible);
  // part 2: a lamp needs someone in its ring; it stays dark a while; all three at once and she falls
  const put = (q, l) => { q.x = l.x - Math.sin(l.a) * 1.3; q.z = l.z - Math.cos(l.a) * 1.3; }, calm = () => { still(); game.gazeT = 99; game.helpT = 99; };
  for (const f of game.foes) { f.alive = false; game.scene.remove(f.obj); } game.foes = []; game.friends.forEach((c) => { c.x = P.x; c.z = 0; });
  const hold = game.save.order; let t = 0; T.hold(90, [], undefined, () => { calm(); put(P, lamps[0]); t += 1 / 30; return !lamps[0].lit; }); out.snuff = +t.toFixed(1); out.souls = game.souls.length + game.save.souls;
  P.x = T.M.FLOOR.crown.cx; P.z = 0; game.friends.forEach((c) => { c.x = P.x; c.z = 1; }); t = 0; T.hold(500, [], undefined, () => { calm(); P.x = T.M.FLOOR.crown.cx; P.z = 0; game.friends.forEach((c) => { c.x = P.x; c.z = 1; }); t += 1 / 30; return lamps[0].lit; }); out.dark = +t.toFixed(1);
  // (a creature keeping watch at a dark lamp: the time of the others runs slower)
  game.save.order = 'hold'; game.holdAt = { x: lamps[1].x, z: lamps[1].z, face: 0 }; const watch = () => { calm(); P.x = T.M.FLOOR.crown.cx; P.z = 0; game.friends.forEach((c) => put(c, lamps[1])); }; game.lampOut(lamps[1], 6); game.lampOut(lamps[0], T.K.LAMP.dark); t = 0; T.hold(500, [], undefined, () => { watch(); t += 1 / 30; return lamps[0].lit; }); out.watched = +t.toFixed(1);
  game.friends.forEach((c) => { c.x = P.x; c.z = 1; }); lamps[1].lit = true; lamps[1].p = 0; T.hold(2, [], undefined, calm);
  // creatures on hold keep theirs dark as long as they stay; you do the other two
  put(P, lamps[0]); game.armyHome(); P.inv = 9; T.tap('orderHold'); T.hold(80, [], undefined, () => { calm(); put(P, lamps[0]); }); let kept = true;
  put(P, lamps[1]); T.hold(330, [], undefined, () => { calm(); put(P, lamps[1]); if (lamps[0].lit) kept = false; }); out.kept = kept && !lamps[1].lit; put(P, lamps[2]); T.hold(70, [], undefined, () => { calm(); put(P, lamps[2]); return K.mode === 'fallen'; }); out.fell = [K.mode, K.away, K.falls];
  T.hold(10); P.x = K.x; P.z = K.z + 2; P.face = Math.PI; P.inv = 0; T.hold(2); out.crit = game.findCrit()?.kind; const f1 = Math.round(K.max * k.fall1); hit(9999, { creature: true }); out.army2 = K.hp - f1; hit(9999, staff); out.staff2 = K.hp - f1; T.hold(3); out.up = [K.mode, K.away, K.phase, lamps.every((l) => l.lit)];
  // a lampling runs to a dark lamp and lights it, unless it is stopped
  T.hold(60, [], undefined, () => { still(); game.gazeT = 99; game.helpT = 99; }); game.save.order = 'back'; P.x = T.M.FLOOR.crown.cx; P.z = 0; game.armyHome(); game.lampOut(lamps[0], 30); const e = game.addLampling(); T.hold(2); out.goal = e.goal?.lamp === lamps[0]; t = 0; T.hold(400, [], undefined, () => { calm(); P.x = T.M.FLOOR.crown.cx; P.z = 0; lamps[0].dark = Math.max(lamps[0].dark, 9); t += 1 / 30; return lamps[0].lit; }); out.relit = [lamps[0].lit, +t.toFixed(1)]; game.hurt(e, 999, null, true); T.hold(2); out.stopped = !e.alive;
  // the second fall: into part 3
  for (const l of lamps) l.lit && game.lampOut(l, 9); T.hold(2); out.fall2 = K.falls; hit(9999, staff); T.hold(3); out.p3 = [K.phase, K.hp - Math.round(K.max * k.part3), K.ringOn]; 
  P.x = K.x; P.z = K.z + 3; T.hold(120, [], undefined, () => { still(); K.cool = K.mcool = 99; game.helpT = 99; }); const c = T.M.FLOOR.crown, rr = (q) => Math.hypot(q.x - c.cx, q.z - c.cz);
  out.sealed = K.sealed; out.outside = game.friends.every((q) => rr(q) > k.ring); out.army3 = hit(50, { creature: true });
  T.hold(60, [], { x: 0, y: -1 }, () => { still(); K.cool = K.mcool = 99; game.helpT = 99; K.x = c.cx; K.z = 0; }); out.kept3 = rr(P) <= k.ring - 0.4;
  game.attackTarget && (P.lock = K, out.notHer = game.attackTarget() !== K);
  // a lampling at the ring brings her light; off balance, the ring opens to everyone
  K.hp -= 60; K.heals = 0; const e2 = game.addLampling(); const h0 = K.hp; T.hold(400, [], undefined, () => { still(); K.cool = K.mcool = 99; game.helpT = 99; game.friends.forEach((q) => { q.x = c.cx; q.z = 12; }); return K.heals > 0; }); out.brought = K.hp - h0;
  const s0 = game.souls.length + game.save.souls; K.mode = 'duel'; K.poise = 1; P.inv = 0; hit(5, { staff: true, poise: 20 }); T.hold(2, [], undefined, () => still()); out.stag = [K.mode, K.sealed, game.souls.length + game.save.souls - s0]; out.army4 = hit(10, { creature: true });
  hit(9999, { creature: true }); out.army5 = K.hp; hit(9999, {}); out.spell5 = K.hp; hit(9999, staff); out.end = [K.state, game.state, game.save.spire.won, game.save.ended, game.world.tower.seal.on];
  return out;
});
check(parts.seal && parts.shares[0] === 20 && parts.shares[1] < 20 && parts.shares[2] <= 8 && parts.openShare > parts.shares[2], `the fight: the stair closed by a fog; of a blow of 20 your staff does ${parts.shares[0]}, a spell ${parts.shares[1]}, a creature ${parts.shares[2]} (${parts.openShare} when she is off balance); her health ${parts.max} with two creatures`);
check(parts.army1 === 1 && parts.spell1 === 1 && parts.still1 === 1 && parts.staff1 === 0 && parts.phase2[0] === 2 && parts.phase2[1], 'part 1 ends by your staff only (creatures and spells stop just short); then she rises');
check(parts.away === 0 && parts.lift > 4 && parts.beams, `part 2: up in the light (${parts.lift} m) nothing reaches her; three lamps feed it`);
check(Math.abs(parts.snuff - 1.9) < 0.15 && parts.souls >= 2 && parts.dark > 5.5 && parts.dark < 6.5 && parts.watched > 8.5 && parts.watched < 9.8, `someone in a lamp's ring ${parts.snuff} s puts it out (souls come free: ${parts.souls}); it stays dark ${parts.dark} s, or ${parts.watched} s while a creature keeps watch at another`);
check(parts.kept && parts.fell[0] === 'fallen' && !parts.fell[1] && parts.fell[2] === 1, 'creatures on hold keep theirs dark for as long as they stay; all three dark: she falls');
check(parts.crit === 'riposte' && parts.army2 === 1 && parts.staff2 === 0 && parts.up[0] === 'lamp' && parts.up[1] && parts.up[2] === 2 && parts.up[3], 'fallen, she is open to a riposte and to everyone, to half her health; then up again, the lamps lit');
check(parts.goal && parts.relit[0] && parts.relit[1] < 9 && parts.stopped, `a lampling runs to a dark lamp and lights it (${parts.relit[1]} s) unless it is stopped`);
check(parts.fall2 === 2 && parts.p3[0] === 3 && parts.p3[1] === 0 && parts.p3[2], 'the second fall leads to part 3');
check(parts.sealed && parts.outside && parts.army3 === 0 && parts.kept3 && parts.notHer, 'part 3: the ring of light closes round you and her, the creatures outside; they cannot reach her, and look for lamplings instead');
check(parts.brought > 0 && parts.brought < parts.max * 0.03, `a lampling that gets to the ring brings her light (+${parts.brought})`);
check(parts.stag[0] === 'stagger' && !parts.stag[1] && parts.stag[2] === 2 && parts.army4 > 0, 'off balance: the ring opens, creatures reach her too, and two souls slip free');
check(parts.army5 === 1 && parts.spell5 === 1 && parts.end[0] === 'yielded' && parts.end[2] && parts.end[3] && !parts.end[4], 'and only the staff has the last word');

// ---------- not without the army: the best sprint there is, straight from ring to ring, never tired, never hit ----------
const solo = await page.evaluate(() => {
  const go = (gentle, army, speed) => {
    const K = T.fight({ gentle, army, spirit: 1 }), P = game.player, lamps = Object.values(game.world.tower.lamps); K.hp = Math.round(K.max * 0.68); game.keeperRises();
    const calm = () => { P.inv = 9; P.stam = 100; game.gazeT = 99; game.helpT = 99; }; T.hold(95, [], undefined, calm);
    if (army.length) { P.x = lamps[0].x - Math.sin(lamps[0].a) * 1.3; P.z = lamps[0].z - Math.cos(lamps[0].a) * 1.3; game.armyHome(); T.tap('orderHold'); }
    let t = 0, most = 0; T.hold(30 * 60, [], undefined, () => { calm(); t += 1 / 30; most = Math.max(most, lamps.filter((l) => !l.lit).length); if (K.mode === 'fallen') return true;
      const l = lamps.filter((q) => q.lit).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; if (!l) return false;
      const dx = l.x - P.x, dz = l.z - P.z, d = Math.hypot(dx, dz), m = Math.min(speed / 30, Math.max(0, d - l.r)); P.x += dx / d * m; P.z += dz / d * m; return false; });
    return { fell: K.mode === 'fallen', most, t: +t.toFixed(1) };
  };
  const out = { alone: go(false, [], 8.2), gentle: go(true, [], 8.2), with: go(false, ['pup'], 5.4), withGentle: go(true, ['pup'], 5.4) }; game.setGentle(false); return out;
});
check(!solo.alone.fell && !solo.gentle.fell && solo.alone.most === 2 && solo.gentle.most === 2, `alone, a minute of perfect sprinting from lamp to lamp never has more than ${solo.alone.most} dark (Gentle: ${solo.gentle.most})`);
check(solo.with.fell && solo.withGentle.fell, `with one creature on hold at a lamp, walking to the other two is enough (${solo.with.t} s; Gentle ${solo.withGentle.t} s)`);

// ---------- not by the army alone, not by standing back ----------
const alone = await page.evaluate(() => {
  const out = {}, C = T.M.FLOOR.crown;
  const run = (s, o, each) => { const K = T.fight(o), P = game.player; let low = 1; game.save.order = 'attack'; T.hold(s * 30, [], undefined, () => { P.hp = P.maxHp; if (game.state === 'dialog') T.talk(); game.hitStop = 0; each(K, P); low = Math.min(low, K.hp / K.max); return K.state !== 'duel'; }); return { state: K.state, phase: K.phase, low: +low.toFixed(2), n: game.friends.length }; };
  // six creatures that never fall, for four minutes, ordered at her, while you stand by the wall and cannot be hurt
  out.army = run(240, { army: ['pup', 'pup', 'coal', 'moth', 'moth', 'wick'] }, (K, P) => { P.inv = 9; P.x = C.cx; P.z = 12; for (const c of game.friends) c.hp = c.max; if (game.save.order !== 'attack') game.order('attack'); });
  // spells from the far side with magic that never runs out
  out.cast = run(240, { army: [] }, (K, P) => { P.inv = 9; const a = Math.atan2(P.x - K.x, P.z - K.z); P.x = C.cx + Math.sin(a) * 11.5; P.z = C.cz + Math.cos(a) * 11.5; P.mana = 100; P.lock = K.away ? null : K; P.cd = [0, 0]; if (!P.cast && Math.random() < 0.2) game.cast(0); });
  return out;
});
check(alone.army.state === 'duel' && alone.army.phase === 1, `six creatures that never fall, four minutes at her while you stand by: still part ${alone.army.phase}, her health at ${Math.round(alone.army.low * 100)} %`);
check(alone.cast.state === 'duel' && alone.cast.phase === 1, `four minutes of spells from the edge with magic without end: still part ${alone.cast.phase}, her health at ${Math.round(alone.cast.low * 100)} %`);

// ---------- calling the army again in the fight ----------
const rebuild = await page.evaluate(() => {
  const out = [];
  for (const god of ['hearth', 'tide']) {
    const K = T.fight({ god, souls: 0 }), P = game.player, lamps = Object.values(game.world.tower.lamps); let souls = 0; P.mana = 0;
    const free = () => { for (const s of game.souls) if (s.state === 'ground') { s.x = P.x; s.z = P.z; } };
    game.rivalStagger(K, true); T.hold(60, [], undefined, () => { P.inv = 9; free(); }); const a = game.save.souls + game.souls.length;
    K.hp = Math.round(K.max * 0.68); game.keeperRises(); T.hold(95, [], undefined, () => { P.inv = 9; game.helpT = 99; game.gazeT = 99; free(); });
    const m0 = P.mana; for (const l of lamps.slice(0, 2)) { P.x = l.x - Math.sin(l.a) * 1.3; P.z = l.z - Math.cos(l.a) * 1.3; T.hold(70, [], undefined, () => { P.inv = 9; game.helpT = 99; game.gazeT = 99; P.x = l.x - Math.sin(l.a) * 1.3; P.z = l.z - Math.cos(l.a) * 1.3; free(); }); }
    const b = game.save.souls + game.souls.length; T.hold(60, ['summon'], undefined, () => { P.inv = 9; game.helpT = 99; game.gazeT = 99; }); out.push({ god, a, b, mana: Math.round(P.mana), m: Math.round(P.mana - m0), army: game.friends.length });
  }
  return out;
});
for (const r of rebuild) check(r.a >= 2 && r.b >= 6 && r.army >= 1, `${r.god}: with nothing left, one stagger gives ${r.a} souls, two lamps make it ${r.b} (and magic), and a creature is called in the middle of the fight`);

// ---------- Gentle ----------
const gentle = await page.evaluate(() => {
  const K = T.fight({ gentle: true, army: ['pup'] }), lamps = Object.values(game.world.tower.lamps), P = game.player, out = {}; K.hp = Math.round(K.max * 0.68); game.keeperRises(); T.hold(95, [], undefined, () => { P.inv = 9; game.helpT = 99; game.gazeT = 99; });
  game.lampOut(lamps[0], T.K.LAMP.darkGentle); out.dark = lamps[0].dark; for (const l of lamps) l.lit && game.lampOut(l, 13); T.hold(2); out.open = +K.open.toFixed(1); K.mode = 'lamp'; K.falls = 0; for (const l of lamps) l.lit = true; for (let i = 0; i < 6; i++) { game.helpT = 0; T.hold(2, [], undefined, () => { P.inv = 9; }); } out.helpers = game.foes.filter((e) => e.alive && e.kind === 'lampling').length;
  P.inv = 0; game.save.souls = 5; game.hurtPlayer(9999, null, { unblockable: true }); for (let i = 0; i < 200 && game.state !== 'play'; i++) T.hold(1); out.after = [game.save.souls >= 5, game.friends.length]; game.setGentle(false); return out;
});
check(gentle.dark === 6.4 && gentle.open > 8.8 && gentle.helpers === 2 && gentle.after[0] && gentle.after[1] === 1, `Gentle: lamps stay dark ${gentle.dark} s, she lies ${gentle.open} s, at most ${gentle.helpers} lamplings, and a fade costs neither souls nor creatures`);

// ---------- the ending, the changed vale, and after loading ----------
const look = () => page.evaluate(() => { game.fogJump = true; T.hold(3); const u = game.sky.material.uniforms, P = game.player; return { fog: +game.scene.fog.density.toFixed(4), hemi: +game.hemi.intensity.toFixed(2), sun: game.sun.color.getHexString(), top: u.top.value.getHexString(), orb: game.world.spire.userData.orb.visible, rays: !!game.lampRays?.visible, stars: !!game.stars?.visible, mood: game.moodId, things: Object.entries(game.moodThings || {}).filter(([, q]) => q.g.visible).map(([k]) => k).join(), alma: game.keeper.state, open: game.spireOpen(), army: game.friends.length, x: +P.x.toFixed(1), z: +P.z.toFixed(1) }; });
await page.evaluate(() => { T.start({ army: ['pup', 'moth'] }); });
const before = await look();
const ends = {};
for (const [i, id] of ['home', 'light'].entries()) {
  const e = await page.evaluate(([i, id]) => {
    const K = T.fight({ army: ['pup', 'moth', 'coal'] }), P = game.player, out = {}; K.phase = 3; K.pace = 0; K.x = P.x; K.z = P.z - 2; game.hurt(K, 9999, null, false, { staff: true });
    out.lines = T.talk(); out.state = game.state; out.cards = document.querySelectorAll('.menu.choice .light, .choice .light').length; T.hold(20); if (i) T.tap('right'); T.tap('confirm'); out.said = T.talk(); out.watch = game.state; T.hold(270, [], undefined, () => game.state !== 'ending'); out.said2 = T.talk(); out.win = game.state; out.text = document.querySelector('.win')?.textContent || ''; T.hold(5); T.tap('confirm'); T.pass(); T.hold(5); out.after = game.state; out.choice = game.save.spire.choice; out.in = T.M.inTower(P.x); game.store(); return out;
  }, [i, id]);
  const v = await look();
  await page.reload(); await page.waitForFunction(() => !!window.game, null, { timeout: 30000 }); await page.waitForTimeout(800); await page.waitForFunction(() => !!window.game, null, { timeout: 30000 });
  await setup();
  await page.evaluate(() => { game.begin(); game.state = 'play'; game.input.fake = { held: new Set(), move: { x: 0, y: 0 } }; });
  ends[id] = { e, v, r: await look() };
  const { r } = ends[id];
  check(e.lines === 3 && e.state === 'choice' && e.cards === 2 && e.watch === 'ending' && e.win === 'win' && /\d/.test(e.text) && e.choice === id && e.after === 'play' && !e.in && v.army === 3, `the ending "${id}": three lines, two cards, the light changes, the stats ("${e.text.slice(-60)}"), and you walk on in the vale with your creatures`);
  check(v.mood === id && v.things === id && v.fog < before.fog * 0.6 && v.sun !== before.sun && v.top !== before.top && v.hemi > before.hemi && v.orb === (id === 'light') && v.rays === (id === 'light') && v.stars === (id === 'light'), `the vale is another: fog ${before.fog} -> ${v.fog}, sun ${before.sun} -> ${v.sun}, sky ${before.top} -> ${v.top}, the spire's light ${v.orb ? 'turning over the vale, stars' : 'out'}`);
  check(['fog', 'sun', 'top', 'mood', 'orb', 'rays', 'stars', 'things', 'alma'].every((k) => r[k] === v[k]) && r.open, `and the same after loading (fog ${r.fog}, sun ${r.sun}, ${r.things})`);
}
const after = await page.evaluate(() => {
  const K = game.keeper, P = game.player, out = {}; P.x = K.x - 1.2; P.z = K.z + 1.6; T.hold(2); out.seen = K.obj.visible; out.label = game.nearUse()?.label; T.tap('use'); out.lines = T.talk(); out.ask = !!document.querySelector('.overlay.night'); T.hold(3); T.tap('confirm'); T.hold(3); out.stay = game.state; // (her last line asks for another night: the first answer is to stay)
  game.toFloor('crown'); P.x = T.M.FLOOR.crown.cx + 2; P.z = 2; T.hold(3); out.fight = [game.state, K.state, game.world.tower.seal.on]; out.again = game.nearUse()?.label; T.tap('use'); out.choice = game.state; T.hold(3); T.tap('confirm'); T.talk(); T.hold(300, [], undefined, () => game.state !== 'ending'); T.talk(); T.hold(3); T.tap('confirm'); T.pass(); T.hold(3); out.now = [game.moodId, game.state, T.M.inTower(P.x)];
  return out;
});
check(after.seen && !!after.label && after.lines === 3 && after.ask && after.stay === 'play', `Alma sits by the spire's stair afterwards, and asks whether to tell it again ("${after.label}")`);
check(after.fight[0] === 'play' && after.fight[1] === 'free' && !after.fight[2] && !!after.again && after.choice === 'choice' && after.now[0] === 'home' && after.now[1] === 'play' && !after.now[2], `the tower stays open, no second fight, and at the great lamp you may choose again ("${after.again}")`);

// ---------- old saves ----------
const old = await page.evaluate(() => {
  const key = Object.keys(localStorage).find((k) => /soulspire\.v1$/.test(k)), out = {};
  localStorage.setItem(key, JSON.stringify({ god: 'tide', souls: 5, lit: { landing: true }, respawn: 'landing', beaten: true, quill: true, third: true, faded: 1, collected: 9, tips: {}, pile: null, gentle: false, open: {}, flasks: 3, army: ['crab'], altars: { morrow: 'banished', quill: 'banished', third: 'banished' }, seals: { morrow: true, quill: true, third: true }, wells: {}, ended: true }));
  game.save = game.load(); game.begin(); game.state = 'play'; T.hold(2); out.mood = game.moodId; out.keeper = game.keeper.state; out.spire = { ...game.save.spire };
  const P = game.player, d = T.L.SPIRE.door; P.x = d.x; P.z = d.z + 1.6; P.face = Math.PI; T.hold(2); T.tap('use'); T.pass(); T.hold(2); out.in = game.world.towerFloor?.id; out.echo = game.echo.state; game.toFloor('crown'); P.x = T.M.FLOOR.crown.cx; P.z = 6; T.hold(2); T.talk(); out.fight = game.keeper.state;
  return out;
});
check(!old.mood && old.keeper === 'wait' && !old.spire.won && old.in === 'moss' && old.echo === 'wait' && old.fight === 'duel', 'an old save that had ended: the vale as it was, and the tower open to climb and win');
check(page.errors.length === 0, 'no console errors' + (page.errors.length ? ': ' + page.errors.join(' | ') : ''));

// ---------- the island ----------
const K0 = 'p.kid.island.from.soulspire';
const told = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), K0);
await page.evaluate(() => { localStorage.clear(); T.start({ seals: 0 }); game.islandTell('spire'); });
check(await page.evaluate(() => !Object.keys(localStorage).some((k) => k.includes('island.from'))), 'opened on its own: nothing is told');
await close(page);
page = await open({ query: '?profile=kid&name=Kid&return=&lang=en' });
await page.evaluate(() => localStorage.removeItem('p.kid.island.from.soulspire'));
await setup();
const isle = [];
isle.push(await page.evaluate(() => { T.start({ seals: 0, spirit: 0 }); return localStorage.getItem('p.kid.island.from.soulspire'); }));
for (const [ev, how] of [['morrow', 'morrow'], ['quill', 'quill'], ['tansy', 'third']]) {
  await page.evaluate((id) => { const L = T.L, a = L.ALTARS.find((q) => q.rival === id), P = game.player; game.rivalYielded(id); T.talk(); for (const f of game.foes) { f.alive = false; game.scene.remove(f.obj); } game.foes = []; game.friends = []; P.x = a.x; P.z = a.z + 1.5; game.spawnCreature('pup', a.x + 1, a.z + 1); P.mana = 100; T.hold(3); T.tap('use'); T.hold(700, [], undefined, () => { P.hp = P.maxHp; P.inv = 9; for (const f of game.foes) if (f.minion) f.cool = 1e9; if (game.state === 'dialog') T.talk(); return game.save.altars[id] === 'banished'; }); T.talk(); }, how);
  const v = await told(); isle.push(v); check(v?.v === 1 && v.done[ev] > 1.6e12 && Object.keys(v.done).length === isle.length - 1, `the island hears that ${ev} is banished (${Object.keys(v?.done || {})})`);
}
await page.evaluate(() => { const K = T.fight({ spirit: 0 }), P = game.player; K.phase = 3; K.pace = 0; game.hurt(K, 9999, null, false, { staff: true }); });
const spire1 = await told();
check(spire1.done.spire > 0 && !spire1.done.lvl10, 'and of the last fight, the moment it is won');
await page.evaluate(() => { game.save.spire.choice = 'home'; Object.assign(game.save.stats, { vigor: 4, endurance: 3, might: 3, spirit: 3 }); game.recomputeStats(); game.store(); });
const lvl = await page.evaluate(() => game.stats.level);
await page.reload(); await page.waitForTimeout(1500); await page.waitForFunction(() => !!window.game); await setup(); await page.evaluate(() => { game.begin(); });
const all = await told();
check(lvl >= 10 && all.done.lvl10 > 0 && ['morrow', 'quill', 'tansy', 'spire'].every((k) => all.done[k] === spire1.done[k]), `level ${lvl}: told as the save is loaded; the first times stay as they were`);
await page.evaluate((k) => localStorage.removeItem(k), K0);
await page.reload(); await page.waitForTimeout(1500); await page.waitForFunction(() => !!window.game); await setup();
const filled = await told();
check(Object.keys(filled?.done || {}).sort().join() === 'lvl10,morrow,quill,spire,tansy', `a save from before: what it shows was reached is filled in on loading (${Object.keys(filled?.done || {})})`);
await page.evaluate(() => { T.start({ seals: 0 }); game.store(); game.begin(); });
check(JSON.stringify(await told()) === JSON.stringify(filled), 'a new journey takes nothing away');
check(page.errors.length === 0, 'no console errors with a profile' + (page.errors.length ? ': ' + page.errors.join(' | ') : ''));
await close(page);
done();
