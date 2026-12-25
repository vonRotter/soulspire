// The three foes that belong to one region each: the Tollkin's bell (ruins), the Gobbletome in its pile (library), and
// the Amberhorn's charge (terraces); where they stand in the vale, and that no region is only Mosslings.
// Needs the dev server: npx vite --port 5174 --strictPort
import { open, close, check, done } from './helper.mjs';

const page = await open();
await page.evaluate(() => {
  localStorage.clear();
  game.save = { ...game.save, god: 'hearth' };
  game.begin();
  // a bare field: no foes but the ones a test sets up, the wizard on open ground in the hub (east of the spire's crag,
  // flat and clear for 9 m to each side, 17 m ahead and 27 m behind)
  const I = game.input;
  window.T = {
    B: { x: 28, z: 2 },
    fresh(kinds = []) {
      for (const f of game.foes) { f.alive = false; game.scene.remove(f.obj); }
      game.foes = []; game.hitStop = 0; game.shake = 0; game.tips = [];
      for (const k of Object.keys(game.save.tips)) delete game.save.tips[k];
      const P = game.player;
      Object.assign(P, { x: T.B.x, z: T.B.z, face: Math.PI, hp: 100, stam: 100, stamWait: 0, mana: 100, atk: null, buf: null, cast: null, roll: 0, stun: 0, down: 0, getUp: 0, inv: 0, block: false, parryT: 0, parryCd: 0, drink: 0, lock: null, chainT: 0, afterRoll: 0, afterSprint: 0, rest: null });
      game.camYaw = 0; // the camera looks along -z (where the wizard faces)
      I.fake = { held: new Set(), move: { x: 0, y: 0 } };
      return kinds.map(([kind, dx, dz, extra]) => { const e = game.makeFoe(kind, P.x + dx, P.z + dz, extra || {}); game.foes.push(e); return e; });
    },
    /** Hold these buttons (and move) for n steps of 1/30 s. */
    hold(n, held = [], move = { x: 0, y: 0 }, each = null) {
      for (let i = 0; i < n; i++) { I.fake.held = new Set(held); I.fake.move = move; game.hitStop = 0; game.step(1 / 30); each?.(i); }
      I.fake.held = new Set();
    },
    /** One press: down for a step, then up. */
    tap(b) { T.hold(1, [b]); T.hold(1); },
    passive(e) { e.cool = 1e9; e.state = 'chase'; e.notice = 1; return e; },
  };
});

// ---------- the Tollkin ----------
const toll = await page.evaluate(() => {
  const P = game.player, out = {};
  let [m, b] = T.fresh([['moss', 0, -6, { face: 0 }], ['toll', 1, -9, { face: 0 }]]);
  T.passive(m); T.passive(b); m.hp = 12; m.poise = 5; m.poiseWait = 99; b.tollT = 0.2; game.tolls = 0;
  T.hold(10); out.wind = b.state === 'wind' && b.pose === 'toll'; out.tip = !!game.save.tips.toll;
  T.hold(50); out.tolls = game.tolls; out.healed = m.hp; out.poise = m.poise === m.maxPoise; out.selfHp = b.hp === b.max;
  // it keeps behind its friend, well away from you
  T.hold(90, [], undefined, () => { b.tollT = 9; m.cool = 1e9; P.hp = 100; }); out.far = Math.hypot(b.x - P.x, b.z - P.z) - Math.hypot(m.x - P.x, m.z - P.z);
  // nobody hurt: it does not ring
  [m, b] = T.fresh([['moss', 0, -6], ['toll', 1, -9]]); T.passive(m); T.passive(b); b.tollT = 0; game.tolls = 0; T.hold(70, [], undefined, () => { m.cool = 1e9; }); out.idle = game.tolls;
  // any blow stops the mallet
  [m, b] = T.fresh([['moss', 6, -6], ['toll', 0, -1.6]]); T.passive(m); T.passive(b); m.hp = 12; game.startMove(b, 'toll', { x: P.x, z: P.z, who: P }); T.hold(5); game.tolls = 0;
  game.hurt(b, 4, null, false, { poise: 3, staff: true }); out.stopped = b.state !== 'wind'; T.hold(40, [], undefined, () => { m.cool = 1e9; b.cool = 1e9; b.tollT = 9; }); out.noToll = game.tolls === 0 && m.hp === 12;
  // alone it fights: the bell in your face when you stand close, its sound from afar
  [b] = T.fresh([['toll', 0, -1.8]]); b.state = 'chase'; b.notice = 1; b.cool = 0; T.hold(3); out.near = b.mv === b.def.moves.burst;
  [b] = T.fresh([['toll', 0, -8]]); b.state = 'chase'; b.notice = 1; b.cool = 0; T.hold(3); out.away = b.mv === b.def.moves.clang;
  return out;
});
check(toll.wind && toll.tip && toll.tolls === 1 && toll.healed === 12 + 14 && toll.poise && toll.selfHp, `the Tollkin rings: the hurt Mossling mends a third (12 to ${toll.healed}) and stands firm again; what it does is told once`);
check(toll.far > 2.5, `it keeps behind its friend (${toll.far?.toFixed(1)} m further off than the Mossling)`);
check(toll.idle === 0, 'with nobody hurt it does not ring');
check(toll.stopped && toll.noToll, 'any blow stops its mallet, and nobody mends');
check(toll.near && toll.away, 'alone it fights: a burst round it up close, its sound thrown from afar');

// ---------- the Gobbletome ----------
const tome = await page.evaluate(() => {
  const P = game.player, out = {};
  let [e] = T.fresh([['tome', 0, -5, { face: 0 }]]);
  T.hold(30); out.still = e.state === 'idle' && e.hide === 1; out.noAim = !game.targets().includes(e); T.tap('lock'); out.lock = P.lock === e;
  T.hold(26, [], { x: 0, y: 1 }); T.hold(3); out.bites = e.state === 'wind' && e.pose === 'snap'; out.open = e.hide < 0.5; out.aim = game.targets().includes(e); out.tip = !!game.save.tips.tome;
  // three bites: gold, gold, red
  const seen = []; let last = null; P.hp = 1e4; T.hold(80, [], undefined, () => { if (e.state === 'wind' && e.mv !== last) { last = e.mv; seen.push(e.mv.parry ? 'gold' : 'red'); } P.hp = 1e4; P.stun = 0; }); out.seen = seen.slice(0, 3).join();
  // found out: a blow from the front while it hides counts as a backstab
  [e] = T.fresh([['tome', 0, -2.2, { face: 0 }]]); T.hold(5); const c = game.findCrit(); out.crit = c?.kind; out.critIt = c?.e === e; T.tap('light'); T.hold(40); out.critHp = e.max - e.hp;
  // a spell wakes it from afar
  [e] = T.fresh([['tome', 0, -7, { face: 0 }]]); game.hurt(e, 5, null, false, {}); out.woken = e.state !== 'idle';
  // home again it is a pile of books again
  [e] = T.fresh([['tome', 0, -12, { face: 0 }]]); e.state = 'home'; e.hide = 0; e.notice = 0; T.hold(60); out.again = e.state === 'idle' && e.hide === 1;
  return out;
});
check(tome.still && tome.noAim && !tome.lock, 'a Gobbletome is a still pile of books: nothing locks on to it');
check(tome.bites && tome.open && tome.aim && tome.tip, 'beside it, it opens and bites (gold), and is explained once');
check(tome.seen === 'gold,gold,red', `three bites in one go: ${tome.seen}`);
check(tome.crit === 'backstab' && tome.critIt && tome.critHp >= 46, 'found out before it bites, it takes a backstab from the front');
check(tome.woken && tome.again, 'a spell wakes it from afar; back home it is a pile of books again');

// ---------- the Amberhorn ----------
const horn = await page.evaluate(() => {
  const P = game.player, out = {};
  const run = (step) => {
    const [e] = T.fresh([['horn', 0, -8, { face: 0 }]]); e.state = 'chase'; e.notice = 1; e.cool = 1e9;
    game.startMove(e, 'charge', { x: P.x, z: P.z, who: P }); out.strip ??= game.fx.list.some((f) => f.line);
    let k = 0; T.hold(150, [], undefined, (i) => { if (e.state === 'charge') k++; if (step && e.state === 'wind' && e.t < 0.3) { P.x = T.B.x + 2.2; } e.cool = 1e9; if (e.state === 'rest' && out.pass === undefined && step) out.pass = e.z - P.z; });
    return { hp: P.hp, k, e };
  };
  const a = run(false); out.hit = 100 - a.hp; out.ran = a.k;
  const b = run(true); out.side = 100 - b.hp;
  // into something solid: it knocks itself silly
  { const [e] = T.fresh([['horn', 0, -8, { face: 0 }]]); e.state = 'chase'; e.notice = 1; e.cool = 1e9; const o = { x: T.B.x, z: T.B.z - 3, r: 0.8 }; game.world.obstacles.push(o); game.crashes = 0;
    P.x += 3; game.startMove(e, 'charge', { x: T.B.x, z: T.B.z, who: { x: T.B.x, z: T.B.z, alive: true } }); T.hold(48, [], undefined, () => { if (game.crashes && out.silly === undefined) { out.silly = e.state; out.rip = e.ripost; } }); out.crash = game.crashes; game.world.obstacles.splice(game.world.obstacles.indexOf(o), 1); }
  // staggered while it paws the ground: no charge, and the strip goes
  { const [e] = T.fresh([['horn', 0, -8, { face: 0 }]]); e.state = 'chase'; game.startMove(e, 'charge', { x: P.x, z: P.z, who: P }); T.hold(5); game.foeStagger(e); T.hold(2); out.gone = !game.fx.list.some((f) => f.line) && e.state === 'stagger'; }
  // with you at its side it trots off, turns, and charges again
  { const [e] = T.fresh([['horn', 0, -2, { face: 0 }]]); e.state = 'away'; e.t = 1.5; e.notice = 1; let far = 0; T.hold(60, [], undefined, () => { far = Math.max(far, Math.hypot(e.x - P.x, e.z - P.z)); if (e.state === 'wind' && e.pose === 'charge') out.again = true; }); out.runup = far; }
  // up close: a gold toss, to parry
  { const [e] = T.fresh([['horn', 0, -2, { face: 0 }]]); out.toss = e.def.moves.toss.parry && !e.def.moves.charge.parry; game.foeDown(e); }
  return out;
});
check(horn.strip && horn.hit >= 18 && horn.ran > 10, `the Amberhorn charges along a red strip and knocks you over (${horn.hit} health)`);
check(horn.side === 0 && horn.pass > 0.5, 'a step aside at the last moment: it runs by');
check(horn.crash === 1 && horn.silly === 'stagger' && horn.rip > 1, 'into something solid it knocks itself silly (a riposte)');
check(horn.again && horn.runup > 5, `with you at its side it trots off for a new run-up (${horn.runup?.toFixed(1)} m)`);
check(horn.gone && horn.toss, 'thrown off balance as it paws, it does not come, and its strip is gone; up close its toss can be parried');

// ---------- the vale ----------
const vale = await page.evaluate(async () => {
  const { CAMPS } = await import('/src/game/layout.js'), { outside } = await import('/src/game/terrain.js');
  const by = {}; let off = 0;
  for (const c of CAMPS) for (const f of c.foes) { (by[c.region] ||= {})[f.kind] = (by[c.region][f.kind] || 0) + 1; if (outside(f.x, f.z) > -0.5) off++; }
  game.rebuildFoes?.();
  return { by, off, n: CAMPS.reduce((n, c) => n + c.foes.length, 0) };
});
console.log('  ' + JSON.stringify(vale.by));
check(vale.by.ruins.toll === 2 && vale.by.library.tome === 2 && vale.by.terraces.horn === 3 && vale.off === 0, 'each region has its own foe, all on open ground');
check(Object.values(vale.by).every((r) => r.moss <= Object.values(r).reduce((a, b) => a + b, 0) * 0.6) && vale.n <= 33, `no region is only Mosslings, and the vale is as sparse as before (${vale.n} foes)`);

check(page.errors.length === 0, 'no console errors' + (page.errors.length ? ': ' + page.errors.slice(0, 2).join(' | ') : ''));
await close(page); done();
