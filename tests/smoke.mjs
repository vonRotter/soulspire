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
