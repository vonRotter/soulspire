// Smoke test: the game loads, menus work, both gods, fading and getting the souls back, shrines, the save.
// Needs the dev server: npx vite --port 5174 --strictPort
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
check(/Bubble Shot/.test(tide.slots) && /Tide Wave/.test(tide.slots) && /Shellguard/.test(tide.slots), 'the slots show the Tide Bell spells and friend');

// moving with the keyboard
const z0 = await page.evaluate(() => game.player.z);
await page.keyboard.down('w');
const walked = await page.waitForFunction((z0) => game.player.z < z0 - 1, z0, { timeout: 10000 }).then(() => true, () => false);
await page.keyboard.up('w');
check(walked, 'W walks up the vale');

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

// summoning costs souls, at most two friends
const sum = await page.evaluate(() => {
  game.save.souls = 7;
  game.summon(); const a = game.friends.length, s1 = game.save.souls;
  game.summon(); game.summon();
  return { a, s1, n: game.friends.length, s: game.save.souls };
});
check(sum.a === 1 && sum.s1 === 4 && sum.n === 2 && sum.s === 1, `a friend costs 3 souls, two at most (${JSON.stringify(sum)})`);

// fading: the souls stay where you fell; walk back to them to get them back
const fade = await page.evaluate(() => {
  const P = game.player;
  P.x = 0; P.z = -30; P.inv = 0; game.save.souls = 5;
  game.hurtPlayer(500);
  const s = { state: game.state, pile: game.save.pile && game.save.pile.n, souls: game.save.souls };
  game.simulate(3.2);
  s.after = game.state; s.hp = P.hp; s.at = [Math.round(P.x), Math.round(P.z)];
  s.friends = game.friends.length;
  P.x = game.save.pile.x; P.z = game.save.pile.z; P.inv = 2;
  game.simulate(0.2);
  s.back = game.save.souls; s.pileLeft = game.save.pile;
  return s;
});
check(fade.state === 'fade' && fade.pile === 5 && fade.souls === 0, 'fading leaves the souls behind');
check(fade.after === 'play' && fade.hp === 100 && Math.abs(fade.at[1]) < 10 && fade.friends === 0, 'back at the shrine, whole, friends gone');
check(fade.back === 5 && !fade.pileLeft, 'walking into the pile gets the souls back');

// Gentle mode: off by default; on, blows are softer, wind-ups slower, one more flask, and souls stay on fading
const gentle = await page.evaluate(() => {
  const P = game.player, s = { def: game.gentle, flasks0: P.flasks };
  game.pause();
  const item = [...document.querySelectorAll('.overlay.on button')].find((b) => /Gentle/.test(b.textContent));
  s.item = !!item; item?.click();
  s.on = game.gentle; s.flasks1 = P.flasks;
  game.resume();
  P.inv = 0; P.hp = 100; game.hurtPlayer(20); s.hp = P.hp;
  const e = game.foes.find((f) => f.alive && f.kind === 'moss');
  game.hitStop = 0; P.x = e.x; P.z = e.z + 1; P.inv = 5; e.state = 'chase'; e.t = 0; game.simulate(0.1); // (no hit-stop: it pauses the foes)
  s.wind = e.wind ? +e.wind.toFixed(2) : null;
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
check(gentle.hp === 88 && gentle.wind > 0.9, 'Gentle: softer blows and slower wind-ups');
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

// both gods' spells go off without errors
const spells = await page.evaluate(async () => {
  const out = [];
  for (const g of ['hearth', 'tide']) {
    game.save.god = g; game.begin();
    const P = game.player, e = game.foes[0];
    P.x = e.x; P.z = e.z + 3; P.mana = 100; P.cd = [0, 0];
    const hp = e.hp;
    game.cast(0); game.simulate(0.6);
    P.mana = 100; P.cd = [0, 0]; P.x = e.x; P.z = e.z + 2.5;
    game.cast(1); game.simulate(1.0);
    out.push({ g, hurt: hp - Math.max(0, e.hp), alive: e.alive });
  }
  return out;
});
for (const s of spells) check(s.hurt > 0, `${s.g}: both spells hurt a foe (${s.hurt})`);

// milestone 2: the north gate holds until Morrow yields; past it, wading is slow, Inkwisps hop, and Quill reads the
// last spell you cast and sends it back
const lib = await page.evaluate(async () => {
  const W = await import('/src/game/world.js');
  const P = game.player, I = game.input, out = {};
  game.save.god = 'hearth'; game.save.beaten = false; game.begin();
  P.x = 0; P.z = -127; game.world.collide(P, 0.4); out.held = P.z > W.NGATE.z;
  game.save.beaten = true; game.resetVale();
  P.x = 0; P.z = -127; game.world.collide(P, 0.4); out.open = P.z < -126.5;
  out.foes = game.foes.filter((f) => f.kind === 'wisp').length;
  // the same walk on stone and in the water
  const walk = (x, z) => { P.x = x; P.z = z; P.face = Math.PI; game.camYaw = 0; P.inv = 9; P.stun = 0; game.hitStop = 0; I.fake = { held: new Set(), move: { x: 0, y: 1 } }; for (let i = 0; i < 15; i++) game.step(1 / 30); I.fake = null; return z - P.z; };
  for (const f of game.foes) f.alive = false;
  out.dry = walk(0, -137.5); out.wet = walk(-7.2, -140.8); // (between two rows of shelves)
  out.inWater = W.inWater(-7, -141.5) && !W.inWater(0, -140);
  // an Inkwisp hops (it comes up somewhere else)
  game.resetVale();
  const w = game.foes.find((f) => f.kind === 'wisp'); P.x = w.x + 4; P.z = w.z + 3;
  const x0 = w.x, z0 = w.z;
  for (let i = 0; i < 90; i++) { P.inv = 9; game.step(1 / 30); }
  out.hop = Math.hypot(w.x - x0, w.z - z0) > 2;
  // Quill: the duel starts in the reading hall; she copies the last spell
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
  out.won = game.save.quill && game.state === 'win';
  game.resume();
  return out;
});
check(lib.held && lib.open, `the north gate holds until Morrow yields, then opens (${JSON.stringify(lib)})`);
check(lib.foes === 3, 'three Inkwisps in the library');
check(lib.inWater && lib.wet < lib.dry * 0.75, 'wading through the water is slower');
check(lib.hop, 'an Inkwisp hops');
check(lib.intro && lib.duel, 'the duel with Quill starts in the reading hall');
check(lib.mirror && lib.bolts >= 1, 'Quill copies the last spell (Ember Bolts come back)');
check(lib.won, 'Quill yields, and the win is saved');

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
