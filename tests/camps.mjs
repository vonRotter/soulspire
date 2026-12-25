// How ordinary foes go for players with human limits (tests/profiles.js): the first ones of each region, met alone and
// with nothing learnt, and the groups later on, with the level and the army a player has by then. Prints a table.
//   node tests/camps.mjs [n]        needs the dev server, as the others do (SPIRE_URL=...)
import { open, close, check, done } from './helper.mjs';
const page = await open({ width: 320, height: 180, query: '?gfx=low' }), n = +(process.argv[2] || 12);
await page.evaluate(() => { game.loop = () => {}; game.hud.tip = () => {}; });
const L3 = { vigor: 2, endurance: 1, might: 2, spirit: 1 }, L6 = { vigor: 3, endurance: 2, might: 2, spirit: 2 }, L9 = { vigor: 4, endurance: 2, might: 3, spirit: 3 };
const ONLY = process.env.CAMPS?.split(','); // (CAMPS=r-town,t-cart: only these)
for (const [id, kit] of [['r-stream', {}], ['r-aqueduct', {}], ['r-town', { stats: L3, army: 1 }], ['l-north', { stats: L3 }], ['t-cart', {}], ['t-cart', { stats: L6, army: 1, beaten: 1 }], ['r-nave', { stats: L3, army: 1 }], ['r-chapel-end', { stats: L3 }], ['r-chapel-end', { stats: L3, army: 2 }], ['t-climb', { stats: L3 }], ['l-cross', { stats: L6, army: 1, beaten: 1 }], ['l-landing', { stats: L6, army: 1, beaten: 1 }], ['t-falls', { stats: L6, army: 1, beaten: 1 }], ['t-falls', { stats: L9, army: 2, beaten: 2 }], ['t-climb', { stats: L9, army: 2, beaten: 2 }]].filter(([id]) => !ONLY || ONLY.includes(id))) {
  for (const p of ['masher', 'first', 'learned']) {
    const rs = await page.evaluate(async ({ id, kit, p, n }) => { const { tryFight } = await import('/tests/profiles.js'), out = []; for (let i = 0; i < n; i++) out.push(await tryFight(game, `camp:${id}`, 0, p, {}, { kit, max: 120 })); return out; }, { id, kit, p, n });
    const m = (k) => rs.reduce((a, r) => a + r[k], 0) / n;
    console.log(`${id.padEnd(13)} army ${kit.army || 0} rivals beaten ${kit.beaten || 0}  ${p.padEnd(8)} won ${rs.filter((r) => r.win).length}/${n} (time out ${rs.filter((r) => r.end === 'time').length}), ${m('t').toFixed(0)} s, hits ${m('hits').toFixed(1)}, health left ${m('hp').toFixed(0)}%, flasks left ${m('flasks').toFixed(1)}, army left ${m('army').toFixed(1)}`);
  }
}
check(page.errors.length === 0, 'no console errors' + (page.errors.length ? ': ' + page.errors.slice(0, 2).join(' | ') : ''));
await close(page); done();
