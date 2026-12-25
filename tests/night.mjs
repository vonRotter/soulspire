// Another night (src/game/night.js): when it is offered, what is kept and what starts over, how the vale differs, the
// rivals' strength and words, and the golden band. The first night must be exactly as it was.
// Needs the dev server: npx vite --port 5174 --strictPort
import { open, close, check, done } from './helper.mjs';

const page = await open();
const r = await page.evaluate(async () => {
  const out = {}, N = await import('/src/game/night.js'), { CAMPS } = await import('/src/game/layout.js'), { freshSave } = await import('/src/game/game.js');
  const items = () => game.hud.menuState?.items.map((i) => i.label || i.html) || [];
  localStorage.clear(); game.loop = () => {};
  game.save = { ...freshSave(), god: 'hearth' }; game.showTitle(); out.offerNew = items().some((l) => /Another night/.test(l));
  game.begin(); out.first = { same: JSON.stringify(game.campsNow()) === JSON.stringify(CAMPS), rank: game.foeRank(), hp: game.nightHp(), dmg: game.nightDmg(), moss: game.foes.find((f) => f.camp === 'r-shore').max };
  const obs = game.world.obstacles.length;
  // a finished game
  Object.assign(game.save, { souls: 9, beaten: true, quill: true, third: true, ended: true, altars: { morrow: 'banished', quill: 'banished', third: 'banished' }, seals: { morrow: true, quill: true, third: true }, stats: { vigor: 4, endurance: 3, might: 3, spirit: 4 }, gear: ['oak', 'stone', 'guard'], staff: 'stone', rings: ['guard', null], flasksFound: 1, secrets: { 'library-flask': true, 'ruins-cache': true }, open: { x: true }, lit: { landing: true, ruins: true } });
  game.save.spire = { ...game.save.spire, stage: 3, won: true };
  game.showTitle(); out.offerUnchosen = items().some((l) => /Another night/.test(l));
  game.save.spire.choice = 'home'; game.begin(); out.sits = game.world.obstacles.length - obs;
  game.save.army = ['pup']; game.spawnCreature('pup', 1, 30, 0);
  game.showTitle(); out.offer = items().findIndex((l) => /Another night/.test(l));
  // Alma asks too
  game.begin(); Object.assign(game.player, { x: 6.4, z: 23.4 }); const a = game.nearAlma(); a?.act(); let n = 0; while (game.state === 'dialog' && n++ < 9) game.dialogNext();
  out.asks = items().join(); game.hud.menuState?.back(); out.stays = game.state;
  const before = game.save.souls; out.worth = game.friends.length;
  game.askNight(() => {}); game.hud.menuState.items[1].act(); out.gods = game.state; game.pickGod('tide');
  const s = game.save;
  out.kept = { level: s.level, staff: s.staff, ring: s.rings[0], flasks: s.flasksFound, god: s.god, gear: s.gear.length, souls: s.souls - before, flaskGone: s.secrets['library-flask'], urn: !s.secrets['ruins-cache'] };
  out.fresh = { beaten: s.beaten, quill: s.quill, third: s.third, seals: Object.keys(s.seals).length, ended: s.ended, choice: s.spire.choice, open: Object.keys(s.open).length, lit: Object.keys(s.lit).join(), army: s.army.length, friends: game.friends.length, mood: game.moodId, stood: game.world.obstacles.length - obs, boss: game.boss.state, keeper: game.keeper.state };
  out.night = s.night; out.offerAgain = game.nightReady();
  out.foes = { shore: game.foes.find((f) => f.camp === 'r-shore'), n: CAMPS.reduce((q, c) => q + c.foes.length, 0) === game.campsNow().reduce((q, c) => q + c.foes.length, 0) };
  out.foes.shore = { kind: out.foes.shore.kind, tough: out.foes.shore.tough };
  out.swaps = Object.keys(N.CAMP_SWAP).every((id) => CAMPS.some((c) => c.id === id && c.foes.length === N.CAMP_SWAP[id].length));
  // no foe of this night either wakes within reach of a shrine
  const { SHRINES } = await import('/src/game/layout.js'); out.margin = Math.min(...game.foes.flatMap((f) => SHRINES.map((q) => Math.hypot(f.hx - q.x, f.hz - q.z) - f.def.aggro)));
  // a rival: every move from the start, harder, and other words
  game.rivalDuelStart(game.boss, 'morrow'); out.rank = game.boss.rank; out.bossHp = game.boss.max; out.intro = game.nightK;
  const lines = []; const D = game.dialog; game.dialog = (who, l, next) => { lines.push(...l); }; game.keeperBegins?.(); game.dialog = D; out.alma = lines.join('|'); out.almaHp = game.keeper.max;
  // it lasts through a reload, and a broken value does no harm
  game.store(); out.saved = game.load().night;
  // won: the golden band, once a night
  out.bandBefore = !!game.player.model.bandG; game.nightWon(); out.band = s.bands; out.gold = game.player.model.bandG?.children.length; game.nightWon();
  // a third night, and the most it grows to
  s.night = 9; out.cap = [game.nightK, +game.nightHp().toFixed(2)];
  out.title = document.body.innerText.includes('undefined');
  return out;
});
check(!r.offerNew && !r.offerUnchosen && r.offer === 1, 'another night is offered on the title only once the lamp\'s choice is made');
check(r.first.same && r.first.rank === 0 && r.first.hp === 1 && r.first.dmg === 1 && r.first.moss === 40, 'the first night is as it was');
check(/tell it again/.test(r.asks) && r.stays === 'play', `Alma asks too, and you may stay ("${r.asks}")`);
check(r.gods === 'god' && r.kept.god === 'tide', 'you may choose the other god');
check(r.kept.level === 11 && r.kept.staff === 'stone' && r.kept.ring === 'guard' && r.kept.flasks === 1 && r.kept.gear === 3 && r.kept.flaskGone && r.kept.urn, 'level, gear, and the flask you found come along; the urns are full again');
check(r.kept.souls >= 2 * r.worth, `your creatures come along as what they are worth (${r.kept.souls} souls)`);
check(!r.fresh.beaten && !r.fresh.quill && !r.fresh.third && !r.fresh.seals && !r.fresh.ended && !r.fresh.choice && !r.fresh.open && r.fresh.lit === 'landing' && !r.fresh.friends && r.fresh.mood === null && r.fresh.boss === 'wait' && r.fresh.keeper === 'wait', 'the vale starts over, in its old dusk');
check(r.sits === 1 && r.fresh.stood === 0, 'nothing stands where Alma sat (no invisible wall)');
check(r.night === 1 && !r.offerAgain && r.saved === 1, 'it is the second night, also after a reload');
check(r.foes.shore.kind === 'horn' && r.foes.shore.tough === 2 && r.foes.n && r.swaps, 'other foes stand in many places, tougher, and no more of them');
check(r.margin > 2, `no foe of this night wakes within reach of a shrine either (${r.margin.toFixed(1)} m to spare)`);
check(r.rank === 2 && r.bossHp > 650 * 1.22 && r.almaHp > 1090 * 1.2 && /how this ends/.test(r.alma), `the rivals know all they know, harder (Morrow ${r.bossHp}, Alma ${r.almaHp}), and remember you`);
check(!r.bandBefore && r.band === 1 && r.gold >= 5, 'seen through, it gives a golden band on the hat');
check(r.cap[0] === 3 && !r.title, `it stops growing at the fourth night (${r.cap})`);
if (process.env.OUT) { await page.evaluate(() => { game.save.night = 1; game.begin(); game.save.spire.choice = 'home'; game.save.ended = true; game.showTitle(); game.askNight(() => {}); game.render(); }); await page.screenshot({ path: process.env.OUT + '/n1.png' }); }
check(page.errors.length === 0, 'no console errors' + (page.errors.length ? ': ' + page.errors.slice(0, 2).join(' | ') : ''));
await close(page); done();
