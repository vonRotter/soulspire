// Play-through: an autopilot (tests/bot.js) plays each god over the connected world through the real input, with its
// army (called with souls and magic, given orders): it claims the hub's well, then goes from the hub's shrine to each region (Hearth: ruins, library, terraces; Tide: the other way round), lights and rests at
// the region's shrine, beats its rival (Morrow, Quill; the terraces' summit, its rival still to come), banishes the
// rival at their altar (a seal on the spire broken), opens the region's shortcut from its far side and
// takes it back to the hub. It checks the whole run can be finished, that each region was reached through the hub
// and that region alone, and reports how long each leg took and how hard it was.
// SHOTS_DIR=dir saves screenshots on the way. Needs the dev server: npx vite --port 5174 --strictPort (or SPIRE_URL=...)
import { open, close, check, done, SHOTS } from './helper.mjs';

const ORDER = { hearth: ['ruins', 'library', 'terraces'], tide: ['terraces', 'library', 'ruins'] };
for (const god of ['hearth', 'tide']) {
  const page = await open();
  await page.evaluate(async ({ god, order }) => {
    localStorage.clear();
    const W = await import('/src/game/world.js');
    const L = await import('/src/game/layout.js');
    const F = await import('/tests/flood.js');
    const { installBot, playPlan } = await import('/tests/bot.js');
    game.save = { ...game.save, god };
    game.begin();
    window.plan = playPlan(order, L, W);
    window.bot = installBot(game, F, window.plan);
  }, { god, order: ORDER[god] });
  let shots = 0, r = null;
  const shot = async (name) => { if (SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/${god}-${name}.png` }); } };
  for (let i = 0; i < 600; i++) { // 3 game seconds a round: 30 minutes at most
    r = await page.evaluate(() => {
      bot.run(3);
      const P = game.player;
      return { state: game.state, leg: bot.leg, legs: bot.legs, n: plan.length, faded: game.save.faded, hits: game.hits || 0, stuck: bot.stuck || 0,
        lit: Object.keys(game.save.lit).filter((k) => game.save.lit[k]).sort().join(), rested: Object.keys(bot.rested).sort().join(),
        boss: game.boss.state, quill: game.quill.state, beaten: game.save.beaten, won: game.save.quill, open: Object.keys(game.save.open).sort().join(),
        army: game.friends.length, as: game.armyStats, wells: game.wellsHeld(), altars: { ...game.save.altars }, seals: { ...game.save.seals }, broken: game.ritualBroken || 0,
        t: game.time, at: `${P.x.toFixed(0)},${P.z.toFixed(0)} ${game.state}`, rolls: bot.rolls || 0, fights: game.foes.some((e) => e.alive && Math.hypot(e.x - P.x, e.z - P.z) < 10), duel: game.boss.state === 'duel' || game.quill.state === 'duel' };
    });
    if (shots === 0 && r.fights) { await shot('fight'); shots++; }
    if (shots === 1 && r.duel) { await shot('duel'); shots++; }
    if (r.leg >= r.n) break;
  }
  await shot('end');
  console.log(`  ${god}: ${Math.round(r.t)} s, hit ${r.hits} times, faded ${r.faded} times, rolled ${r.rolls} times, came unstuck ${r.stuck} times${r.leg >= r.n ? '' : ', last at ' + r.at}`);
  const A = r.as;
  console.log(`    army: called ${A.summoned}, fell ${A.fallen}, calls broken ${A.broken}, hurt ${Math.round(A.taken)}, souls fetched ${A.fetched}, orders ${JSON.stringify(A.orders)}, ${r.army} at the end; rituals broken by hits ${r.broken}; wells held ${r.wells}`);
  let t0 = 0;
  for (const l of r.legs) { console.log(`    ${l.name}: ${l.t - t0} s (through ${l.regions}${l.faded ? `, counted from the shrine in ${l.from} after fading` : ''})`); t0 = l.t; }
  check(r.leg >= r.n, `${god}: the whole plan done (${r.legs.length}/${r.n} legs: ${r.legs.map((l) => l.name).join(', ')})`);
  for (const reg of ORDER[god]) {
    const ways = r.legs.filter((l) => l.name.startsWith(reg) && !l.name.endsWith('hub'));
    check(ways.length === (reg === 'terraces' ? 3 : 4) && ways.every((l) => l.regions.split(',').every((x) => x === 'hub' || x === reg || x === l.from)), `${god}: ${reg} reached and done through the hub and ${reg} alone (after fading: from the shrine you came back at)`);
  }
  check(r.rested === 'library,ruins,terraces' && ['library', 'ruins', 'terraces'].every((k) => r.lit.includes(k)), `${god}: lit and rested at the shrines of all three regions (${r.lit}; rested ${r.rested})`);
  check(r.beaten && r.boss === 'banished', `${god}: Morrow yields (and is banished)`);
  check(r.won && r.quill === 'banished', `${god}: Quill yields (and is banished)`);
  check(r.wells >= 1, `${god}: at least one well claimed (${r.wells})`);
  check(A.summoned >= 3 && (A.orders.attack || 0) >= 1 && (A.orders.follow || 0) >= 1, `${god}: an army called (${A.summoned}) and ordered to attack and to follow`);
  check(r.altars.morrow === 'banished' && r.altars.quill === 'banished' && r.seals.morrow && r.seals.quill, `${god}: Morrow and Quill banished at their altars, their seals broken`);
  check(r.open === 'library-tree,ruins-gate,terraces-ladder', `${god}: all three shortcuts opened from their far side and taken home (${r.open})`);
  check(page.errors.length === 0, `${god}: no console errors` + (page.errors.length ? ': ' + page.errors.join(' | ') : ''));
  await close(page);
}
done();
