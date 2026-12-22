// Play-through: an autopilot (tests/bot.js) plays each god over the connected world through the real input, with its
// army (called with souls and magic, given orders): it claims the hub's well, then goes from the hub's shrine to each
// region (Hearth: ruins, library, terraces; Tide: the other way round), lights and rests at the region's shrine,
// beats its rival (Morrow, Quill, Tansy), banishes the rival at their altar (a seal on the spire broken), opens the
// region's shortcut from its far side and
// takes it back to the hub. It checks the whole run can be finished, that each region was reached through the hub
// and that region alone, and reports how long each leg took and how hard it was. Since levelling and gear: it takes
// one piece of gear off the way in each region, levels up at each rest through the shrine's menu, and wears what it
// likes best of what it found or was given.
// At the end it goes in at the spire's door, climbs the three halls, rests at the fire up there, wins the fight at
// the top, chooses what the light shall do (Hearth: the first choice, Tide: the second) and walks out into the vale.
// One god alone (to run the two side by side): node tests/play.mjs hearth | tide
// SHOTS_DIR=dir saves screenshots on the way. Needs the dev server: npx vite --port 5174 --strictPort (or SPIRE_URL=...)
import { open, close, check, done, SHOTS } from './helper.mjs';

const ORDER = { hearth: ['ruins', 'library', 'terraces'], tide: ['terraces', 'library', 'ruins'] };
const only = process.argv[2];
if (only && !ORDER[only]) throw new Error(`no such god: ${only}`);
for (const god of only ? [only] : ['hearth', 'tide']) {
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
    window.bot.pickLight = god === 'tide' ? 1 : 0;
  }, { god, order: ORDER[god] });
  let shots = 0, r = null;
  const shot = async (name) => { if (SHOTS) { await page.waitForTimeout(400); await page.screenshot({ path: `${SHOTS}/${god}-${name}.png` }); } };
  for (let i = 0; i < 750; i++) { // 3 game seconds a round: 37 minutes at most
    r = await page.evaluate(() => {
      bot.run(3);
      const P = game.player;
      return { state: game.state, leg: bot.leg, legs: bot.legs, n: plan.length, faded: game.save.faded, collected: game.save.collected, souls: game.save.souls, level: game.stats.level, stats: JSON.stringify(game.save.stats), gear: game.save.gear.join(), worn: [game.save.staff, ...game.save.rings].join(), levels: bot.levels || 0, hits: game.hits || 0, stuck: bot.stuck || 0,
        lit: Object.keys(game.save.lit).filter((k) => game.save.lit[k]).sort().join(), rested: Object.keys(bot.rested).sort().join(),
        boss: game.boss.state, quill: game.quill.state, third: game.third.state, beaten: game.save.beaten, won: game.save.quill, won3: game.save.third, open: Object.keys(game.save.open).sort().join(),
        army: game.friends.length, as: game.armyStats, wells: game.wellsHeld(), altars: { ...game.save.altars }, seals: { ...game.save.seals }, broken: game.ritualBroken || 0, ended: !!game.save.ended, spire: { ...game.save.spire }, mood: game.moodId, vale: game.player.x < 600,
        duelArmy: bot.duelArmy, spentLevels: game.soulsOnLevels || 0,
        t: game.time, at: `${P.x.toFixed(0)},${P.z.toFixed(0)} ${game.state}`, rolls: bot.rolls || 0, fights: game.foes.some((e) => e.alive && Math.hypot(e.x - P.x, e.z - P.z) < 10), duel: game.boss.state === 'duel' || game.quill.state === 'duel' || game.third.state === 'duel' };
    });
    if (shots === 0 && r.fights) { await shot('fight'); shots++; }
    if (shots === 1 && r.duel) { await shot('duel'); shots++; }
    if (r.leg >= r.n) break;
  }
  await shot('end');
  console.log(`  ${god}: ${Math.round(r.t)} s, hit ${r.hits} times, faded ${r.faded} times, rolled ${r.rolls} times, came unstuck ${r.stuck} times${r.leg >= r.n ? '' : ', last at ' + r.at}`);
  const A = r.as;
  console.log(`    souls collected ${r.collected} (${r.souls} left); spent on levels ${r.spentLevels}, on creatures ${A.spent}; level ${r.level} ${r.stats}; gear ${r.gear}; worn ${r.worn}`);
  console.log(`    army: called ${A.summoned}, fell ${A.fallen}, given at altars ${A.given}, calls broken ${A.broken}, hurt ${Math.round(A.taken)}, souls fetched ${A.fetched}, orders ${JSON.stringify(A.orders)}, ${r.army} at the end; with you as each rival's duel began ${JSON.stringify(r.duelArmy)}; rituals broken by hits ${r.broken}; wells held ${r.wells}`);
  let t0 = 0;
  for (const l of r.legs) { console.log(`    ${l.name}: ${l.t - t0} s, hit ${l.hits}, faded ${l.fades} (through ${l.regions}${l.faded ? `, counted from the shrine in ${l.from} after fading` : ''})`); t0 = l.t; }
  check(r.leg >= r.n, `${god}: the whole plan done (${r.legs.length}/${r.n} legs: ${r.legs.map((l) => l.name).join(', ')})`);
  for (const reg of ORDER[god]) {
    const ways = r.legs.filter((l) => l.name.startsWith(reg) && !l.name.endsWith('hub'));
    check(ways.length === 5 && ways.every((l) => l.regions.split(',').every((x) => x === 'hub' || x === reg || x === l.from)), `${god}: ${reg} reached and done through the hub and ${reg} alone (after fading: from the shrine you came back at)`);
  }
  check(r.rested === 'library,ruins,spire,terraces' && ['library', 'ruins', 'terraces'].every((k) => r.lit.includes(k)), `${god}: lit and rested at the shrines of all three regions and of the tower (${r.lit}; rested ${r.rested})`);
  check(r.beaten && r.boss === 'banished', `${god}: Morrow yields (and is banished)`);
  check(r.won && r.quill === 'banished', `${god}: Quill yields (and is banished)`);
  check(r.won3 && r.third === 'banished', `${god}: Tansy yields (in ${(r.legs.find((l) => l.name === 'terraces: rival')?.fades ?? 0) + 1} tries) and is banished`);
  check(r.level > 1 && r.levels === r.level - 1 && ['stone', 'wand', 'guard', 'well', 'flask', 'banner'].every((g) => r.gear.split(',').includes(g)) && r.worn.split(',').filter(Boolean).length === 3, `${god}: levelled up at the shrines through the menu (level ${r.level}), found and was given gear, and wears a staff and two rings (${r.worn})`);
  check(r.wells >= 1, `${god}: at least one well claimed (${r.wells})`);
  check(A.summoned >= 3 && (A.orders.attack || 0) >= 1 && (A.orders.follow || 0) >= 1, `${god}: an army called (${A.summoned}) and ordered to attack and to follow`);
  check(['morrow', 'quill', 'third'].every((id) => r.altars[id] === 'banished' && r.seals[id]), `${god}: all three rivals banished at their altars, their seals broken`);
  const leg = (n) => r.legs.find((l) => l.name === n);
  check(r.spire.stage === 2 && Object.keys(r.spire.looks).length === 3 && leg('spire: keeper'), `${god}: into the open spire and up through its three halls`);
  check(r.ended && r.spire.won && r.spire.choice === (god === 'tide' ? 'light' : 'home') && r.mood === r.spire.choice && r.vale, `${god}: Alma lets go (in ${(leg('spire: keeper')?.fades ?? 0) + 1} tries), the light is chosen (${r.spire.choice}), and you are out in the changed vale: the ending`);
  check(r.open === 'library-tree,ruins-gate,terraces-ladder', `${god}: all three shortcuts opened from their far side and taken home (${r.open})`);
  check(page.errors.length === 0, `${god}: no console errors` + (page.errors.length ? ': ' + page.errors.join(' | ') : ''));
  await close(page);
}
done();
