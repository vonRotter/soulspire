// The third rival: Tansy on the Amber Terraces' summit (src/game/rival3.js). The fog walls seal the circle; each of
// her moves shows its tell (gold: parry it; red: it cannot be parried; amber: from afar) for as long as it should; her
// amber holds your feet (walking and rolling) and your spells clear it; her swarm follows its target, goes for
// creatures in amber, and is swatted by the staff; her honey burst lands on a crowd; her shell turns quick blows
// and a heavy blow cracks it; poise; the half-health change; the yield (the hooks, the save, old saves, the summit's
// guard staying away); fading in the fight (back at the terraces' shrine, the duel reset); Gentle mode.
// Needs the dev server: npx vite --port 5174 --strictPort (or SPIRE_URL=...)
import { open, close, check, done } from './helper.mjs';


const page = await open();
await page.evaluate(() => { localStorage.clear(); game.save = { ...game.save, god: 'hearth' }; game.begin(); });

// a fresh duel: foes away, the wizard in the circle, the dialog read, then the duel set up as the test wants it
const installDuel = () => page.evaluate(() => {
  window.duel = (o = {}) => {
    const P = game.player, T = game.third;
    game.state = 'play'; game.hud.menu(null); game.hitStop = 0;
    game.save.third = false; game.save.lit.terraces = true; game.save.respawn = 'terraces';
    game.resetVale(); for (const f of game.foes) f.alive = false;
    for (const f of game.friends) game.scene.remove(f.obj); game.friends = [];
    Object.assign(P, { hp: P.maxHp, stam: 100, mana: 100, inv: 0, atk: null, cast: null, roll: 0, stun: 0, down: 0, getUp: 0, block: false, buf: null, parryT: 0, parryCd: 0, drink: 0 });
    P.x = 196.5; P.z = 61; P.face = Math.PI / 2; game.step(1 / 30);
    while (game.state === 'dialog') game.dialogNext();
    T.cool = 99; T.pcool = 99; T.mcool = 99; T.x = o.x ?? 200; T.z = o.z ?? 62; T.face = -Math.PI / 2;
    P.x = o.px ?? 197.5; P.z = o.pz ?? 62; P.face = Math.atan2(T.x - P.x, T.z - P.z);
    return T;
  };
});
await installDuel();

// ---- the fog walls: open while she waits, sealed in the duel (in and out both ways), gone once she yields ----
const fog = await page.evaluate(async () => {
  const F = await import('/tests/flood.js');
  const L = await import('/src/game/layout.js');
  const P = game.player, T = game.third, I = game.input, out = {};
  for (const f of game.foes) f.alive = false;
  out.before = { state: T.state, walls: game.summit.walls.every((w) => w.visible), sealed: game.summit.sealed };
  P.x = 186; P.z = 58.5; game.step(1 / 30);
  out.outside = T.state;
  P.x = 196.5; P.z = 61; game.step(1 / 30);
  out.intro = T.state === 'intro' && game.state === 'dialog' && game.summit.sealed;
  while (game.state === 'dialog') game.dialogNext();
  out.duel = T.state === 'duel' && game.targets().includes(T) && P.lock === T;
  // try to walk out west through the way in, and east to the altar
  T.cool = 99; T.pcool = 99; T.mcool = 99;
  for (const [sx, sz, mv, face] of [[193.5, 60, { x: 0, y: 1 }, -Math.PI / 2], [213, 63.5, { x: 0, y: 1 }, Math.PI / 2]]) {
    P.x = sx; P.z = sz; P.face = face; P.lock = null; game.camYaw = face + Math.PI;
    I.fake = { held: new Set(), move: mv };
    for (let i = 0; i < 90; i++) { P.inv = 9; T.x = 203; T.z = 62; T.mode = 'duel'; T.cool = 99; game.step(1 / 30); }
    I.fake = null;
    // which side of the wall's line: inside (towards the circle) is positive
    const d = game.world.doors.filter((q) => q.kind === 'fog' && q.closed() && Math.hypot(q.a[0] - P.x, q.a[1] - P.z) < 6)[0];
    (out.walk ??= []).push(d ? +((P.x - d.a[0]) * d.inside[0] + (P.z - d.a[1]) * d.inside[1]).toFixed(2) : null);
  }
  // and no way out at all: a flood from the middle stays on the summit
  const f = F.flood(F.walkMask(game.world), L.SUMMIT.x, L.SUMMIT.z);
  out.outside2 = [f.at(186, 58.5), f.at(226, 66.5)].map((v) => (Number.isFinite(v) ? Math.round(v) : 'none'));
  return out;
});
check(fog.before.walls && !fog.before.sealed && fog.before.state === 'wait' && fog.outside === 'wait', `the fog walls stand at the summit's way in and the altar way, open while she waits (${JSON.stringify(fog.before)})`);
check(fog.intro && fog.duel, 'walking into the circle starts the duel: her words, the walls seal, she is locked on');
check(fog.walk.every((v) => v > 0.3) && fog.outside2.every((v) => v === 'none'), `sealed: walking at the way in or the way to the altar, you stay inside, and there is no way out (${JSON.stringify(fog)})`);

// ---- her close moves: the tell (gold or red glow), how long the wind-up lasts, and parrying ----
const close3 = await page.evaluate(async () => {
  const { RIVAL3 } = await import('/src/game/rival3.js');
  const P = game.player, out = {};
  for (const id of ['crook', 'slam']) {
    const T = duel();
    game.rivalStart(T, id);
    const mv = T.mv, r = { wind: +T.mwind.toFixed(2), base: mv.wind };
    game.step(1 / 30);
    r.glow = game.thirdGlow.material.color.getHex().toString(16);
    // raise the guard just before it lands
    let t = 0;
    while (T.mode === 'melee' && t < 3) { if (T.mt < 0.1 && !P.block) { game.input.fake = { held: new Set(['block']), move: { x: 0, y: 0 } }; } game.step(1 / 30); t += 1 / 30; if (T.mv !== mv) break; }
    game.input.fake = null;
    r.landed = +t.toFixed(2);
    r.mode = T.mode; r.hp = P.hp;
    out[id] = r;
  }
  out.p2 = Object.keys(RIVAL3.p2.moves).join();
  out.p1 = Object.keys(RIVAL3.p1.moves).join();
  return out;
});
check(close3.crook.glow === 'ffc23a' && Math.abs(close3.crook.wind - 0.55) < 0.01, `the crook sweep glows gold and winds up for 0.55 s (${JSON.stringify(close3.crook)})`);
check(close3.crook.mode === 'stagger' && close3.crook.hp === 100, 'a guard raised just in time parries the crook: she reels (open to a riposte), no harm');
check(close3.slam.glow === 'ff4a38' && Math.abs(close3.slam.wind - 1) < 0.01, `the lantern slam glows red and winds up for 1 s (${JSON.stringify(close3.slam)})`);
check(close3.slam.mode !== 'stagger' && close3.slam.hp < 100, 'the slam cannot be parried: the guard does not throw her off, and it gets through');
check(close3.p1 === 'crook,crook2,slam,slam2' && close3.p2.includes('crook3'), `two gold sweeps (a third at half health), the red slam, and (met second or third) sweeps that end in it (${close3.p1} / ${close3.p2})`);

// ---- the slam leaves amber at her feet; amber holds your feet (walking and rolling); Flame Ring melts it ----
const amber = await page.evaluate(async () => {
  const { AMBER } = await import('/src/game/rival3.js');
  const P = game.player, I = game.input, out = {};
  const T = duel();
  game.rivalStart(T, 'slam'); P.x = 194; P.z = 62; // (out of its reach)
  for (let i = 0; i < 40; i++) { game.step(1 / 30); }
  out.slamPool = T.pools.some((p) => Math.hypot(p.x - T.x, p.z - T.z) < 1.5);
  // walk for a second on clean ground, then in a pool
  const walk = (x, z) => { P.x = x; P.z = z; P.face = 0; game.camYaw = Math.PI; T.x = 210; T.z = 70; T.cool = 99; T.mode = 'duel'; T.pcool = 99; T.mcool = 99; P.lock = null; I.fake = { held: new Set(), move: { x: 0, y: 1 } }; for (let i = 0; i < 15; i++) { P.inv = 9; game.step(1 / 30); } I.fake = null; return Math.hypot(P.x - x, P.z - z); };
  for (const p of [...T.pools]) p.life = 0; game.step(1 / 30);
  out.clean = +walk(200, 58).toFixed(2);
  const pool = game.amberPool(200, 58, 3); for (let i = 0; i < 12; i++) game.step(1 / 30);
  out.stuck = +walk(200, 57.5).toFixed(2);
  out.slow = AMBER.slow;
  // a roll in amber is short
  const roll = (x, z) => { P.x = x; P.z = z; P.stam = 100; P.face = 0; game.doRoll({ x: 0, z: 1 }); const x0 = P.x, z0 = P.z; for (let i = 0; i < 13; i++) game.step(1 / 30); return Math.hypot(P.x - x0, P.z - z0); };
  out.rollStuck = +roll(200, 57.5).toFixed(2);
  for (const p of [...T.pools]) p.life = 0; game.step(1 / 30);
  out.rollClean = +roll(200, 57.5).toFixed(2);
  // Flame Ring melts the amber round you
  game.amberPool(200, 60, 2.2); game.amberPool(196, 63, 2.2); game.amberPool(208, 68, 2.2); for (let i = 0; i < 12; i++) game.step(1 / 30);
  P.x = 199; P.z = 61.5; P.mana = 100; P.cd = [0, 0]; game.cast(1);
  for (let i = 0; i < 40; i++) { P.inv = 9; game.step(1 / 30); }
  out.melted = T.pools.map((p) => [Math.round(p.x), Math.round(p.z)]);
  out.tip = !!game.save.tips.amber;
  return out;
});
check(amber.slamPool, 'the slam leaves a pool of amber at her feet');
check(amber.stuck < amber.clean * 0.6 && amber.stuck > amber.clean * 0.35, `in amber you walk at about half speed (${amber.stuck} m against ${amber.clean} m in half a second)`);
check(amber.rollStuck < amber.rollClean * 0.85, `and roll shorter (${amber.rollStuck} m against ${amber.rollClean} m)`);
check(amber.melted.length === 1 && amber.melted[0][0] === 208 && amber.tip, `Flame Ring melts the amber round you, not farther off (left: ${JSON.stringify(amber.melted)}), and the tip says how`);

// ---- her moves from afar: each one's glow and wind-up; globs where you stand (circles), the swarm, the burst ----
const far = await page.evaluate(async () => {
  const { MOVES3 } = await import('/src/game/rival3.js');
  const P = game.player, out = {}, rnd = Math.random;
  const pickAt = { lob: 0.05, swarm: 0.55, burst: 0.97 };
  for (const id of ['lob', 'swarm', 'burst']) {
    const T = duel({ x: 207, z: 62, px: 198, pz: 62 });
    Math.random = () => pickAt[id]; T.cool = 0; T.pcool = 99; T.mcool = 99;
    game.step(1 / 30);
    Math.random = rnd;
    const r = { mode: T.mode, glow: game.thirdGlow.material.color.getHex().toString(16), wind: +T.wind.toFixed(2), base: MOVES3[id].wind };
    const warns0 = game.fx.list.filter((e) => e.warn).length;
    let t = 0; while (T.mode === id && t < 3) { P.inv = 0.5; game.step(1 / 30); t += 1 / 30; }
    r.took = +t.toFixed(2);
    const warns = game.fx.list.filter((e) => e.warn);
    r.circles = warns.length - warns0; r.r = warns[0] ? +warns[0].warn.r.toFixed(1) : 0;
    r.onYou = warns.some((e) => Math.hypot(e.warn.x - P.x, e.warn.z - P.z) < 1.5);
    r.fill = warns[0] ? +warns[0].life.toFixed(2) : 0;
    r.swarms = T.swarms.length;
    out[id] = r;
  }
  return out;
});
check(far.lob.mode === 'lob' && far.lob.glow === 'f0a020' && Math.abs(far.lob.took - 0.8) < 0.07 && far.lob.circles === 3 && far.lob.onYou && far.lob.fill === 1.1, `amber globs: an amber glow for 0.8 s, then three circles (one on you) that fill for 1.1 s before they land (${JSON.stringify(far.lob)})`);
check(far.swarm.mode === 'swarm' && far.swarm.glow === 'ffe060' && Math.abs(far.swarm.took - 1.0) < 0.07 && far.swarm.swarms === 1, `the swarm: a yellow glow and the bees gathering for 1 s, then one swarm (${JSON.stringify(far.swarm)})`);
check(far.burst.mode === 'burst' && far.burst.glow === 'ff8a20' && Math.abs(far.burst.took - 0.5) < 0.07 && far.burst.circles === 1 && far.burst.r === 3.4 && far.burst.fill === 1.4, `the honey burst: an orange glow for 0.5 s, then a big circle (3.4 m) that fills for 1.4 s (${JSON.stringify(far.burst)})`);

// ---- the swarm: it follows you (slower than you walk), stings when it reaches you, the staff swats it; it goes for a
// creature in amber; and the burst lands on a crowd of creatures ----
const swarm = await page.evaluate(async () => {
  const { MOVES3 } = await import('/src/game/rival3.js');
  const P = game.player, out = {};
  let T = duel({ x: 208, z: 62, px: 198, pz: 62 });
  game.thirdSwarm(0);
  const s = T.swarms[0], d0 = Math.hypot(s.x - P.x, s.z - P.z);
  for (let i = 0; i < 30; i++) { T.cool = 99; game.step(1 / 30); }
  out.closer = +(d0 - Math.hypot(s.x - P.x, s.z - P.z)).toFixed(2);
  let t = 0; const hp0 = P.hp; while (T.swarms.length && t < 6) { T.cool = 99; game.step(1 / 30); t += 1 / 30; }
  out.stung = hp0 - P.hp;
  // swatted: a light blow as it comes
  T = duel({ x: 208, z: 62, px: 198, pz: 62 });
  game.thirdSwarm(0);
  const hp1 = P.hp; t = 0;
  while (T.swarms.length && t < 6) { T.cool = 99; const sw = T.swarms[0]; if (Math.hypot(sw.x - P.x, sw.z - P.z) < 3.2 && !P.atk) { P.face = Math.atan2(sw.x - P.x, sw.z - P.z); P.lock = null; game.startAttack('l1'); } game.step(1 / 30); t += 1 / 30; }
  out.swatted = T.swarms.length === 0 && P.hp === hp1;
  // a creature in amber draws it; reaching the creature, it stings every creature round it
  T = duel({ x: 208, z: 62, px: 198, pz: 58 });
  game.save.souls = 9; game.summon(); game.summon();
  const [a, b] = game.friends;
  game.amberPool(201, 66, 2.4); for (let i = 0; i < 12; i++) game.step(1 / 30);
  for (const f of game.friends) { f.x = 201 + (f === b ? 1 : 0); f.z = 66; f.hp = f.max = 200; }
  game.thirdSwarm(0);
  out.target = T.swarms[0].tg === a || T.swarms[0].tg === b ? 'creature' : 'you';
  t = 0; while (T.swarms.length && t < 6) { T.cool = 99; for (const f of game.friends) { f.x = 201 + (f === b ? 1 : 0); f.z = 66; } P.inv = 9; game.step(1 / 30); t += 1 / 30; }
  out.creatures = game.friends.map((f) => f.max - f.hp);
  // the honey burst lands on the crowd (two creatures together) rather than on you, alone
  for (const p of T.pools) p.life = 0;
  P.x = 198; P.z = 56; for (const f of game.friends) { f.hp = f.max; }
  const c = game.thirdCrowd(MOVES3.burst.r);
  out.crowd = c.who === P ? 'you' : 'creatures';
  const n0 = game.fx.list.length; game.thirdBurst(false);
  const w = game.fx.list.slice(n0).find((e) => e.warn);
  out.burstAt = w ? [Math.round(w.warn.x), Math.round(w.warn.z)] : null;
  for (const f of game.friends) game.scene.remove(f.obj); game.friends = [];
  return out;
});
check(swarm.closer > 0.5 && swarm.closer < MOVES_SPEED() && swarm.stung > 0, `the swarm follows you slowly (${swarm.closer} m nearer in a second) and stings when it reaches you (${swarm.stung})`);
check(swarm.swatted, 'a staff blow swats the swarm: it scatters harmlessly');
check(swarm.target === 'creature' && swarm.creatures.every((d) => d >= 14), `it goes for a creature standing in amber, and stings every creature round it (${JSON.stringify(swarm.creatures)})`);
check(swarm.crowd === 'creatures' && swarm.burstAt && Math.abs(swarm.burstAt[0] - 201) <= 1 && swarm.burstAt[1] === 66, `the honey burst lands where most of you stand together, on the crowd of creatures (${JSON.stringify(swarm)})`);
function MOVES_SPEED() { return 4.5; } // (its speed, 4.2 m/s, is less than your walk, 5.4)

// ---- poise, the shell, and a heavy blow that cracks it ----
const shell = await page.evaluate(() => {
  const P = game.player, out = {};
  let T = duel();
  // three light blows in a row outside an opening: she answers with the red slam, which light blows then hardly shake
  for (let i = 0; i < 3; i++) game.hurt(T, 10, null, false, { poise: 12, staff: true });
  out.counter = { red: T.mode === 'melee' && !T.mv.parry, before: T.poise }; game.hurt(T, 10, null, false, { poise: 12, staff: true }); out.counter.took = +(out.counter.before - T.poise).toFixed(1);
  // poise: light blows with a pause between them (no more than two in a row) wear it down (60) until she reels
  T = duel();
  const hits = [];
  for (let i = 0; i < 8 && T.mode !== 'stagger'; i++) { if (i % 2 === 0) T.struck = 0; game.hurt(T, 10, null, false, { poise: 12, staff: true }); hits.push(Math.round(T.poise)); }
  out.poise = { hits, mode: T.mode, ripost: T.ripost > 0 };
  // pressed hard, she hardens: quick blows bounce off, a charged heavy blow cracks it
  T = duel();
  for (let i = 0; i < 6; i++) { T.hp -= 10; T.mode = 'duel'; T.shellCd = 0; game.step(1 / 30); }
  out.hardening = T.mode;
  let t = 0; while (T.mode === 'harden' && t < 2) { game.step(1 / 30); t += 1 / 30; }
  out.hardenT = +t.toFixed(2); out.shell = +T.shell.toFixed(1);
  const hp0 = T.hp;
  out.light = game.hurt(T, 10, null, false, { poise: 12, staff: true });
  T.face += Math.PI; out.back = game.hurt(T, 10, null, false, { poise: 12, staff: true }); T.face -= Math.PI; // (from behind)
  out.hpKept = T.hp === hp0;
  out.heavy = game.hurt(T, 34, null, false, { poise: 50, staff: true, heavy: true, charged: true });
  game.step(1 / 30);
  out.after = { mode: T.mode, shell: T.shell, ripost: T.ripost > 0, hp: hp0 - T.hp };
  return out;
});
check(shell.counter.red && shell.counter.took < 5, `three quick blows in a row outside an opening bring her red slam, and a fourth hardly shakes her in it (${JSON.stringify(shell.counter)})`);
check(shell.poise.mode === 'stagger' && shell.poise.ripost && shell.poise.hits.length === 5, `her poise (60) breaks after five light blows, two at a time: she reels, open to a riposte (${JSON.stringify(shell.poise)})`);
check(shell.hardening === 'harden' && Math.abs(shell.hardenT - 0.55) < 0.07 && shell.shell >= 5.9, `pressed hard, she hardens in amber (0.55 s, then 6 s of shell) (${JSON.stringify(shell)})`);
check(shell.light === 'deflect' && shell.back === 'deflect' && shell.hpKept, 'in her shell, quick blows bounce off, from the front and from behind');
check(shell.heavy === 'hit' && shell.after.mode === 'stagger' && shell.after.shell === 0 && shell.after.ripost, 'a heavy blow cracks the shell: she reels, open to a riposte');

// ---- half health: the hive wakes ----
const half = await page.evaluate(() => {
  const P = game.player, T = duel();
  T.mode = 'duel'; T.hp = T.max * 0.49; game.step(1 / 30);
  return { phase: T.phase, lasting: T.pools.filter((p) => p.life >= 60).length, mode: T.mode, moves: Object.keys(T.rival.moves).join(), toast: game.hud.toastEl?.textContent || '' };
});
check(half.phase === 2 && half.lasting === 4 && half.mode === 'harden' && half.moves.includes('crook3'), `at half health the hive wakes: four pools that stay, her shell, a third sweep (${JSON.stringify(half)})`);

// ---- the yield: kneeling, the hooks, the save; the walls go; the summit's guard stays away; old saves ----
const yieldR = await page.evaluate(() => {
  const calls = [];
  game.rivalYielded = (id) => calls.push(`yielded:${id}`); game.rivalReward = (id) => calls.push(`reward:${id}`);
  const T = duel();
  game.thirdShell(); game.amberPool(200, 60); game.thirdSwarm(0);
  T.hp = 1; game.hurt(T, 5);
  const out = { state: T.state, kneel: T.model.kneel, dialog: game.state === 'dialog', clear: T.swarms.length === 0 && T.pools.length === 0, callsEarly: calls.length };
  while (game.state === 'dialog') game.dialogNext();
  out.calls = calls.join(); out.win = game.state === 'win'; out.saved = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /soulspire\.v1$/.test(k)))).third;
  out.walls = game.summit.walls.some((w) => w.visible); out.sealed = game.summit.sealed;
  game.resume(); game.resetVale();
  out.guard = game.foes.some((f) => f.camp === 't-climb'); out.camps = game.foes.length;
  delete game.rivalYielded; delete game.rivalReward;
  return out;
});
check(yieldR.state === 'yielded' && yieldR.kneel && yieldR.dialog && yieldR.clear, `beaten, she kneels and yields (no harm shown), her amber and bees gone (${JSON.stringify(yieldR)})`);
check(yieldR.calls === 'yielded:third,reward:third' && yieldR.win && yieldR.saved === true, 'after her words: rivalYielded(\'third\') and rivalReward(\'third\') are called, and the save keeps her beaten');
check(!yieldR.walls && !yieldR.sealed && !yieldR.guard, 'the fog walls are gone, and the Stonewarden on the climb to the summit no longer comes back');
await page.reload();
await page.waitForFunction(() => !!window.game, null, { timeout: 30000 });
const reload = await page.evaluate(() => { game.begin(); game.step(1 / 30); const T = game.third; return { third: game.save.third, state: T.state, kneel: T.model.kneel, walls: game.summit.walls.some((w) => w.visible) }; });
check(reload.third === true && reload.state === 'yielded' && reload.kneel && !reload.walls, `after reloading she is still beaten, kneeling, the walls gone (${JSON.stringify(reload)})`);
await page.evaluate(() => {
  const key = Object.keys(localStorage).find((k) => /soulspire\.v1$/.test(k));
  const s = JSON.parse(localStorage.getItem(key)); delete s.third; localStorage.setItem(key, JSON.stringify(s));
});
await page.reload();
await page.waitForFunction(() => !!window.game, null, { timeout: 30000 });
const old = await page.evaluate(() => { game.begin(); game.step(1 / 30); return { third: game.save.third, state: game.third.state, walls: game.summit.walls.every((w) => w.visible), guard: game.foes.some((f) => f.camp === 't-climb'), god: game.save.god }; });
check(old.third === false && old.state === 'wait' && old.walls && old.guard && old.god === 'hearth', `a save from before her (no 'third') loads: she waits, the walls stand, the guard is there (${JSON.stringify(old)})`);

// ---- fading in the fight: back at the terraces' shrine; she and the summit start over ----
await installDuel();
const fadeR = await page.evaluate(async () => {
  const L = await import('/src/game/layout.js');
  const P = game.player, T = duel();
  T.hp = 300; game.thirdHalf(); game.amberPool(200, 60);
  P.hp = 5; game.hurtPlayer(30, null, { unblockable: true });
  const out = { faded: game.state === 'fade' };
  for (let i = 0; i < 120 && game.state !== 'play'; i++) game.step(1 / 30);
  const s = L.SHRINES.find((q) => q.id === 'terraces');
  out.at = +Math.hypot(P.x - s.x, P.z - s.z).toFixed(1); out.hp = P.hp;
  out.T = { state: T.state, hp: T.hp, phase: T.phase, pools: T.pools.length, shell: T.shell, x: T.x, z: T.z };
  out.sealed = game.summit.sealed; out.walls = game.summit.walls.every((w) => w.visible);
  return out;
});
check(fadeR.faded && fadeR.at < 4 && fadeR.hp === 100, `fading in the fight, you come back at the terraces' shrine (${fadeR.at} m from it)`);
check(fadeR.T.state === 'wait' && fadeR.T.hp === 700 && fadeR.T.phase === 1 && fadeR.T.pools === 0 && fadeR.T.shell === 0 && !fadeR.sealed && fadeR.walls, `she starts over: waiting at full health, no amber, the walls open again (${JSON.stringify(fadeR)})`);

// ---- Gentle: wind-ups 1.5 times as long, hits softer ----
const gentle = await page.evaluate(async () => {
  const { MOVES3 } = await import('/src/game/rival3.js');
  game.setGentle(true);
  const P = game.player, out = {};
  let T = duel();
  game.rivalStart(T, 'crook'); out.crook = +(T.mwind / 0.55).toFixed(3);
  T = duel({ x: 207, z: 62, px: 198, pz: 62 });
  const rnd = Math.random; Math.random = () => 0.05; T.cool = 0; game.step(1 / 30); Math.random = rnd;
  out.lob = +(T.wind / MOVES3.lob.wind).toFixed(2);
  let t = 0; while (T.mode === 'lob' && t < 3) { game.step(1 / 30); t += 1 / 30; }
  const w = game.fx.list.find((e) => e.warn); out.fall = +(w.life / MOVES3.lob.fall).toFixed(2);
  // a glob lands on you: 12 becomes 7
  T.cool = 99; const hp0 = P.hp; P.x = w.warn.x; P.z = w.warn.z; P.inv = 0;
  for (let i = 0; i < 60 && P.hp === hp0; i++) { P.x = w.warn.x; P.z = w.warn.z; T.cool = 99; game.step(1 / 30); }
  out.dmg = hp0 - P.hp;
  T = duel(); game.thirdShell(); out.shell = +(T.mwind / MOVES3.shell.wind).toFixed(2);
  game.setGentle(false);
  return out;
});
check(gentle.crook === 1.5 && gentle.lob === 1.5 && gentle.fall === 1.5 && gentle.shell === 1.5, `Gentle: her wind-ups (and the globs' fall) take 1.5 times as long (${JSON.stringify(gentle)})`);
check(gentle.dmg === 7, `Gentle: a glob hits for 7 instead of 12 (${gentle.dmg})`);

check(page.errors.length === 0, 'no console errors' + (page.errors.length ? ': ' + page.errors.join(' | ') : ''));
await close(page);
done();
