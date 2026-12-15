// Play-through: an autopilot (tests/bot.js) plays each god from the landing stone to the rival's surrender,
// through the real input. It checks the whole run can be finished and reports how hard it was.
// SHOTS_DIR=dir saves screenshots on the way. Needs the dev server: npx vite --port 5174 --strictPort
import { open, close, check, done, SHOTS } from './helper.mjs';

for (const god of ['hearth', 'tide']) {
  const page = await open();
  await page.evaluate(async (god) => {
    localStorage.clear();
    const W = await import('/src/game/world.js');
    const { installBot } = await import('/tests/bot.js');
    game.save = { ...game.save, god };
    game.begin();
    window.bot = installBot(game, W);
  }, god);
  let shots = 0, r = null;
  const shot = async (name) => { if (SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/${god}-${name}.png` }); } };
  for (let i = 0; i < 120; i++) { // 3 game seconds a round: 6 minutes at most
    r = await page.evaluate(() => {
      bot.run(3);
      const P = game.player, B = game.boss;
      return { state: game.state, z: P.z, boss: B.state, bhp: B.hp, faded: game.save.faded, hits: game.hits || 0, lit: !!game.save.lit.ruins,
        beaten: game.save.beaten, t: game.time, fights: game.foes.some((e) => e.alive && Math.hypot(e.x - P.x, e.z - P.z) < 10) };
    });
    if (shots === 0 && r.fights) { await shot('fight'); shots++; }
    if (shots === 1 && r.boss === 'duel' && r.bhp < 500) { await shot('duel'); shots++; }
    if (r.beaten) break;
  }
  await shot('end');
  console.log(`  ${god}: ${Math.round(r.t)} s, hit ${r.hits} times, faded ${r.faded} times`);
  check(r.lit, `${god}: the ruins shrine was lit on the way`);
  check(r.beaten && r.boss === 'yielded', `${god}: the rival yields`);
  check(page.errors.length === 0, `${god}: no console errors` + (page.errors.length ? ': ' + page.errors.join(' | ') : ''));
  await close(page);
}
done();
