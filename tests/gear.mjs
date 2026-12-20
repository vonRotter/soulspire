// Levelling and gear (phase 2b): the price table and the caps, what each stat point does, what each staff and ring
// does, equipping and unequipping (two ring slots), the gear in the world (reachable, off the way, taken once), the
// rivals' gifts, the shrine's menu by keyboard and by gamepad, the staffs on the wizard (budget, roll), and the save
// (kept over a reload; old saves load). SHOTS_DIR=dir saves the menus and each staff on the wizard.
// Needs the dev server: npx vite --port 5174 --strictPort (or SPIRE_URL=...)
import { open, close, check, done, SHOTS } from './helper.mjs';

let page = await open();
await page.evaluate(() => {
  localStorage.clear();
  game.save = { ...game.save, god: 'hearth' };
  game.begin();
  const I = game.input;
  window.T = {
    B: { x: 28, z: 2 }, // open ground in the hub (as in tests/combat.mjs)
    /** A fresh level-1 wizard with only the starting staff, and a bare field (no foes but the ones asked for). */
    fresh(kinds = [], keep = false) {
      for (const f of game.foes) { f.alive = false; game.scene.remove(f.obj); }
      for (const s of game.shots) game.scene.remove(s.obj);
      game.foes = []; game.shots = []; game.hitStop = 0; game.tips = [];
      if (!keep) Object.assign(game.save, { stats: null, gear: null, staff: null, rings: null, souls: 0, soulCarry: 0 });
      game.recomputeStats(); game.applyGear();
      const P = game.player;
      Object.assign(P, { x: T.B.x, z: T.B.z, face: Math.PI, cd: [0, 0], hp: P.maxHp, stam: game.stats.maxStam, stamWait: 0, mana: game.stats.maxMana, atk: null, buf: null, cast: null, roll: 0, stun: 0, down: 0, getUp: 0, inv: 0, block: false, parryT: 0, parryCd: 0, drink: 0, lock: null, chainT: 0, afterRoll: 0, afterSprint: 0, rest: null });
      game.camYaw = 0;
      I.fake = { held: new Set(), move: { x: 0, y: 0 } };
      return kinds.map(([kind, dx, dz]) => { const e = game.makeFoe(kind, P.x + dx, P.z + dz, {}); game.foes.push(e); return e; });
    },
    /** A light blow (or another) on a foe in front, held still: the damage, the poise it takes, its stamina, its length. */
    blow(id = 'l1') {
      const [e] = T.fresh([['moss', 0, -1.6]], true); // (keeping the stats and gear)
      return T.blowOn(e, id);
    },
    blowOn(e, id = 'l1') {
      const P = game.player;
      Object.assign(e, { hp: 999, max: 999, poise: 999, cool: 1e9, state: 'chase', notice: 1 });
      P.face = Math.PI; P.stam = game.stats.maxStam; P.mana = 50;
      const st0 = P.stam, mana0 = P.mana;
      game.startAttack(id);
      const stam = st0 - P.stam;
      let t = 0;
      while (P.atk && t < 5) { game.updateAttack(1 / 60); t += 1 / 60; }
      return { dmg: 999 - e.hp, poise: Math.round(999 - e.poise), stam, t: +t.toFixed(2), mana: +(P.mana - mana0).toFixed(1) };
    },
    /** A spell's damage on a foe in front (the first spell: Ember Bolt, 12). */
    spell() {
      const [e] = T.fresh([['moss', 0, -5]], true);
      Object.assign(e, { hp: 999, max: 999, poise: 999, cool: 1e9, state: 'chase', notice: 1 });
      return e;
    },
    tap(b) { I.fake.held = new Set([b]); game.step(1 / 30); I.fake.held = new Set(); game.step(1 / 30); },
  };
});

// ---------- the price table and the caps ----------
const prices = await page.evaluate(async () => {
  const S = await import('/src/game/stats.js');
  T.fresh();
  const out = { table: S.PRICES.slice(1), plus2: S.PRICES.slice(1).every((p, i) => p === i + 3), last: S.PRICES.length - 1 };
  // buy Vigor all the way up: each buy costs the level's price; the tenth point is the last
  game.save.souls = 10000;
  const spent = [];
  for (let i = 0; i < 12; i++) { const s0 = game.save.souls, ok = game.buyStat('vigor'); spent.push(ok ? s0 - game.save.souls : 0); }
  out.spent = spent; out.vigor = game.save.stats.vigor; out.level = game.stats.level;
  // everything to the top: level 37, and no price past it
  for (const k of S.STAT_IDS) while (game.buyStat(k));
  out.top = game.stats.level; out.topPrice = S.priceOf(game.stats.level); out.all = S.STAT_IDS.map((k) => game.save.stats[k]);
  // not enough souls: nothing changes
  T.fresh(); game.save.souls = 2; out.poor = game.buyStat('might'); out.poorSouls = game.save.souls; out.poorMight = game.save.stats.might;
  return out;
});
check(prices.plus2 && prices.table.length === 36, `prices in one table: the next level costs the level plus 2 souls (${prices.table.slice(0, 12).join(', ')}, ... ${prices.table.at(-1)})`);
check(prices.spent.join() === '3,4,5,6,7,8,9,10,11,0,0,0' && prices.vigor === 10 && prices.level === 10, `a stat stops at 10; each point costs the level's price (${prices.spent.join(', ')})`);
check(prices.top === 37 && prices.topPrice === Infinity && prices.all.every((v) => v === 10), `all four at 10 is level 37, the highest (${JSON.stringify(prices.all)})`);
check(prices.poor === false && prices.poorSouls === 2 && prices.poorMight === 1, 'without enough souls, nothing is bought');

// ---------- each stat's point ----------
const stat = await page.evaluate(() => {
  const out = {}, P = game.player, buy = (k, n = 1) => { game.save.souls = 1000; for (let i = 0; i < n; i++) game.buyStat(k); };
  T.fresh(); buy('vigor', 2); out.vigor = [game.stats.maxHp, P.maxHp, P.hp];
  T.fresh(); buy('endurance', 2); P.stam = 0; P.stamWait = 0; game.simulate(4); out.endurance = [game.stats.maxStam, Math.round(P.stam)];
  out.might = [1, 2, 4, 10].map((m) => { T.fresh(); buy('might', m - 1); return T.blow('l1'); }).map((b) => `${b.dmg}/${b.poise}`);
  out.spirit = [1, 3, 5, 7, 9, 10].map((s) => { T.fresh(); buy('spirit', s - 1); return [game.stats.maxMana, game.stats.armyCap]; });
  // spell power: an Ember Bolt (12) at Spirit 1 and Spirit 6
  out.spell = [1, 6].map((s) => {
    T.fresh(); buy('spirit', s - 1); const e = T.spell(); P.mana = game.stats.maxMana;
    game.cast(0); for (let i = 0; i < 60 && e.hp === 999; i++) game.step(1 / 30);
    return 999 - e.hp;
  });
  T.fresh(); buy('spirit', 2); P.mana = 0; game.simulate(1); out.manaCap = game.stats.maxMana; P.mana = 500; game.step(1 / 30); out.manaClamp = Math.round(P.mana);
  return out;
});
check(stat.vigor.join() === '120,120,120', `Vigor: +10 health a point (Vigor 3: ${stat.vigor[0]})`);
check(stat.endurance.join() === '120,120', `Endurance: +10 stamina a point, and it fills to the new top (${stat.endurance.join(', ')})`);
check(stat.might.join() === '10/12,11/13,13/16,19/23', `Might: staff damage and poise damage +10% a point (light blow at Might 1, 2, 4, 10: ${stat.might.join(', ')})`);
check(stat.spirit.map((s) => s[0]).join() === '100,120,140,160,180,190' && stat.spirit.map((s) => s[1]).join() === '2,3,4,5,6,6', `Spirit: +10 magic a point, and creatures to lead 2 to 6 (${JSON.stringify(stat.spirit)})`);
check(stat.spell.join() === '12,17', `Spirit: spells +8% a point (Ember Bolt at Spirit 1 and 6: ${stat.spell.join(', ')})`);
check(stat.manaCap === 120 && stat.manaClamp === 120, 'magic fills to the new top, no further');

// ---------- the staffs ----------
const staffs = await page.evaluate(() => {
  const out = {}, P = game.player;
  for (const id of ['oak', 'stone', 'wand', 'well']) {
    T.fresh(); game.giveGear(id); game.equip('staff', id);
    const l1 = T.blow('l1'), heavy = T.blow('heavy');
    const e = T.spell(); P.mana = 100;
    game.cast(0); for (let i = 0; i < 60 && e.hp === 999; i++) game.step(1 / 30);
    out[id] = { l1, heavy: heavy.dmg, spell: 999 - e.hp, look: P.model.staffLook };
  }
  return out;
});
const sf = staffs;
check(sf.oak.l1.dmg === 10 && sf.oak.l1.stam === 14 && sf.oak.l1.mana === 5 && sf.oak.spell === 12 && sf.oak.look === 'oak', `Wanderer's Staff: as before (light 10, 14 stamina, 5 magic back, Ember Bolt 12; ${JSON.stringify(sf.oak)})`);
check(sf.stone.l1.dmg === 13 && sf.stone.l1.poise === 19 && sf.stone.l1.stam === 18 && sf.stone.l1.t > sf.oak.l1.t * 1.15 && sf.stone.heavy === 29 && sf.stone.look === 'stone', `Stonehead Staff: slower, +30% damage, +60% poise, +30% stamina (${JSON.stringify(sf.stone)})`);
check(sf.wand.l1.dmg === 8 && sf.wand.l1.stam === 11 && sf.wand.l1.t < sf.oak.l1.t * 0.85 && sf.wand.spell === 16 && sf.wand.look === 'wand', `Willow Wand: quicker, 25% softer, spells +35% (${JSON.stringify(sf.wand)})`);
check(sf.well.l1.mana === 12 && sf.well.l1.dmg === 9 && sf.well.look === 'well', `Wellspring Staff: 12 magic back a hit, a little softer (${JSON.stringify(sf.well)})`);

// ---------- the rings ----------
const rings = await page.evaluate(() => {
  const out = {}, P = game.player, wear = (id, slot = 0) => { game.giveGear(id); return game.equip(slot, id); };
  // Guard: the parry window when the guard comes up
  const parryT = () => { P.parryCd = 0; P.block = false; game.input.fake.held = new Set(['block']); game.step(1 / 60); game.input.fake.held = new Set(); return +P.parryT.toFixed(3); };
  T.fresh(); out.parry = [parryT()]; T.fresh(); wear('guard'); out.parry.push(parryT());
  // Hush: a Mossling 8 m off, looking at you, notices you; with the ring, not (sight and hearing about half as far)
  const notice = () => { const [e] = T.fresh([['moss', 0, -8]]); e.face = 0; e.notice = 0; P.speed = 4; game.foeSense(e, 0.1, 8); const a = e.notice; e.notice = 0; P.speed = 4; return a; };
  out.hush = [notice()];
  { const [e] = T.fresh([['moss', 0, -8]]); wear('hush'); e.face = 0; e.notice = 0; P.speed = 4; game.foeSense(e, 0.1, 8); out.hush.push(e.notice); }
  { const [e] = T.fresh([['moss', 0, -1.2]]); wear('hush'); e.face = Math.PI; e.notice = 0; P.speed = 4; game.foeSense(e, 0.1, 1.2); out.hushClose = e.notice; } // (right behind it: still heard)
  // Soul: 50% more souls (what is left over carries to the next)
  T.fresh(); out.soul = [game.gainSoul(4), game.save.souls];
  T.fresh(); wear('soul'); out.soul.push(game.gainSoul(1), game.gainSoul(1), game.gainSoul(10), game.save.souls);
  // Flask: a flask heals 60, not 38
  const sip = () => { P.hp = 20; P.flasks = 3; game.drinkFlask(); for (let i = 0; i < 40; i++) game.step(1 / 30); return P.hp - 20; };
  T.fresh(); out.flask = [sip()]; T.fresh(); wear('flask'); out.flask.push(sip());
  // Breath: stamina back a third faster (46 a second, 62 with the ring)
  const regen = () => { P.stam = 0; P.stamWait = 0; game.step(0.5); return Math.round(P.stam * 2); };
  T.fresh(); out.breath = [regen()]; T.fresh(); wear('breath'); out.breath.push(regen());
  // Banner: one more creature, creatures 25% tougher, never past 6
  T.fresh(); wear('banner'); out.banner = [game.stats.armyCap, game.stats.creatureHpMul];
  game.save.souls = 1000; for (let i = 0; i < 9; i++) game.buyStat('spirit'); out.banner.push(game.stats.armyCap);
  return out;
});
check(rings.parry.join() === '0.22,0.34', `Guard Ring: the parry window 0.22 → 0.34 s (${rings.parry.join(' → ')})`);
check(rings.hush[0] > 0 && rings.hush[1] === 0 && rings.hushClose > 0, `Hush Ring: a foe 8 m away sees you without it, not with it; close by it still hears you (${JSON.stringify(rings)})`);
check(rings.soul.join() === '4,4,1,2,15,18', `Soul Ring: 50% more souls (1, then 2, then 15 for 10: ${rings.soul.join(', ')})`);
check(rings.flask.join() === '38,60', `Flask Ring: a flask heals 60, not 38 (${rings.flask.join(' → ')})`);
check(rings.breath[0] === 46 && rings.breath[1] === 62, `Breath Ring: stamina back 46 → 62 a second (${rings.breath.join(' → ')})`);
check(rings.banner.join() === '3,1.25,6', `Banner Ring: one more creature (2 → 3), 25% tougher, never past 6 (${rings.banner.join(', ')})`);

// ---------- equipping: a staff, two ring slots, nothing you do not have ----------
const eq = await page.evaluate(() => {
  const out = {}, s = game.save;
  T.fresh();
  out.notOwned = [game.equip('staff', 'wand'), game.equip(0, 'guard')];
  out.start = { staff: s.staff, rings: s.rings.join() };
  for (const id of ['wand', 'guard', 'hush', 'soul']) game.giveGear(id);
  out.dup = game.giveGear('guard');
  game.equip('staff', 'wand'); game.equip(0, 'guard'); game.equip(1, 'hush');
  out.two = { staff: s.staff, rings: s.rings.join(), parry: game.stats.parryWin, hush: game.stats.noticeMul, model: game.player.model.staffLook };
  game.equip(1, 'guard'); // moves it: the Hush Ring goes to the other hand
  out.swap = s.rings.join();
  game.equip(0, 'soul'); out.three = s.rings.join();
  game.equip(0, null); game.equip(1, null); out.off = { rings: s.rings.join(), parry: game.stats.parryWin, soul: game.stats.soulMul };
  game.equip('staff', 'oak'); out.back = game.player.model.staffLook;
  out.staffAsRing = game.equip(0, 'wand'); out.ringAsStaff = game.equip('staff', 'soul');
  return out;
});
check(eq.notOwned.join() === 'false,false' && eq.start.staff === 'oak' && eq.start.rings === ',', 'a new game: the Wanderer\'s Staff, no rings; gear you do not have cannot be worn');
check(eq.dup === false && eq.two.staff === 'wand' && eq.two.rings === 'guard,hush' && eq.two.parry === 0.12 && eq.two.hush === 0.55 && eq.two.model === 'wand', `a staff and two rings at once, both rings working (${JSON.stringify(eq.two)})`);
check(eq.swap === 'hush,guard' && eq.three === 'soul,guard', `a ring worn on the other hand moves over (${eq.swap}; then ${eq.three})`);
check(eq.off.rings === ',' && eq.off.parry === 0 && eq.off.soul === 1 && eq.back === 'oak', 'rings come off again, and their effects go');
check(eq.staffAsRing === false && eq.ringAsStaff === false, 'a staff cannot go on a finger, nor a ring in the hand');

// ---------- the gear in the world: reachable from the hub, off the way, taken once, explained once ----------
const world = await page.evaluate(async () => {
  const F = await import('/tests/flood.js');
  const L = await import('/src/game/layout.js');
  const TR = await import('/src/game/terrain.js');
  const WW = await import('/src/game/world.js');
  const S = await import('/src/game/stats.js');
  const { t } = await import('/src/core/i18n.js');
  T.fresh();
  game.save.tips.gear = false;
  const hub = WW.shrineSeat(L.SHRINES.find((s) => s.id === 'landing'), 2.4);
  const inSummit = (x, z) => Math.hypot(x - L.SUMMIT.x, z - L.SUMMIT.z) < L.SUMMIT.r;
  const segD = (x, z, [ax, az], [bx, bz]) => { const lx = bx - ax, lz = bz - az, k = Math.max(0, Math.min(1, ((x - ax) * lx + (z - az) * lz) / (lx * lx + lz * lz))); return Math.hypot(x - ax - lx * k, z - az - lz * k); };
  const routeD = (x, z) => Math.min(...Object.values(L.ROUTES).flatMap((r) => r.slice(1).map((b, i) => segD(x, z, r[i], b))));
  const out = { spots: [] };
  const P = game.player;
  for (const sp of L.GEAR_SPOTS) {
    // walking only in the hub and the spot's own region, with no arena crossed
    const m = F.walkMask(game.world, (x, z) => TR.inArena(x, z) || TR.inRead(x, z) || inSummit(x, z) || !['hub', sp.region].includes(F.regionAt(x, z)), 0.4); // (with the autopilot's wider margin: no squeezing through)
    const f = F.flood(m, hub.x, hub.z), back = F.flood(m, sp.x, sp.z); // (both ways: from the hub to it, and from it home)
    const r = { id: sp.id, home: Math.round(back.at(hub.x, hub.z)), kind: S.GEAR_KIND(sp.id), reach: Math.round(f.at(sp.x, sp.z)), off: +routeD(sp.x, sp.z).toFixed(1), region: F.regionAt(sp.x, sp.z) === sp.region };
    r.shown = game.gearSpots.find((q) => q.id === sp.id).g.visible;
    for (const [dx, dz] of [[5, 0], [-5, 0], [0, 5], [0, -5], [3.5, 3.5], [-3.5, -3.5], [3.5, -3.5], [-3.5, 3.5]]) { // (a few steps away, on walkable ground)
      P.x = sp.x + dx; P.z = sp.z + dz; game.step(1 / 30);
      const d = Math.hypot(P.x - sp.x, P.z - sp.z);
      if (d > 2.5 && d < 8) { r.hint = game.hud.prompt.textContent; break; }
    }
    P.x = sp.x + 1.2; P.z = sp.z; game.step(1 / 30);
    const u = game.nearUse(); r.label = u?.label; u?.act();
    r.got = game.save.gear.includes(sp.id); r.gone = !game.gearSpots.find((q) => q.id === sp.id).g.visible; r.again = !!game.nearGear();
    r.toast = game.hud.toastEl.textContent.includes(t(`gear.${sp.id}`));
    out.spots.push(r);
  }
  out.tip = game.save.tips.gear;
  out.tipText = game.hud.tipEl.textContent + ' | ' + game.tips.join(' | ');
  out.kinds = L.GEAR_SPOTS.map((s) => S.GEAR_KIND(s.id));
  out.regions = [...new Set(L.GEAR_SPOTS.map((s) => s.region))].sort().join();
  return out;
});
for (const r of world.spots) check(Number.isFinite(r.reach) && Number.isFinite(r.home) && r.region && r.off > 5 && r.shown && /glows/.test(r.hint) && !!r.label && r.got && r.gone && !r.again && r.toast, `${r.id} (${r.kind}): reachable from the hub through its region (${r.reach} m), ${r.off} m off the main ways, glows and says what it is, taken once (${JSON.stringify(r)})`);
check(world.spots.length === 6 && world.kinds.filter((k) => k === 'staff').length === 1 && world.regions === 'library,ruins,terraces', `six pieces in the world (a staff and five rings), two in each region (${world.kinds.join(', ')})`);
check(world.tip && /Rest at a shrine/.test(world.tipText), `the first gear found says how to put it on (${world.tipText})`);

// ---------- the rivals' gifts ----------
const gifts = await page.evaluate(() => {
  T.fresh();
  const out = { direct: [game.rivalReward('morrow'), game.rivalReward('quill'), game.rivalReward('third'), game.rivalReward('morrow'), game.rivalReward('nobody')], gear: game.save.gear.join() };
  // Morrow yields in the duel: the gift comes once the words are said
  T.fresh();
  const B = game.boss; game.save.beaten = false; B.state = 'duel'; B.hp = 5;
  game.hurt(B, 50, null, true);
  for (let i = 0; i < 6 && game.state === 'dialog'; i++) game.dialogNext();
  out.morrow = game.save.gear.includes('stone') && game.save.beaten;
  game.hud.menu(null); game.state = 'play';
  const Q = game.quill; game.save.quill = false; Q.state = 'duel'; Q.hp = 5;
  game.hurt(Q, 50, null, true);
  for (let i = 0; i < 6 && game.state === 'dialog'; i++) game.dialogNext();
  out.quill = game.save.gear.includes('wand') && game.save.quill;
  game.hud.menu(null); game.state = 'play';
  return out;
});
check(gifts.direct.join() === 'true,true,true,false,false' && gifts.gear === 'oak,stone,wand,banner', `rivalReward: Morrow the Stonehead Staff, Quill the Willow Wand, the third rival the Banner Ring; once each (${gifts.gear})`);
check(gifts.morrow && gifts.quill, 'Morrow and Quill give their gift when they yield in the duel');

// ---------- the shrine's menu, by keyboard and by gamepad ----------
const menu = await page.evaluate(async () => {
  const { t } = await import('/src/core/i18n.js');
  game.loop = () => {}; // the steps are taken by hand
  const P = game.player, I = game.input, out = {};
  const s = game.world.shrines.find((q) => q.id === 'landing');
  const atFire = () => { T.fresh(); I.fake = null; game.save.souls = 30; game.save.tips.rested = false; P.x = s.x; P.z = s.z + 2; game.rest(s); for (let i = 0; i < 15; i++) game.step(1 / 30); };
  const key = (code) => { dispatchEvent(new KeyboardEvent('keydown', { code })); game.step(1 / 30); dispatchEvent(new KeyboardEvent('keyup', { code })); game.step(1 / 30); };
  // the first rest says what levelling is; the prompt by the fire says what E does
  atFire();
  out.firstTip = game.hud.tipEl.textContent;
  out.prompt = game.hud.prompt.textContent;
  // keyboard: E opens the menu; Enter: grow stronger; down, Enter: a point in Endurance; down, Enter: Might
  key('KeyE'); out.kOpen = game.state === 'shrine' && !!game.hud.menuState;
  key('Enter'); out.kLevel = document.querySelector('.overlay h2')?.textContent;
  key('ArrowDown'); key('Enter');
  key('ArrowDown'); key('Enter');
  out.kStats = JSON.stringify(game.save.stats); out.kSouls = game.save.souls;
  // Esc back to the shrine's menu, down, Enter: gear; Enter: the staff; down, Enter: the second staff
  game.giveGear('wand'); game.giveGear('guard');
  key('Escape'); out.kBack = document.querySelector('.overlay h2')?.textContent;
  key('ArrowDown'); key('Enter'); out.kGear = document.querySelector('.overlay h2')?.textContent;
  key('Enter'); key('ArrowDown'); key('Enter');
  out.kStaff = game.save.staff;
  // ring 1: down, Enter, down (past "No ring"), Enter
  key('ArrowDown'); key('Enter'); key('ArrowDown'); key('Enter');
  out.kRing = game.save.rings.join();
  key('Escape'); key('Escape'); out.kClosed = game.state === 'play' && !game.hud.menuState && !!P.rest;
  // moving gets you up (the menu closed)
  I.fake = { held: new Set(), move: { x: 0, y: -1 } }; for (let i = 0; i < 10; i++) game.step(1 / 30); I.fake = null;
  out.kUp = !P.rest;

  // gamepad: B by the fire opens the menu, the D-pad moves, A picks, B goes back
  const pad = { mapping: 'standard', connected: true, buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })), axes: [0, 0, 0, 0] };
  Object.defineProperty(navigator, 'getGamepads', { value: () => [pad], configurable: true });
  const btn = (i) => { pad.buttons[i].pressed = true; pad.buttons[i].value = 1; game.step(1 / 30); pad.buttons[i].pressed = false; pad.buttons[i].value = 0; game.step(1 / 30); };
  atFire();
  game.giveGear('wand'); game.equip('staff', 'wand');
  btn(14); // (the D-pad's left: nothing by the fire, but now the pad is in use)
  out.pPrompt = game.hud.prompt.textContent;
  btn(1); out.pOpen = game.state === 'shrine';
  btn(0); // A: grow stronger
  btn(13); btn(13); btn(13); btn(0); // D-pad down three times: Spirit
  out.pStats = JSON.stringify(game.save.stats);
  btn(1); // B: back to the shrine's menu
  btn(13); btn(0); // gear
  btn(0); // the staff
  btn(12); btn(0); // D-pad up (from the worn one): the first staff
  out.pStaff = game.save.staff;
  btn(1); btn(1); out.pClosed = game.state === 'play' && !game.hud.menuState;
  // the stick moves the menu too
  btn(1); btn(0); pad.axes[1] = 1; for (let i = 0; i < 3; i++) game.step(1 / 30); pad.axes[1] = 0; game.step(1 / 30);
  out.stickIndex = game.hud.menuState?.index;
  btn(1); btn(1);
  Object.defineProperty(navigator, 'getGamepads', { value: () => [], configurable: true });
  game.step(1 / 30);
  return out;
});
check(/Press E by the fire to spend souls and grow stronger/.test(menu.firstTip), `the first rest says what levelling is, in one sentence (${menu.firstTip})`);
check(/E.*grow stronger, change gear.*Move to get up/.test(menu.prompt), `by the fire the prompt says what E does (${menu.prompt})`);
check(menu.kOpen && menu.kLevel === 'Grow stronger', 'keyboard: E by the fire opens the shrine\'s menu, Enter goes to Grow stronger');
check(menu.kStats === '{"vigor":1,"endurance":2,"might":2,"spirit":1}' && menu.kSouls === 30 - 3 - 4, `keyboard: arrows and Enter buy a point at a time (${menu.kStats}, ${menu.kSouls} souls left)`);
check(menu.kBack === 'By the fire' && menu.kGear === 'Gear' && menu.kStaff === 'wand' && menu.kRing === 'guard,', `keyboard: Esc goes back; Gear: a staff and a ring put on (${menu.kStaff}; ${menu.kRing})`);
check(menu.kClosed && menu.kUp, 'keyboard: Esc closes the menu, still sitting; moving gets you up');
check(/^B /.test(menu.pPrompt) && menu.pOpen && menu.pStats === '{"vigor":1,"endurance":1,"might":1,"spirit":2}' && menu.pStaff === 'oak' && menu.pClosed, `gamepad: B opens, the D-pad moves, A picks, B goes back (${menu.pStats}, ${menu.pStaff}, prompt "${menu.pPrompt}")`);
check(menu.stickIndex === 1, 'gamepad: the left stick moves through the menu too');

// ---------- the staffs on the wizard: within budget, and the roll stays above the ground ----------
const looks = await page.evaluate(async () => {
  const THREE = await import('/node_modules/three/build/three.module.js');
  const out = {}, M = game.player.model, box = new THREE.Box3();
  for (const look of ['oak', 'stone', 'wand', 'well']) {
    M.setStaff(look);
    let tris = 0, draws = 0;
    M.group.traverse((o) => { if (o.isMesh) { draws++; tris += (o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position.count) / 3; } });
    let low = Infinity, high = -Infinity;
    for (const back of [false, true]) for (let i = 0; i <= 40; i++) {
      M.roll(1, back); M.rollT = 1 - i / 40; M.update(0, 0); M.group.updateMatrixWorld(true);
      box.setFromObject(M.group, true); const y = box.min.y - M.group.position.y; low = Math.min(low, y); high = Math.max(high, y);
    }
    M.rollT = 0; M.update(0, 0);
    M.staff.updateMatrixWorld(true); box.setFromObject(M.staffKit, true);
    out[look] = { tris: Math.round(tris), draws, low: +low.toFixed(3), high: +high.toFixed(3), len: +box.getSize(new THREE.Vector3()).length().toFixed(2) };
  }
  M.setStaff('oak');
  return out;
});
for (const [k, r] of Object.entries(looks)) check(r.tris <= 14000 && r.draws <= 60 && r.low > -0.02 && r.high < 0.6, `the ${k} staff on the wizard: ${r.tris} triangles, ${r.draws} draws (within 14000 and 60); rolling, nothing dips below the feet (${r.low}..${r.high})`);
check(new Set(Object.values(looks).map((r) => r.len)).size === 4, `each staff looks different (sizes ${Object.values(looks).map((r) => r.len).join(', ')})`);
check(page.errors.length === 0, 'no console errors' + (page.errors.length ? ': ' + page.errors.join(' | ') : ''));

// ---------- the save: kept over a reload, old saves load ----------
await page.evaluate(() => {
  T.fresh(); game.save.souls = 100;
  game.buyStat('vigor'); game.buyStat('spirit'); game.buyStat('spirit');
  game.giveGear('stone'); game.giveGear('hush'); game.giveGear('flask');
  game.equip('staff', 'stone'); game.equip(0, 'flask'); game.equip(1, 'hush');
  game.store();
});
const reload = async () => { await page.reload(); await page.waitForFunction(() => !!window.game, null, { timeout: 30000 }); await page.waitForTimeout(500); };
await reload();
const kept = await page.evaluate(() => {
  game.begin();
  const s = game.save;
  return { stats: JSON.stringify(s.stats), level: s.level, gear: s.gear.join(), staff: s.staff, rings: s.rings.join(), maxHp: game.player.maxHp, cap: game.stats.armyCap, heal: game.stats.flaskHeal, look: game.player.model.staffLook, shown: game.gearSpots.filter((q) => q.g.visible).map((q) => q.id).join() };
});
check(kept.stats === '{"vigor":2,"endurance":1,"might":1,"spirit":3}' && kept.level === 4 && kept.gear === 'oak,stone,hush,flask' && kept.staff === 'stone' && kept.rings === 'flask,hush', `level, stats, gear and what is worn are kept over a reload (${JSON.stringify(kept)})`);
check(kept.maxHp === 110 && kept.cap === 3 && kept.heal === 60 && kept.look === 'stone' && kept.shown === 'guard,soul,well,breath', 'and they work after it: health, creatures, the ring, the staff in hand, the gear already found gone from the world');
// an old save (before levelling and gear): it loads at level 1 with the first staff
const old = await page.evaluate(() => {
  const key = Object.keys(localStorage).find((k) => /soulspire\.v1$/.test(k));
  localStorage.setItem(key, JSON.stringify({ god: 'tide', souls: 12, lit: { landing: true, ruins: true }, respawn: 'ruins', beaten: true, faded: 2, collected: 30, tips: {}, pile: null, world: 2, open: {}, secrets: {}, flasksFound: 0 }));
  return true;
});
await reload();
const oldR = await page.evaluate(() => {
  game.begin();
  const s = game.save;
  return { level: s.level, stats: JSON.stringify(s.stats), gear: s.gear.join(), staff: s.staff, rings: s.rings.join(), souls: s.souls, beaten: s.beaten, maxHp: game.player.maxHp, state: game.state };
});
check(oldR.level === 1 && oldR.gear === 'oak' && oldR.staff === 'oak' && oldR.rings === ',' && oldR.souls === 12 && oldR.beaten && oldR.maxHp === 100 && oldR.state === 'play', `an old save loads: level 1, the Wanderer's Staff, everything else kept (${JSON.stringify(oldR)})`);

// ---------- pictures ----------
if (SHOTS) {
  await page.evaluate(() => {
    const s = game.world.shrines.find((q) => q.id === 'landing'), P = game.player;
    game.save.souls = 42; P.x = s.x; P.z = s.z + 2; game.rest(s); game.simulate(1.5);
    for (const id of ['stone', 'wand', 'guard', 'hush']) game.giveGear(id);
    game.hud.toast('', 0); game.hud.tip('', 0); game.tips = []; game.hud.bannerT = 0.01; game.regionT = game.time;
    game.shrineMenu(); game.levelMenu(2);
  });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${SHOTS}/menu-level.png` });
  await page.evaluate(() => game.gearMenu(0));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/menu-gear.png` });
  await page.evaluate(() => game.gearChoice(0));
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${SHOTS}/menu-ring.png` });
  await page.evaluate(() => { game.closeShrine(); game.standUp(true); game.loop = () => {}; });
  for (const look of ['oak', 'stone', 'wand', 'well']) {
    await page.evaluate((look) => {
      const P = game.player, M = P.model;
      game.save.gear = ['oak', 'stone', 'wand', 'well']; game.equip('staff', look);
      P.x = 28; P.z = 2; P.face = 0.6; game.step(1 / 30); M.group.position.set(P.x, P.y, P.z); M.group.rotation.y = P.face; M.swing = null; M.update(0.5, 0);
      game.hud.show(false);
      const a = P.face - 0.75; // (from the front, on the staff's side)
      game.camera.position.set(P.x + Math.sin(a) * 2.9, M.group.position.y + 1.45, P.z + Math.cos(a) * 2.9);
      game.camera.lookAt(P.x - Math.cos(P.face) * 0.3, M.group.position.y + 1.15, P.z + Math.sin(P.face) * 0.3);
      game.render();
    }, look);
    await page.screenshot({ path: `${SHOTS}/staff-${look}.png` });
  }
  for (const id of ['guard', 'well', 'flask']) {
    await page.evaluate(async (id) => {
      const L = await import('/src/game/layout.js');
      const sp = L.GEAR_SPOTS.find((q) => q.id === id), P = game.player;
      game.save.gear = game.save.gear.filter((g) => g !== id); game.applyGear();
      P.x = sp.x + 4; P.z = sp.z + 3; P.face = Math.atan2(sp.x - P.x, sp.z - P.z); game.camYaw = P.face + Math.PI;
      game.hud.show(true);
      for (let i = 0; i < 40; i++) game.step(1 / 30);
      game.render();
    }, id);
    await page.screenshot({ path: `${SHOTS}/pickup-${id}.png` });
  }
}
check(page.errors.length === 0, 'no console errors after reloading' + (page.errors.length ? ': ' + page.errors.join(' | ') : ''));
await close(page);
done();
