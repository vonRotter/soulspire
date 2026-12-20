// Play-through: an autopilot (tests/bot.js) plays each god from the landing stone to Morrow's surrender, then on
// through the Drowned Library to Quill's, through the real input. It checks the whole run can be finished and reports how hard it was.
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
  for (let i = 0; i < 260; i++) { // 3 game seconds a round: 13 minutes at most
    r = await page.evaluate(() => {
      bot.run(3);
      const P = game.player, B = game.boss;
      return { state: game.state, z: P.z, boss: B.state, bhp: B.hp, faded: game.save.faded, hits: game.hits || 0, lit: !!game.save.lit.ruins,
        libLit: !!game.save.lit.library, rested: Object.keys(bot.rested || {}).sort().join(), beaten: game.save.beaten, quill: game.quill.state, qhp: game.quill.hp, won: game.save.quill,
        t: game.time, at: `${P.x.toFixed(0)},${P.z.toFixed(0)} ${game.state}`, fights: game.foes.some((e) => e.alive && Math.hypot(e.x - P.x, e.z - P.z) < 10), tMorrow: game.tMorrow ??= game.save.beaten ? game.time : undefined };
    });
    if (shots === 0 && r.fights) { await shot('fight'); shots++; }
    if (shots === 1 && r.boss === 'duel' && r.bhp < 500) { await shot('duel'); shots++; }
    if (shots === 2 && r.z < -133 && r.fights) { await shot('library'); shots++; }
    if (shots === 3 && r.quill === 'duel' && r.qhp < 600) { await shot('quill'); shots++; }
    if (r.won) break;
  }
  await shot('end');
  console.log(`  ${god}: ${Math.round(r.t)} s (Morrow at ${Math.round(r.tMorrow ?? -1)} s), hit ${r.hits} times, faded ${r.faded} times${r.won ? '' : ', last at ' + r.at}`);
  check(r.lit, `${god}: the ruins shrine was lit on the way`);
  check(r.rested === 'library,ruins', `${god}: rested at the ruins and library shrines (${r.rested})`);
  check(r.beaten && r.boss === 'yielded', `${god}: the rival yields`);
  check(r.libLit, `${god}: the library shrine was lit`);
  check(r.won && r.quill === 'yielded', `${god}: Quill yields`);
  check(page.errors.length === 0, `${god}: no console errors` + (page.errors.length ? ': ' + page.errors.join(' | ') : ''));
  await close(page);
}
done();
