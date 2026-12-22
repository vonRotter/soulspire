// Smoke test: the game loads, menus work, both gods, fading and getting the souls back, shrines, the save, the library.
// The connected world (regions, shortcuts, secrets, the spire) is tested in world.mjs.
// Needs the dev server: npx vite --port 5174 --strictPort (or SPIRE_URL=...)
import { open, close, check, done } from './helper.mjs';

const page = await open();
await page.waitForTimeout(600);
check(await page.evaluate(() => game.state === 'title' && !!document.querySelector('.overlay.on h1')), 'the title shows');

// a new game: the god choice, then the vale
const until0 = (fn) => page.waitForFunction(fn, null, { timeout: 20000 }).then(() => true, () => false);
await page.keyboard.press('Enter');
await until0(() => game.state === 'god');
check(await page.evaluate(() => game.state === 'god' && document.querySelectorAll('.overlay.on .god').length === 2), 'two gods to choose from');
await page.keyboard.press('ArrowRight');
// the first frames are slow under software drawing (shaders compiling): wait for the second card to be chosen
await until0(() => document.querySelectorAll('.overlay.on button')[1]?.classList.contains('sel'));
await page.keyboard.press('Enter');
await until0(() => game.state === 'play');
const tide = await page.evaluate(() => ({ state: game.state, god: game.save.god, slots: document.querySelector('.slots').textContent }));
check(tide.state === 'play' && tide.god === 'tide', 'the second card picks the Tide Bell');
check(/Bubble Shot/.test(tide.slots) && /Tide Wave/.test(tide.slots) && /Nipper/.test(tide.slots), 'the slots show the Tide Bell spells and the creature the summon button calls');

// moving with the keyboard
const z0 = await page.evaluate(() => game.player.z);
await page.keyboard.down('w');
const walked = await page.waitForFunction((z0) => game.player.z < z0 - 1, z0, { timeout: 10000 }).then(() => true, () => false);
await page.keyboard.up('w');
check(walked, 'W walks from the hub shrine towards the spire');

// the save is under the profile's key
const keys = await page.evaluate(() => Object.keys(localStorage));
check(keys.includes('soulspire.v1') || keys.some((k) => /^p\..+\.soulspire\.v1$/.test(k)), 'the game saves');

// pause and back
const until = (fn) => page.waitForFunction(fn, null, { timeout: 5000 }).then(() => true, () => false);
await page.keyboard.press('Escape');
check(await until(() => game.state === 'pause'), 'Esc pauses');
// two taps inside one (slow, software-drawn) frame would count as one: wait for two frames to be drawn first
await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
await page.keyboard.press('Escape');
check(await until(() => game.state === 'play'), 'Esc again resumes');

// calling a creature costs souls and mana; at level 1 (Spirit 1) you can lead two (the details: tests/army.mjs)
const sum = await page.evaluate(() => {
  game.save.souls = 7; game.player.mana = 100;
  game.summon(); const a = game.friends.length, s1 = game.save.souls, m1 = Math.round(game.player.mana);
  game.summon(); game.summon(); game.summon();
  return { a, s1, m1, n: game.friends.length, s: game.save.souls, kind: game.friends[0]?.kind };
});
check(sum.a === 1 && sum.kind === 'crab' && sum.s1 === 5 && sum.m1 === 80 && sum.n === 2 && sum.s === 3, `a Nipper costs 2 souls and 20 magic; with 7 souls, two (Spirit 1 leads two: the third is refused) (${JSON.stringify(sum)})`);

// fading: the souls stay where you fell; walk back to them to get them back
const fade = await page.evaluate(() => {
  const P = game.player;
  P.x = 0; P.z = -30; P.inv = 0; game.save.souls = 5;
  const army = game.friends.length * 2; // (two Nippers, 2 souls each: their souls wait in the pile too)
  game.hurtPlayer(500);
  const s = { state: game.state, pile: game.save.pile && game.save.pile.n - army, souls: game.save.souls, army };
  game.simulate(3.2);
  s.after = game.state; s.hp = P.hp; s.at = [Math.round(P.x), Math.round(P.z)];
  s.friends = game.friends.length;
  const home = game.world.shrines.find((q) => q.id === game.save.respawn);
  s.home = home.id; s.fromHome = +Math.hypot(P.x - home.x, P.z - home.z).toFixed(1);
  P.x = game.save.pile.x; P.z = game.save.pile.z; P.inv = 2;
  game.simulate(0.2);
  s.back = game.save.souls - army; s.pileLeft = game.save.pile;
  return s;
});
check(fade.state === 'fade' && fade.pile === 5 && fade.souls === 0 && fade.army === 4, 'fading leaves the souls behind (with the army\'s)');
check(fade.after === 'play' && fade.hp === 100 && fade.home === 'landing' && fade.fromHome < 4 && fade.friends === 0, `back at the hub's shrine, whole, the army gone (${JSON.stringify(fade)})`);
check(fade.back === 5 && !fade.pileLeft, 'walking into the pile gets the souls back');

// Gentle mode: off by default; on, blows are softer, wind-ups slower, one more flask, and souls stay on fading
const gentle = await page.evaluate(() => {
  const P = game.player, I = game.input, s = { def: game.gentle, flasks0: P.flasks };
  game.pause();
  const item = [...document.querySelectorAll('.overlay.on button')].find((b) => /Gentle/.test(b.textContent));
  s.item = !!item; item?.click();
  s.on = game.gentle; s.flasks1 = P.flasks;
  game.resume();
  P.inv = 0; P.hp = 100; game.hurtPlayer(20); s.hp = P.hp;
  const e = game.foes.find((f) => f.alive && f.kind === 'moss');
  game.hitStop = 0; P.x = e.x; P.z = e.z + 1; P.inv = 5; e.state = 'chase'; e.t = 0; e.cool = 0; game.simulate(0.1); // (no hit-stop: it pauses the foes)
  // every move's wind-up is half as long again (and a held, delayed one holds half as long again too)
  s.wind = e.state === 'wind' ? +(e.windBase / e.mv.wind).toFixed(2) : null; s.hold = e.hold ? +(e.hold / e.mv.hold).toFixed(2) : 1.5;
  // and the parry window is longer
  P.inv = 0; I.fake = { held: new Set(['block']), move: { x: 0, y: 0 } }; P.block = false; P.parryCd = 0; P.stun = 0; game.step(1 / 30); s.parry = +P.parryT.toFixed(2); I.fake = null; P.block = false;
  P.x = 0; P.z = -30; P.inv = 0; game.save.souls = 4; game.save.pile = null;
  game.hurtPlayer(500);
  s.fadeSouls = game.save.souls; s.pile = game.save.pile;
  game.simulate(3.2);
  s.after = game.state; s.flasks2 = P.flasks;
  game.setGentle(false); s.flasks3 = P.flasks; s.saved = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /soulspire\.v1$/.test(k)))).gentle;
  return s;
});
check(gentle.def === false && gentle.item && gentle.on, `the pause menu turns Gentle on (${JSON.stringify(gentle)})`);
check(gentle.flasks1 === gentle.flasks0 + 1 && gentle.flasks2 === 4 && gentle.flasks3 === 3, 'Gentle gives one more flask, and takes it back when off');
check(gentle.hp === 88 && gentle.wind === 1.5 && gentle.hold === 1.5 && gentle.parry === 0.32, 'Gentle: softer blows, wind-ups (and holds) 1.5 times as long, a longer parry window');
check(gentle.fadeSouls === 4 && !gentle.pile && gentle.after === 'play', 'Gentle: the souls stay with you when you fade');
check(gentle.saved === false, 'the choice is kept in the save');

// the ruins shrine: light it, and it is where you come back
const shrine = await page.evaluate(() => {
  const s = game.world.shrines.find((q) => q.id === 'ruins');
  const P = game.player; P.x = s.x + 1; P.z = s.z; game.simulate(0.1);
  const near = game.nearUse(); near && near.act();
  return { lit: !!game.save.lit.ruins, respawn: game.save.respawn };
});
check(shrine.lit && shrine.respawn === 'ruins', 'the ruins shrine lights and becomes the way back');

// lighting a shrine changes nothing else: the foes stay as they are, health and flasks too. Resting (a choice of its
// own, once lit) fills them and brings the foes back, and the wizard sits by the fire until you move.
const rest = await page.evaluate(async () => {
  const THREE = await import('/node_modules/three/build/three.module.js');
  const W = await import('/src/game/world.js');
  const P = game.player, I = game.input, out = {};
  game.save.lit.library = false; game.save.beaten = true; game.save.tips.rest = false; game.begin();
  const s = game.world.shrines.find((q) => q.id === 'library');
  out.unlit = !s.lit;
  // a foe beaten, one hurt and moved, and the wizard hurt with a flask gone
  const f0 = game.foes[0], f1 = game.foes[1];
  f0.alive = false; f1.hp = 5; f1.x += 2; const f1x = f1.x;
  const foesBefore = game.foes.slice();
  P.hp = 40; P.flasks = 1;
  const seat = W.shrineSeat(s, 1.9); P.x = seat.x; P.z = seat.z; game.step(1 / 30);
  out.lightLabel = game.nearUse()?.label;
  game.nearUse().act();
  out.lit = s.lit && game.save.respawn === 'library' && JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /soulspire\.v1$/.test(k)))).lit.library;
  out.foesKept = game.foes.length === foesBefore.length && game.foes.every((f, i) => f === foesBefore[i]) && !f0.alive && f1.hp === 5 && f1.x === f1x;
  out.hpKept = P.hp === 40 && P.flasks === 1;
  out.tip = document.querySelector('.tip')?.textContent || game.hud.tipEl.textContent;
  out.seatedAfterLight = P.model.seated;
  // rest
  game.step(1 / 30);
  out.restLabel = game.nearUse()?.label;
  game.nearUse().act();
  out.healed = P.hp === P.maxHp && P.flasks === game.maxFlasks;
  out.foesBack = game.foes.length === foesBefore.length && game.foes.every((f) => f.alive && f.hp === f.max && Math.hypot(f.x - f.hx, f.z - f.hz) < 0.01) && !game.foes.includes(f1);
  const box = new THREE.Box3(), M = P.model;
  M.group.updateMatrixWorld(true); const stand = box.setFromObject(M.group, true).max.y - M.group.position.y;
  game.simulate(1.5); // (no input: still sitting)
  M.group.updateMatrixWorld(true); box.setFromObject(M.group, true);
  out.sitting = !!P.rest && M.seated && M.sitK > 0.95;
  out.lower = +(stand - (box.max.y - M.group.position.y)).toFixed(2);
  out.low = +(box.min.y - M.group.position.y).toFixed(3);
  const sp = W.shrineSeat(s);
  out.atSeat = Math.hypot(P.x - sp.x, P.z - sp.z) < 0.1 && Math.abs(Math.atan2(Math.sin(P.face - sp.face), Math.cos(P.face - sp.face))) < 0.1;
  out.prompt = game.hud.prompt.textContent;
  // moving gets you up
  I.fake = { held: new Set(), move: { x: 0, y: -1 } };
  game.simulate(0.1); out.upNow = !P.rest && !M.seated;
  game.simulate(0.8); out.upAfter = M.sitK < 0.05; out.walked = Math.hypot(P.x - sp.x, P.z - sp.z) > 1;
  I.fake = null;
  return out;
});
check(rest.unlit && rest.lightLabel === 'Light the shrine' && rest.lit, `lighting a shrine makes it the way back, saved (${JSON.stringify(rest)})`);
check(rest.foesKept, 'lighting a shrine leaves the foes as they are (beaten stay beaten, hurt stay hurt)');
check(rest.hpKept && !rest.seatedAfterLight, 'lighting does not heal or fill the flasks, and you do not sit');
check(/foes come back/.test(rest.tip), 'the first lighting says plainly what resting does');
check(rest.restLabel === 'Rest at the shrine' && rest.healed, 'resting fills health and flasks');
check(rest.foesBack, 'resting brings the foes back, whole and at home');
check(rest.sitting && rest.atSeat && rest.lower > 0.2, 'the wizard sits by the fire, facing it, while resting');
check(rest.low > -0.02, 'sitting, nothing dips below the ground');
check(/Move to get up/.test(rest.prompt), 'the prompt says how to get up');
check(rest.upNow && rest.upAfter && rest.walked, 'moving gets the wizard up and walking again');

// each shrine is in a sheltered nook: solid (walls, rocks, the slopes) close behind it and on a side, open in front,
// no foe's home within its waking range (plus a margin), and the way out from it is free
const nooks = await page.evaluate(async () => {
  const W = await import('/src/game/world.js');
  const P = game.player, I = game.input;
  game.save.beaten = true; game.begin();
  const solid = (x, z) => W.outside(x, z) > 0.1 || game.world.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r);
  const out = [];
  game.save.spire.met.quill = true; // (the tower's fire is lit as Quill's echo speaks there, once: it has, if you come back to it)
  for (const s of game.world.shrines) {
    const open = Math.atan2(s.ox, s.oz), own = (x, z) => Math.hypot(x - s.x, z - s.z) < 1.0;
    // the nearest solid along a ray at angle a (from the fire's edge outwards), up to 6 m
    const hit = (a) => { for (let d = 1.1; d < 6; d += 0.1) { const x = s.x + Math.sin(a) * d, z = s.z + Math.cos(a) * d; if (!own(x, z) && solid(x, z)) return d; } return 9; };
    const near = (a0) => Math.min(...[-0.5, -0.25, 0, 0.25, 0.5].map((k) => hit(a0 + k)));
    const r = { id: s.id, back: +near(open + Math.PI).toFixed(1), left: +near(open + Math.PI / 2).toFixed(1), right: +near(open - Math.PI / 2).toFixed(1), front: +hit(open).toFixed(1) };
    // the closest foe home, measured against its waking range, from the fire, where you sit, and where you come back
    let worst = Infinity;
    for (const p of [s, W.shrineSeat(s), W.shrineSeat(s, 2.4)]) for (const f of game.foes) worst = Math.min(worst, Math.hypot(f.hx - p.x, f.hz - p.z) - f.def.aggro);
    r.foeMargin = +worst.toFixed(1);
    r.arena = W.inArena(s.x, s.z) || W.inRead(s.x, s.z);
    // you come back there without being pushed about, and can walk away towards the way on
    game.save.respawn = s.id; game.placeAtShrine();
    const x0 = P.x, z0 = P.z; game.world.collide(P, 0.4); r.spawnFree = Math.hypot(P.x - x0, P.z - z0) < 0.01;
    for (const f of game.foes) f.alive = false;
    I.fake = { held: new Set(), move: { x: 0, y: 1 } };
    game.simulate(2); I.fake = null;
    r.walked = +Math.hypot(P.x - x0, P.z - z0).toFixed(1);
    out.push(r);
  }
  game.resetVale();
  return out;
});
for (const r of nooks) {
  check(r.back < 3.2 && Math.min(r.left, r.right) < 3.2 && r.front > 4, `${r.id} shrine: sheltered behind and on a side, open in front (${JSON.stringify(r)})`);
  check(r.foeMargin > 2 && !r.arena, `${r.id} shrine: no foe wakes within reach of it`);
  check(r.spawnFree && r.walked > 7, `${r.id} shrine: you come back there and can walk away freely`);
}

// both gods' spells go off without errors
const spells = await page.evaluate(async () => {
  const out = [];
  for (const g of ['hearth', 'tide']) {
    game.save.god = g; game.begin();
    const P = game.player, e = game.foes[0];
    P.x = e.x; P.z = e.z + 3; P.face = Math.PI; P.mana = 100; P.cd = [0, 0];
    const hp = e.hp;
    game.cast(0); game.simulate(0.6);
    P.mana = 100; P.cd = [0, 0]; P.x = e.x; P.z = e.z + 2.5;
    game.cast(1); game.simulate(1.0);
    out.push({ g, hurt: hp - Math.max(0, e.hp), alive: e.alive });
  }
  return out;
});
for (const s of spells) check(s.hurt > 0, `${s.g}: both spells hurt a foe (${s.hurt})`);

// the Drowned Library: open from the start (no gate behind Morrow any more); wading is slow, Inkwisps hop, and Quill
// reads the last spell you cast and sends it back
const lib = await page.evaluate(async () => {
  const W = await import('/src/game/world.js');
  const L = await import('/src/game/layout.js');
  const P = game.player, I = game.input, out = {};
  game.save.god = 'hearth'; game.save.beaten = false; game.save.quill = false; game.begin();
  // where the old north gate stood (the hall's way in): nothing holds you there, Morrow beaten or not
  const [gx, gz] = L.libXZ(0, -127);
  P.x = gx; P.z = gz; game.world.collide(P, 0.4); out.free = Math.hypot(P.x - gx, P.z - gz) < 0.01;
  const camp = L.CAMPS.filter((c) => c.region === 'library').flatMap((c) => c.foes).filter((f) => f.kind === 'wisp').length;
  out.foes = game.foes.filter((f) => f.kind === 'wisp' && !f.guard).length; out.camp = camp;
  // the same walk on stone and in the water
  const walk = ([x, z]) => { P.x = x; P.z = z; P.face = Math.PI; game.camYaw = 0; P.inv = 9; P.stun = 0; game.hitStop = 0; I.fake = { held: new Set(), move: { x: 0, y: 1 } }; for (let i = 0; i < 15; i++) game.step(1 / 30); I.fake = null; return z - P.z; };
  for (const f of game.foes) f.alive = false;
  out.dry = walk(L.libXZ(0, -137.5)); out.wet = walk(L.libXZ(-7.2, -140.8)); // (between two rows of shelves)
  out.inWater = W.inWater(...L.libXZ(-7, -141.5)) && !W.inWater(...L.libXZ(0, -140));
  // an Inkwisp hops (it comes up somewhere else)
  game.resetVale();
  const w = game.foes.find((f) => f.kind === 'wisp'); P.x = w.x + 4; P.z = w.z + 3; w.face = Math.atan2(P.x - w.x, P.z - w.z); // (facing you: it sees you)
  const x0 = w.x, z0 = w.z;
  for (let i = 0; i < 90; i++) { P.inv = 9; game.step(1 / 30); }
  out.hop = Math.hypot(w.x - x0, w.z - z0) > 2;
  // Quill: the duel starts in the reading hall (Morrow not beaten: the regions are taken in any order); she copies the last spell
  for (const f of game.foes) f.alive = false;
  P.x = W.READ.x; P.z = W.READ.z + 4; game.step(1 / 30);
  out.intro = game.quill.state === 'intro';
  for (let i = 0; i < 4 && game.state === 'dialog'; i++) game.dialogNext?.();
  out.duel = game.quill.state === 'duel' && game.targets().includes(game.quill);
  game.lastSpell = game.god.spells[0]; game.quill.cool = 0; game.quill.mode = 'duel';
  const rnd = Math.random; Math.random = () => 0.1; // (picks the mirror)
  P.inv = 9; game.step(1 / 30);
  Math.random = rnd;
  out.mirror = game.quill.mode === 'mirror' && game.quill.spell.id === 'ember';
  out.bolts = 0;
  for (let i = 0; i < 60; i++) { P.inv = 9; game.step(1 / 30); out.bolts = Math.max(out.bolts, game.shots.filter((s) => s.from === 'boss' && s.color === game.god.spells[0].color).length); }
  game.quill.hp = 1; game.hurt(game.quill, 5);
  for (let i = 0; i < 4 && game.state === 'dialog'; i++) game.dialogNext?.();
  out.won = game.save.quill && !game.save.beaten;
  game.resume();
  return out;
});
check(lib.free, `the library's way in is open before Morrow yields (${JSON.stringify(lib)})`);
check(lib.foes === lib.camp && lib.foes >= 2, 'the Inkwisps of the library camps are there');
check(lib.inWater && lib.wet < lib.dry * 0.75, 'wading through the water is slower');
check(lib.hop, 'an Inkwisp hops');
check(lib.intro && lib.duel, 'the duel with Quill starts in the reading hall, Morrow not yet beaten');
check(lib.mirror && lib.bolts >= 1, 'Quill copies the last spell (Ember Bolts come back)');
check(lib.won, 'Quill yields first, and that is saved');

// Norwegian
await page.evaluate(() => game.showTitle());
const no = await page.evaluate(async () => {
  const { setLang, t } = await import('/src/core/i18n.js');
  setLang('no'); game.showTitle();
  const txt = document.querySelector('.overlay.on').textContent;
  setLang('en');
  return txt;
});
check(/Nytt spill|Fortsett/.test(no), 'the title in Norwegian');

check(page.errors.length === 0, 'no console errors' + (page.errors.length ? ': ' + page.errors.join(' | ') : ''));
await close(page);
done();
