// The army and the Sacrifice-style rules (phase 2a): summoning (souls and magic, the cap of six, the channel a hit
// breaks, the summon button: a tap picks the kind, holding it calls one), the four orders (follow, attack, hold, fall
// back) through their buttons, souls left on the ground (picked up by the wizard and by creatures that follow), a
// fallen creature's souls, the mana wells (the ritual, a hit, moving off, a rival's well and its guards, the magic they
// give back), the altars (a yielded rival waits there; the ritual needs a creature, brings the rival's guards, gives the
// creature up, banishes the rival, breaks a seal) for Morrow and Quill through their own fight code and for the third
// rival through rivalYielded('third'), all three seals opening the spire and the ending, Gentle, and saving and loading
// all of it (and an old save).
// Needs the dev server: npx vite --port 5174 --strictPort
import { open, close, check, done } from './helper.mjs';

const page = await open();
const setup = async () => page.evaluate(() => {
  const I = game.input, toast = game.hud.toast.bind(game.hud);
  game.hud.toast = (m, ...a) => { T.shown.push(m); return toast(m, ...a); };
  window.T = {
    shown: [],
    B: { x: 28, z: 2 }, // open ground in the hub (east of the spire's crag)
    fresh({ souls = 40, at = T.B, god = null, spirit = 10 } = {}) {
      if (god && game.save.god !== god) { game.save.god = god; game.begin(); }
      // (Spirit 10 leads six; the levelling's own rules for the cap are checked below)
      game.save.stats.spirit = spirit; game.save.rings = [null, null]; game.recomputeStats();
      for (const f of game.foes) { f.alive = false; game.scene.remove(f.obj); }
      game.foes = []; game.hitStop = 0; game.shake = 0; game.tips = [];
      for (const c of [...game.friends]) { game.scene.remove(c.obj); }
      game.friends = [];
      for (const s of game.souls) game.scene.remove(s.obj);
      game.souls = [];
      for (const k of Object.keys(game.save.tips)) delete game.save.tips[k];
      game.save.souls = souls; game.save.order = 'follow'; game.save.pick = 0;
      const P = game.player;
      Object.assign(P, { x: at.x, z: at.z, face: Math.PI, hp: 100, stam: 100, stamWait: 0, mana: 100, atk: null, buf: null, cast: null, roll: 0, stun: 0, down: 0, getUp: 0, inv: 0, block: false, parryT: 0, parryCd: 0, drink: 0, lock: null, chainT: 0, afterRoll: 0, afterSprint: 0, rest: null, channel: null, ritual: null, sumHold: 0, sumUsed: false });
      P.model.kneel = false;
      game.ritualProg = {};
      game.camYaw = 0;
      game.state = 'play';
      I.fake = { held: new Set(), move: { x: 0, y: 0 } };
    },
    hold(n, held = [], move = { x: 0, y: 0 }, each = null) {
      for (let i = 0; i < n; i++) { I.fake.held = new Set(held); I.fake.move = move; game.hitStop = 0; game.step(1 / 30); each?.(i); }
      I.fake.held = new Set();
    },
    tap(b) { T.hold(1, [b]); T.hold(1); },
    foe(kind, dx, dz, extra = {}) { const P = game.player, e = game.makeFoe(kind, P.x + dx, P.z + dz, extra); game.foes.push(e); return e; },
    near(c, x, z) { return Math.hypot(c.x - x, c.z - z); },
    /** Walk towards (x, z) through the stick for up to n steps (stops when there). */
    walkTo(x, z, n = 90) {
      const P = game.player;
      for (let i = 0; i < n && Math.hypot(x - P.x, z - P.z) > 0.3; i++) {
        const { f, r } = game.camBasis(), dx = x - P.x, dz = z - P.z, l = Math.hypot(dx, dz);
        T.hold(1, [], { x: (dx * r.x + dz * r.z) / l, y: (dx * f.x + dz * f.z) / l });
      }
    },
    /** The toasts shown since the last call. */
    toasts() { const t = T.shown; T.shown = []; return t; },
    /** The rival's guards at an altar: they come, but strike no blow (the creatures deal with them). */
    calm() { for (const f of game.foes) if (f.minion) f.cool = 1e9; },
    finishDialog() { for (let i = 0; i < 6 && game.state === 'dialog'; i++) game.dialogNext?.(); },
  };
});
await page.evaluate(() => { localStorage.clear(); game.save = { ...game.save, god: 'hearth' }; game.begin(); });
await setup();

// ---------- summoning: prices, the cap ----------
const cost = await page.evaluate(async () => {
  const A = await import('/src/game/army.js');
  const out = { table: A.ARMY_COST, kinds: A.GOD_ARMY };
  T.fresh({ souls: 40 });
  const P = game.player;
  const c = game.summon('pup'); out.pup = { kind: c?.kind, souls: 40 - game.save.souls, mana: 100 - P.mana };
  P.mana = 100; const s0 = game.save.souls; game.summon('coal'); out.coal = { souls: s0 - game.save.souls, mana: 100 - P.mana };
  for (let i = 0; i < 8; i++) { P.mana = 100; game.summon('moth', true); }
  out.n = game.friends.length; out.cap = game.armyCap();
  const before = game.save.souls; P.mana = 100; T.toasts();
  out.seventh = game.summon('moth'); out.paidSeventh = before - game.save.souls; out.toast = T.toasts().join(' | ');
  // too few souls, too little magic: nothing is called and nothing is spent
  T.fresh({ souls: 1 }); out.poor = game.summon('pup'); out.poorSouls = game.save.souls;
  T.fresh({ souls: 9 }); P.mana = 10; out.tired = game.summon('pup'); out.tiredMana = P.mana; out.tiredSouls = game.save.souls;
  // the stats can lower the cap (levelling, later)
  T.fresh({ souls: 40 });
  const had = game.stats; game.stats = { ...(had || {}), armyCap: 3 };
  for (let i = 0; i < 5; i++) { P.mana = 100; game.summon('pup', true); }
  out.cap3 = game.friends.length; game.stats = had;
  out.called = game.save.called;
  return out;
});
check(JSON.stringify(cost.table) === JSON.stringify({ fighter: { souls: 2, mana: 20 }, ranged: { souls: 3, mana: 25 }, sturdy: { souls: 4, mana: 35 }, helper: { souls: 3, mana: 30 } }), `the prices are in one table: fighter 2 souls 20 magic, ranged 3/25, sturdy 4/35, helper 3/30`);
check(cost.kinds.hearth.length === 4 && cost.kinds.tide.length === 4, `each god calls four kinds (${cost.kinds.hearth.join(', ')}; ${cost.kinds.tide.join(', ')})`);
check(cost.pup.kind === 'pup' && cost.pup.souls === 2 && cost.pup.mana === 20 && cost.coal.souls === 4 && cost.coal.mana === 35, `a Cinderpup costs 2 souls and 20 magic, a Coalbear 4 and 35 (${JSON.stringify(cost.pup)} ${JSON.stringify(cost.coal)})`);
check(cost.n === 6 && cost.cap === 6 && cost.seventh === null && cost.paidSeventh === 0 && /6/.test(cost.toast || ''), `at most six creatures: the seventh is refused, nothing spent, and a toast says why ("${cost.toast}")`);
check(cost.poor === null && cost.poorSouls === 1 && cost.tired === null && cost.tiredMana === 10 && cost.tiredSouls === 9, 'too few souls or too little magic: nothing is called and nothing spent');
check(cost.cap3 === 3, `the stats' army cap is kept (a cap of 3: ${cost.cap3})`);

// ---------- with levelling and gear: Spirit leads more, the Banner Ring one more and tougher, the Soul Ring ----------
const lv = await page.evaluate(() => {
  const P = game.player, out = {};
  const lead = (spirit, rings = [null, null]) => {
    T.fresh({ souls: 60, spirit }); game.save.gear = [...new Set([...game.save.gear, 'banner', 'soul'])]; game.save.rings = rings; game.recomputeStats();
    for (let i = 0; i < 8; i++) { P.mana = 100; game.summon('pup', true); }
    return { n: game.friends.length, cap: game.armyCap(), hp: game.friends[0]?.max };
  };
  out.s1 = lead(1); out.s5 = lead(5); out.s10 = lead(10); out.banner = lead(1, ['banner', null]); out.banner10 = lead(10, ['banner', null]);
  // the Banner Ring put on later: whole and tougher at the next rest
  T.fresh({ souls: 20, spirit: 3 }); game.summon('pup', true); const c = game.friends[0], before = c.max;
  game.save.gear = [...new Set([...game.save.gear, 'banner'])]; game.equip(0, 'banner'); game.armyHome(); out.later = [before, c.max, c.hp];
  // the Soul Ring: a beaten foe's souls count half as much again when picked up (once); a creature's price comes back as it was
  T.fresh({ souls: 0 }); game.save.gear = [...new Set([...game.save.gear, 'soul'])]; game.save.rings = ['soul', null]; game.recomputeStats(); game.save.soulCarry = 0;
  const w = T.foe('warden', 0, -1.2); game.foeDown(w); out.dropped = game.souls.length; T.hold(40);
  out.ring = game.save.souls; out.carry = game.save.soulCarry; // 3 souls x 1.5
  T.fresh({ souls: 0 }); game.save.gear = [...new Set([...game.save.gear, 'soul'])]; game.save.rings = ['soul', null]; game.recomputeStats();
  P.mana = 100; game.save.souls = 4; const cr = game.summon('coal', true); game.save.souls = 0; game.creatureTo(cr, P.x + 0.5, P.z - 1); game.hurtFriend(cr, 999); T.hold(40);
  out.refund = game.save.souls; // 4, not 6
  return out;
});
check(lv.s1.n === 2 && lv.s5.n === 4 && lv.s10.n === 6, `Spirit leads more creatures (Spirit 1: ${lv.s1.n}, 5: ${lv.s5.n}, 10: ${lv.s10.n})`);
check(lv.banner.n === 3 && lv.banner.hp === 50 && lv.banner10.n === 6 && lv.s1.hp === 40, `the Banner Ring leads one more (never past six) and makes creatures tougher (a Cinderpup ${lv.s1.hp} → ${lv.banner.hp})`);
check(lv.later[0] === 40 && lv.later[1] === 50 && lv.later[2] === 50, `a creature called before the Banner Ring is put on is that tough after the next rest (${lv.later})`);
check(lv.dropped === 3 && lv.ring === 4 && lv.carry === 0.5 && lv.refund === 4, `the Soul Ring counts a foe's souls once, when picked up (3 on the ground, ${lv.ring} counted and a half kept); a fallen creature's price comes back as it was (${lv.refund})`);

// ---------- the summon button: a tap picks, holding calls (a channel), a hit breaks it ----------
const btn = await page.evaluate(() => {
  const P = game.player, out = {};
  T.fresh({ souls: 20 });
  out.kind0 = game.pickKind(); T.tap('summon'); out.kind1 = game.pickKind(); out.pick = game.save.pick;
  T.tap('summon'); T.tap('summon'); T.tap('summon'); out.wrapped = game.pickKind() === out.kind0;
  out.tapCalled = game.friends.length;
  // holding: the channel starts after a short hold; the wizard slows; the creature comes when it ends
  T.hold(12, ['summon']); out.channel = !!P.channel; out.paidYet = 20 - game.save.souls;
  T.hold(8, ['summon'], { x: 0, y: 1 }); out.slow = P.speed;
  T.hold(26, ['summon']); out.calledHold = game.friends.length; out.kind = game.friends[0]?.kind; out.paid = 20 - game.save.souls; out.channelAfter = !!P.channel;
  T.hold(3);
  // let go too soon: nothing
  T.fresh({ souls: 20 }); T.hold(20, ['summon']); T.hold(2); out.early = { n: game.friends.length, souls: game.save.souls, channel: !!P.channel };
  // a hit during the channel breaks it (nothing spent)
  T.fresh({ souls: 20 }); const b0 = game.armyStats.broken;
  T.hold(15, ['summon']); out.chBefore = !!P.channel;
  game.hurtPlayer(5, null, { unblockable: true }); out.chHit = !!P.channel;
  T.hold(30, ['summon']); out.hit = { n: game.friends.length, souls: game.save.souls, broken: game.armyStats.broken - b0 };
  T.hold(3);
  // a roll breaks it too
  T.fresh({ souls: 20 }); T.hold(15, ['summon']); T.hold(1, ['summon', 'dodge']); T.hold(2, ['summon']); out.rollCh = !!P.channel; T.hold(20); out.rollN = game.friends.length;
  return out;
});
check(btn.kind0 !== btn.kind1 && btn.pick === 1 && btn.wrapped && btn.tapCalled === 0, `a tap of the summon button picks the next kind (${btn.kind0} → ${btn.kind1}, round after four) and calls nothing`);
check(btn.channel && btn.paidYet === 0 && btn.slow < 3, `holding it starts a channel (nothing paid yet; the wizard slows to ${btn.slow?.toFixed(1)} m/s)`);
check(btn.calledHold === 1 && btn.kind === 'pup' && btn.paid === 2 && !btn.channelAfter, `held through the channel (0.3 s + 1 s), the creature comes and is paid for (${JSON.stringify({ n: btn.calledHold, kind: btn.kind, paid: btn.paid })})`);
check(btn.early.n === 0 && btn.early.souls === 20 && !btn.early.channel, 'let go before the channel ends: nothing comes, nothing spent');
check(btn.chBefore && !btn.chHit && btn.hit.n === 0 && btn.hit.souls === 20 && btn.hit.broken === 1, `a hit breaks the channel: nothing comes, nothing spent (${JSON.stringify(btn.hit)})`);
check(!btn.rollCh && btn.rollN === 0, 'a roll breaks it off too');

// ---------- the orders ----------
const ord = await page.evaluate(() => {
  const P = game.player, out = {};
  const army = () => { T.fresh({ souls: 40 }); for (const k of ['pup', 'coal', 'moth', 'pup']) { P.mana = 100; game.summon(k, true); } game.armyHome(); T.hold(20); };
  // follow: they keep up with the wizard and stay out of the way in front
  army(); T.tap('orderFollow'); out.followOrder = game.save.order;
  let inFront = 0;
  T.hold(90, [], { x: 0, y: 1 }, () => { for (const c of game.friends) { const dx = c.x - P.x, dz = c.z - P.z, ahead = dx * Math.sin(P.face) + dz * Math.cos(P.face), side = Math.abs(dx * Math.cos(P.face) - dz * Math.sin(P.face)); if (ahead > 0.3 && ahead < 2.5 && side < 0.8) inFront++; } });
  T.hold(45);
  out.follow = Math.max(...game.friends.map((c) => T.near(c, P.x, P.z))); out.inFront = inFront;
  // follow leaves a sleeping foe 12 m off be; attack goes for it
  army(); const e = T.foe('spit', 0, -12); e.state = 'idle'; e.cool = 1e9; const hp0 = e.hp;
  T.hold(60); out.followLeft = e.hp === hp0 && Math.max(...game.friends.map((c) => T.near(c, P.x, P.z))) < 5;
  let closest = 99; const ex = e.x, ez = e.z;
  T.tap('orderAttack'); out.attackOrder = game.save.order;
  let went = 0;
  T.hold(150, [], undefined, () => { went = Math.max(went, game.friends.filter((c) => !c.d.heal && T.near(c, ex, ez) < 9).length); });
  out.attack = { hurt: hp0 - (e.alive ? e.hp : 0), dead: !e.alive, went };
  // attack with nothing about: a toast says so, and they stay with you
  T.fresh(); game.summon('pup', true); T.toasts(); T.tap('orderAttack'); out.noFoe = T.toasts().join(' | ');
  // hold: they stay where you were, the wizard walks on
  army(); const hx = P.x, hz = P.z; T.tap('orderHold'); out.holdOrder = game.save.order;
  T.hold(90, [], { x: 0, y: 1 }); T.hold(30);
  out.hold = { far: Math.hypot(P.x - hx, P.z - hz), spot: Math.max(...game.friends.map((c) => T.near(c, hx, hz))) };
  // a foe that comes to the held spot is fought; one that stays 12 m off is not
  // fall back: a double press of follow (or a long one); close behind, no fighting
  army(); T.tap('orderFollow'); T.hold(5); T.tap('orderFollow'); out.backTwice = game.save.order;
  T.hold(20); T.tap('orderFollow'); T.hold(20); out.afterTwice = game.save.order;
  T.hold(22, ['orderFollow']); T.hold(1); out.backLong = game.save.order;
  const f2 = T.foe('moss', 3, -3); f2.state = 'chase'; f2.notice = 1; f2.cool = 1e9; const m0 = f2.hp;
  T.hold(60); out.back = { near: Math.max(...game.friends.map((c) => T.near(c, P.x, P.z))), hurt: m0 - f2.hp };
  T.tap('orderFollow'); T.hold(20); T.hold(60); out.backThenFollow = { order: game.save.order, hurt: m0 - (f2.alive ? f2.hp : 0) };
  out.orders = { ...game.armyStats.orders };
  return out;
});
check(ord.followOrder === 'follow' && ord.follow < 4.5 && ord.inFront < 20, `follow: they keep up (farthest ${ord.follow?.toFixed(1)} m) and keep out of the way ahead (${ord.inFront} creature-steps in front of 360)`);
check(ord.followLeft && ord.attackOrder === 'attack' && ord.attack.hurt > 0 && ord.attack.went >= 3, `attack: following leaves a sleeping foe 12 m off be; the attack order sends them at it (it lost ${ord.attack.hurt} health${ord.attack.dead ? ', beaten' : ''})`);
check(!!ord.noFoe, `attack with no foe about says so ("${ord.noFoe}")`);
check(ord.holdOrder === 'hold' && ord.hold.far > 8 && ord.hold.spot < 3, `hold: they stay where they were told (${ord.hold.spot.toFixed(1)} m from it, the wizard ${ord.hold.far.toFixed(1)} m away)`);
check(ord.backTwice === 'back' && ord.afterTwice === 'follow' && ord.backLong === 'back', 'fall back: a double press of follow, or a long press (a single press: follow again)');
check(ord.back.near < 3 && ord.back.hurt === 0 && ord.backThenFollow.order === 'follow' && ord.backThenFollow.hurt > 0, `falling back they keep close (${ord.back.near.toFixed(1)} m) and leave the foe be; on follow they fight it again`);

// ---------- souls on the ground ----------
const souls = await page.evaluate(() => {
  const P = game.player, out = {};
  T.fresh({ souls: 0 });
  const e = T.foe('spit', 0, -5); game.foeDown(e); const w = T.foe('warden', 4, -5); game.foeDown(w);
  out.dropped = game.souls.length; out.counted = game.save.souls;
  T.hold(30); out.ground = game.souls.filter((s) => s.state === 'ground').length;
  for (const q of [...game.souls]) if (q.state === 'ground') T.walkTo(q.x, q.z);
  T.hold(30);
  out.walked = game.save.souls;
  // a creature on follow fetches souls near it (the wizard stands still)
  T.fresh({ souls: 10 }); game.summon('pup', true); game.armyHome(); T.hold(10);
  const f0 = game.armyStats.fetched, s0 = game.save.souls;
  game.releaseSoul(P.x + 4.5, P.z, 3); T.hold(150); // (within the 8 m a creature looks for souls)
  out.fetched = game.armyStats.fetched - f0; out.fetchedSouls = game.save.souls - s0; out.left = game.souls.length;
  // a creature that falls leaves its souls
  T.fresh({ souls: 10 }); const c = game.summon('coal', true); const fl0 = game.armyStats.fallen, before = game.save.souls;
  game.hurtFriend(c, 999); out.fall = { n: game.friends.length, souls: game.souls.length, fell: game.armyStats.fallen - fl0, counted: game.save.souls - before };
  // the souls on the ground are saved
  game.store(); out.saved = JSON.parse(localStorage.getItem(Object.keys(localStorage).find((k) => /soulspire\.v1$/.test(k)))).loose.length;
  return out;
});
check(souls.dropped === 5 && souls.counted === 0 && souls.ground === 5, `beaten foes leave their souls on the ground, not yet counted (a Thornbulb 2, a Stonewarden 3: ${souls.dropped})`);
check(souls.walked === 5, `walking over them picks them up (${souls.walked})`);
check(souls.fetched === 3 && souls.fetchedSouls === 3 && souls.left === 0, `a creature that follows fetches souls near it (${JSON.stringify(souls)})`);
check(souls.fall.n === 0 && souls.fall.souls === 4 && souls.fall.fell === 1 && souls.fall.counted === 0, `a fallen Coalbear leaves its 4 souls on the ground (${JSON.stringify(souls.fall)})`);
check(souls.saved === 4, 'souls on the ground are saved');

// ---------- the wells ----------
const wells = await page.evaluate(async () => {
  const L = await import('/src/game/layout.js'), S = await import('/src/game/sacrifice.js');
  const P = game.player, out = { start: { ...game.save.wells } };
  const hub = L.WELLS.find((w) => w.id === 'hub-well');
  // standing in it: the prompt, and the ritual (kneeling); the foes about notice, and two Mosslings stir
  game.resetVale();
  T.fresh({ at: { x: hub.x, z: hub.z + 1 } });
  out.prompt = game.nearUse()?.label;
  T.tap('use'); out.ritual = P.ritual?.kind; out.kneel = P.model.kneel; out.stirred = game.foes.filter((f) => f.minion && f.alive).length;
  for (const f of game.foes) { f.cool = 1e9; f.alive = false; game.scene.remove(f.obj); } game.foes = [];
  T.hold(30); out.k1 = +game.ritualK().toFixed(2);
  // a hit: it stops and loses a little
  game.hurtPlayer(5, null, { unblockable: true }); out.hitStops = !P.ritual; out.kept = +(game.ritualProg['well:hub-well'] || 0).toFixed(2);
  // moving off: it stops and starts again from nothing
  T.hold(10); T.tap('use'); T.hold(15); T.hold(5, [], { x: 1, y: 0 }); out.movedStops = !P.ritual; out.movedProg = game.ritualProg['well:hub-well'] || 0;
  // a raised guard only pauses it
  T.hold(20); P.x = hub.x; P.z = hub.z + 1; T.tap('use'); T.hold(15); const g0 = game.ritualK(); T.hold(20, ['block']); out.blockPause = !!P.ritual && Math.abs(game.ritualK() - g0) < 0.02;
  // magic back before and after
  P.mana = 0; T.hold(60); out.mana0 = +P.mana.toFixed(2);
  T.hold(120); out.claimed = game.save.wells['hub-well']; out.held = game.wellsHeld();
  out.beam = game.world.wells.find((w) => w.id === 'hub-well').beam.visible;
  P.mana = 0; T.hold(60); out.mana1 = +P.mana.toFixed(2);
  out.regen = [game.manaRegen(1.2), (() => { const had = game.stats; game.stats = { ...(had || {}), manaRegenMul: 2 }; const v = game.manaRegen(1.2); game.stats = had; return v; })()];
  out.noPrompt = !game.nearSite();
  // a rival's well: guarded; taken from them
  const q = L.WELLS.find((w) => w.id === 'ruins-well-quarry');
  game.resetVale();
  out.guards = game.foes.filter((f) => f.guard === 'ruins-well-quarry').map((f) => f.kind);
  const guardSpots = game.foes.filter((f) => f.guard).map((f) => [f.x, f.z]);
  T.fresh({ at: { x: q.x, z: q.z + 1 } });
  out.takePrompt = game.nearUse()?.label;
  T.tap('use'); T.hold(Math.ceil(S.WELL.ritual * 30) + 5);
  out.taken = game.save.wells['ruins-well-quarry']; out.held2 = game.wellsHeld();
  out.guardSpots = guardSpots;
  out.WELL = S.WELL;
  return out;
});
check(wells.start['ruins-well-quarry'] === 'morrow' && wells.start['library-well-script'] === 'quill' && !wells.start['hub-well'], `some wells start held by a rival (${JSON.stringify(wells.start)})`);
check(!!wells.prompt && wells.ritual === 'well' && wells.kneel && wells.stirred === 2, `at a well: a prompt ("${wells.prompt}"), the ritual (kneeling), and two Mosslings stir`);
check(wells.hitStops && wells.k1 > 0.25 && wells.kept < 0.01, `a hit stops the ritual and costs it 1.5 s (${wells.k1} of it done, ${wells.kept} s kept)`);
check(wells.movedStops && wells.movedProg === 0, 'moving off stops it, and it starts again from nothing');
check(wells.blockPause, 'a raised guard only pauses it');
check(wells.claimed === 'me' && wells.held === 1 && wells.beam && wells.noPrompt, 'held still long enough (3.5 s), the well is yours: it glows in your colour');
check(wells.mana1 > wells.mana0 + 1.3 && Math.abs(wells.regen[0] - 2.0) < 1e-6 && Math.abs(wells.regen[1] - 4.0) < 1e-6, `a held well gives magic back faster (2 s: ${wells.mana0} → ${wells.mana1}; 1.2 + 0.8 a well, times the stats' refill: ${wells.regen.join(', ')})`);
check(wells.guards.length === 2 && wells.takePrompt && wells.taken === 'me' && wells.held2 === 2, `Morrow's well has two guards (${wells.guards.join(', ')}) and can be taken ("${wells.takePrompt}")`);
await page.evaluate(() => game.store());

// the guards stand on walkable ground, and the wells and altars can be walked to from the hub
const reach = await page.evaluate(async () => {
  const L = await import('/src/game/layout.js'), F = await import('/tests/flood.js');
  // (with the ways the rivals open open: the ruins' north gate, the library's)
  const W = game.world;
  W.setNorthGate(true, true); W.setGate(false); W.setFogWall(false); W.setReadGate(false); W.setReadWall(false);
  for (const sc of L.SHORTCUTS) W.setShortcut(sc.id, true, true);
  const m = F.walkMask(game.world, null, 0.3), f = F.flood(m, 6, 44);
  const at = (x, z) => { let best = Infinity; for (let a = 0; a < 12; a++) for (const r of [1.2, 2, 3]) best = Math.min(best, f.at(x + Math.sin(a) * r, z + Math.cos(a) * r, 1)); return best; };
  const out = {};
  for (const w of L.WELLS) out[w.id] = at(w.x, w.z);
  for (const a of L.ALTARS) out[a.id] = at(a.x, a.z);
  for (const e of game.foes.filter((q) => q.guard)) out['guard ' + e.guard + ' ' + e.kind] = at(e.x, e.z);
  return out;
});
const far = Object.entries(reach).filter(([, v]) => !Number.isFinite(v));
check(far.length === 0, `every well, altar and well guard can be walked to from the hub (${far.map(([k]) => k).join(', ') || Object.keys(reach).length + ' places'})`);

// ---------- Tansy (the third rival): her duel takes your creatures in, her amber slows them, her well ----------
const tansy = await page.evaluate(async () => {
  const L = await import('/src/game/layout.js'), S = await import('/src/game/sacrifice.js');
  const P = game.player, T3 = game.third, A = L.SUMMIT, out = {};
  game.resetVale(); T.fresh({ souls: 40, at: { x: A.gate.x - 4, z: A.gate.z } });
  for (const k of ['pup', 'coal', 'moth']) { P.mana = 100; game.summon(k, true); } game.armyHome(); T.hold(5);
  const base = T3.baseMax ?? T3.max;
  P.x = A.x - (A.r - 5); P.z = A.z; T.hold(2);
  out.state = T3.state; out.max = T3.max; out.base = base;
  out.inside = game.friends.filter((c) => Math.hypot(c.x - A.x, c.z - A.z) < A.r).length;
  out.helpers = game.foes.filter((f) => f.alive && f.minion).length;
  T.finishDialog(); out.duel = T3.state;
  for (const f of game.foes) { f.alive = false; game.scene.remove(f.obj); } game.foes = [];
  // a creature falling back to you: how far it gets in a second, out of the amber and in it
  game.order('back');
  const run = (amber) => {
    game.clearAmber(); T3.state = 'duel';
    const c = game.friends[0]; game.creatureTo(c, P.x, P.z + 7);
    const x0 = c.x, z0 = c.z;
    if (amber) { game.amberPool(c.x, c.z, 6, 99); T.hold(40, [], undefined, () => { T3.cool = 1e9; T3.t = 1e9; c.x = x0; c.z = z0; c.t3x = undefined; }); } // (the pool spreads first)
    T.hold(20, [], undefined, () => { T3.cool = 1e9; T3.t = 1e9; T3.x = A.x + 6; T3.z = A.z + 6; });
    return +Math.hypot(c.x - x0, c.z - z0).toFixed(2);
  };
  out.clear = run(false); out.amber = run(true);
  game.clearAmber();
  // her well on the terraces: held by her, with a guard; it can be taken
  game.resetVale();
  out.fallsOwner = game.save.wells['terraces-well-falls'];
  out.fallsGuard = game.foes.filter((f) => f.guard === 'terraces-well-falls').map((f) => f.kind);
  const w = L.WELLS.find((q) => q.id === 'terraces-well-falls');
  T.fresh({ at: { x: w.x, z: w.z + 1 } }); P.inv = 1e9;
  T.tap('use'); T.hold(Math.ceil(S.WELL.ritual * 30) + 5);
  out.fallsTaken = game.save.wells['terraces-well-falls'];
  game.resetVale();
  return out;
});
check(tansy.state === 'intro' && tansy.max === Math.round(tansy.base * 1.3) && tansy.inside === 3 && tansy.helpers === 2 && tansy.duel === 'duel', `Tansy's duel takes your creatures in through her fog wall, and with three of them she has 30% more health (${tansy.base} → ${tansy.max}) and two helpers`);
check(tansy.amber > 0 && tansy.amber < tansy.clear * 0.65, `her amber slows your creatures too (a second: ${tansy.clear} m clear, ${tansy.amber} m in amber)`);
check(tansy.fallsOwner === 'third' && tansy.fallsGuard.length === 1 && tansy.fallsTaken === 'me', `her well on the terraces is hers at first, with a guard (${tansy.fallsGuard}), and can be taken`);

// ---------- the altars' guards and their calls ----------
const guards = await page.evaluate(async () => {
  const L = await import('/src/game/layout.js'), F = await import('/src/game/foes.js'), T0 = await import('/src/game/terrain.js'), P = game.player, out = { far: [], rooted: 0 }, was = JSON.stringify(game.save.altars || {});
  for (const a of L.ALTARS) for (const w of [0, 1]) {
    const n = game.foes.length; game.altarWave(a.rival, w);
    for (const f of game.foes.splice(n)) {
      const D = F.FOE[f.kind], d = Math.hypot(f.x - a.x, f.z - a.z); game.scene.remove(f.obj);
      if (D.speed) continue;
      out.rooted++; const max = Math.max(...Object.values(D.moves).map((m) => m.max || 0));
      if (d + 2 > max || T0.outside(f.x, f.z) > -0.3) out.far.push(`${a.rival} ${f.kind} ${d.toFixed(0)} m (shoots ${max})`);
    }
  }
  // the last creature at the altar falls: getting up to call another keeps the ritual's progress; walking off does not
  const a = L.ALTARS[0]; game.save.altars ||= {}; game.save.altars[a.rival] = 'yielded';
  T.fresh({ souls: 20, at: { x: a.x - 1.5, z: a.z } }); game.summon('pup', true); game.armyHome(); P.inv = 1e9; T.hold(5); T.tap('use'); T.hold(60, [], undefined, T.calm);
  const key = `altar:${a.id}`, k0 = game.ritualProg[key]; for (const c of game.friends) game.scene.remove(c.obj); game.friends = []; T.hold(5, [], undefined, T.calm);
  out.stood = +(game.ritualProg[key] - k0).toFixed(2); T.hold(3, ['summon']); out.up = !P.ritual; out.kept = game.ritualProg[key] >= k0 && k0 > 1;
  T.hold(60, ['summon'], undefined, T.calm); out.army = game.friends.length;
  T.hold(5); T.tap('use'); T.hold(4, [], { x: 1, y: 0 }); out.lost = game.ritualProg[key] === 0;
  for (const f of game.foes) if (f.minion) { f.alive = false; game.scene.remove(f.obj); } P.mana = 100; game.save.souls = 20; if (!game.friends.length) game.summon('pup', true); P.x = a.x - 1.5; P.z = a.z; game.armyHome(); T.hold(5); T.tap('use'); T.hold(20, [], undefined, T.calm); out.once = !!P.ritual && !game.foes.some((f) => f.alive && f.minion);
  game.stopRitual('moved'); game.save.altars = JSON.parse(was); T.fresh(); game.foes = game.foes.filter((f) => !f.minion || (game.scene.remove(f.obj), false)); return out;
});
check(guards.rooted >= 2 && guards.far.length === 0, `an altar's guards that cannot walk come up within reach of you (${guards.far.join(', ') || guards.rooted + ' of them'})`);
check(guards.stood === 0 && guards.up && guards.kept && guards.army === 1 && guards.lost && guards.once, `getting up to call a new creature when the last one fell keeps the ritual's progress; walking off loses it, but a wave that came does not come again (${JSON.stringify(guards)})`);

// ---------- the altars ----------
const altar = await page.evaluate(async () => {
  const L = await import('/src/game/layout.js'), S = await import('/src/game/sacrifice.js');
  const P = game.player, out = {};
  game.resetVale();
  // Morrow yields through the fight code (the duel's end): to the altar
  T.fresh({ souls: 20 });
  game.boss.state = 'duel'; game.bossYields(); T.finishDialog(); out.yieldState = game.state; game.resume();
  out.morrow = game.save.altars.morrow; const a = L.ALTARS.find((q) => q.rival === 'morrow');
  out.atAltar = Math.hypot(game.boss.x - a.x, game.boss.z - a.z) < 4 && game.boss.model.kneel;
  // no creature near: the altar asks for one
  T.fresh({ souls: 20, at: { x: a.x - 1.5, z: a.z } });
  out.noCreature = !game.nearSite(); out.hint = game.siteHint();
  game.summon('pup', true); game.summon('coal', true); game.armyHome(); T.hold(5);
  out.prompt = game.nearSite()?.label;
  P.inv = 1e9; // (the guards' blows: the ritual's own rule is checked below)
  T.tap('use'); out.ritual = P.ritual?.kind;
  out.wave1 = game.foes.filter((f) => f.alive && f.minion).length;
  T.calm(); T.hold(150, [], undefined, T.calm); out.wave2 = game.foes.filter((f) => f.minion).length;
  // a hit costs the ritual a little: test it by hand
  P.inv = 0; const k0 = game.ritualProg['altar:morrow-altar']; game.hurtPlayer(3, null, { unblockable: true }); out.hitLoses = +(k0 - game.ritualProg['altar:morrow-altar']).toFixed(2); out.hitStops = !P.ritual;
  P.inv = 1e9; P.hp = 100; T.hold(25, [], undefined, T.calm); T.tap('use'); out.again = !!P.ritual;
  const n0 = game.friends.length, s0 = game.souls.length;
  for (let i = 0; i < 400 && game.save.altars.morrow !== 'banished'; i++) T.hold(1, [], undefined, T.calm);
  out.alive = game.foes.filter((f) => f.alive && f.minion).length;
  out.done = { altar: game.save.altars.morrow, seal: game.save.seals.morrow, army: n0 - game.friends.length, souls: game.souls.length - s0, hidden: !game.boss.obj.visible, state: game.boss.state, given: game.armyStats.given, minions: game.foes.filter((f) => f.alive && f.minion).length };
  // Quill too, through her own fight code
  T.fresh({ souls: 20 });
  game.quill.state = 'duel'; game.quillYields(); T.finishDialog(); game.resume();
  const qa = L.ALTARS.find((q) => q.rival === 'quill');
  T.fresh({ souls: 20, at: { x: qa.x, z: qa.z + 1.5 } }); game.summon('moth', true); game.armyHome(); T.hold(5);
  P.inv = 1e9; T.tap('use'); for (let i = 0; i < 400 && game.save.altars.quill !== 'banished'; i++) T.hold(1, [], undefined, T.calm);
  out.quill = { altar: game.save.altars.quill, seal: game.save.seals.quill, state: game.quill.state };
  out.sealsOpen = game.sealsOpen(); out.spireShut = !game.spireOpen();
  out.doorHint = game.placeHint?.() ?? null;
  return out;
});
check(altar.morrow === 'yielded' && altar.atAltar, 'Morrow yields (the fight code) and waits at the altar, kneeling');
check(altar.noCreature && !!altar.hint && !!altar.prompt && altar.ritual === 'altar', `without a creature near the altar asks for one ("${altar.hint}"); with one, the ritual starts ("${altar.prompt}")`);
check(altar.wave1 >= 2 && altar.wave2 > altar.wave1, `the rival's guards come in two waves (${altar.wave1}, then ${altar.wave2} in all)`);
check(altar.hitStops && altar.hitLoses > 1.4 && altar.hitLoses < 1.6, `a hit stops the altar's ritual and costs it 1.5 s (${altar.hitLoses})`);
check(altar.done.altar === 'banished' && altar.done.seal && altar.done.army === 1 && altar.done.souls === 0 && altar.done.given >= 1 && altar.done.hidden && altar.done.minions === 0, `after 8 s: a creature is given up (no souls left), Morrow banished, a seal broken, the guards gone (${JSON.stringify(altar.done)})`);
check(altar.quill.altar === 'banished' && altar.quill.seal && altar.quill.state === 'banished' && altar.sealsOpen === 2 && altar.spireShut, `Quill the same (two seals of three: the spire stays shut)`);

// ---------- the third seal: the spire opens, and the door leads in (the climb and the ending: tests/spire.mjs) ----------
const end = await page.evaluate(async () => {
  const L = await import('/src/game/layout.js'), S = await import('/src/game/sacrifice.js');
  const P = game.player, out = {};
  game.rivalYielded('third'); out.third = game.save.altars.third;
  const ta = L.ALTARS.find((q) => q.rival === 'third');
  T.fresh({ souls: 20, at: { x: ta.x, z: ta.z + 1.5 } }); game.summon('pup', true); game.armyHome(); T.hold(5);
  P.inv = 1e9; T.tap('use'); for (let i = 0; i < 400 && game.save.altars.third !== 'banished'; i++) T.hold(1, [], undefined, T.calm);
  out.done = game.save.altars.third; out.open = game.spireOpen(); out.seals = game.sealsOpen();
  T.hold(200); out.leaves = game.world.spireLeaves?.map((l) => +l.rotation.y.toFixed(2));
  // at the door: in
  T.fresh({ souls: 20, at: { x: L.SPIRE.door.x, z: L.SPIRE.door.z + 1.6 } }); P.face = Math.PI;
  out.prompt = game.nearUse()?.label;
  T.tap('use'); out.pass = game.state; for (let i = 0; i < 60 && game.state === 'pass'; i++) T.hold(1);
  out.state = game.state; out.at = [game.player.x, game.player.z, game.player.y]; out.floor = game.world.towerFloor?.id; out.ended = game.save.ended;
  // and out again by the same door
  game.summon('pup', true); game.armyHome();
  P.x = 700; P.z = 11.5; T.hold(1); for (let i = 0; i < 60 && game.state === 'pass'; i++) T.hold(1);
  out.back = [game.state, P.x, P.z]; out.floor2 = game.world.towerFloor?.id || null; out.friends = game.friends.length;
  return out;
});
check(end.third === 'yielded' && end.done === 'banished' && end.seals === 3 && end.open, `the third rival's hook (rivalYielded('third')) and altar work; all three seals: the spire opens`);
check(end.leaves && end.leaves.every((r) => Math.abs(r) > 1), `the spire's door swings open (${end.leaves})`);
check(!!end.prompt && end.pass === 'pass' && end.state === 'play' && end.floor === 'moss' && end.at[0] > 600 && !end.ended, `in at the door ("${end.prompt}"): you stand in the lowest hall of the tower (${end.at.map((v) => v.toFixed(1))}), and nothing has ended yet`);
check(end.back[0] === 'play' && Math.hypot(end.back[1], end.back[2]) < 40 && !end.floor2 && end.friends === 1, `and out by the same door: in the vale before the spire, the creature with you (${end.back})`);

// ---------- save and load: the army, its order, the wells, the altars, the seals, the souls on the ground ----------
const saved = await page.evaluate(() => {
  T.fresh({ souls: 20 });
  for (const k of ['pup', 'coal', 'moth']) { game.player.mana = 100; game.summon(k, true); }
  game.save.pick = 2; T.tap('orderHold'); T.tap('orderFollow'); T.hold(20); T.hold(22, ['orderFollow']);
  game.releaseSoul(game.player.x + 8, game.player.z, 2);
  game.store();
  return { army: [...game.save.army], order: game.save.order, wells: { ...game.save.wells }, altars: { ...game.save.altars }, seals: { ...game.save.seals }, loose: game.save.loose.length };
});
await page.reload();
await page.waitForFunction(() => !!window.game, null, { timeout: 30000 });
await page.waitForTimeout(800);
await page.waitForFunction(() => !!window.game, null, { timeout: 30000 });
await setup();
const loaded = await page.evaluate(() => {
  game.begin();
  return { army: game.friends.map((c) => c.kind), order: game.save.order, pick: game.save.pick, wells: { ...game.save.wells }, held: game.wellsHeld(), altars: { ...game.save.altars }, seals: { ...game.save.seals }, loose: game.souls.length, open: game.spireOpen(), boss: game.boss.state, quill: game.quill.state, beam: game.world.wells.find((w) => w.id === 'hub-well').beam?.visible };
});
check(JSON.stringify(loaded.army) === JSON.stringify(saved.army) && loaded.army.length === 3 && loaded.order === 'back' && loaded.pick === 2, `the army comes back after loading (${loaded.army.join(', ')}; order ${loaded.order})`);
check(JSON.stringify(loaded.wells) === JSON.stringify(saved.wells) && loaded.held === Object.values(saved.wells).filter((o) => o === 'me').length && loaded.held >= 2 && loaded.beam, `the wells come back (${loaded.held} held, glowing)`);
check(JSON.stringify(loaded.altars) === JSON.stringify(saved.altars) && JSON.stringify(loaded.seals) === JSON.stringify(saved.seals) && loaded.open && loaded.boss === 'banished' && loaded.quill === 'banished', 'the altars, the seals and the open spire come back (the rivals stay banished)');
check(loaded.loose === saved.loose && loaded.loose >= 2, `the souls on the ground come back (${loaded.loose})`);

// an old save (before the army): it loads, with the new things at their defaults (a beaten rival waits at the altar)
const old = await page.evaluate(() => {
  const key = Object.keys(localStorage).find((k) => /soulspire\.v1$/.test(k));
  localStorage.setItem(key, JSON.stringify({ god: 'tide', souls: 5, lit: { landing: true }, respawn: 'landing', beaten: true, faded: 1, collected: 9, tips: {}, pile: null, gentle: false, quill: false, open: {}, flasks: 3 }));
  game.save = game.load(); game.begin();
  return { army: game.save.army, order: game.save.order, wells: game.save.wells, altars: game.save.altars, seals: game.save.seals, loose: game.save.loose, n: game.friends.length, boss: game.boss.state, ended: game.save.ended, souls: game.save.souls };
});
check(Array.isArray(old.army) && old.army.length === 0 && old.order === 'follow' && old.wells['ruins-well-quarry'] === 'morrow' && Object.keys(old.seals).length === 0 && Array.isArray(old.loose) && old.n === 0 && !old.ended && old.souls === 5, 'an old save loads, with no army, the wells as they start and no seals');
check(old.altars.morrow === 'yielded' && old.boss === 'yielded', 'in an old save where Morrow was beaten, Morrow waits at the altar');

// ---------- Gentle: the rules stay, softer ----------
const gentle = await page.evaluate(async () => {
  const L = await import('/src/game/layout.js');
  localStorage.clear(); game.save = { ...game.load(), god: 'hearth' }; game.begin(); game.setGentle(true);
  const P = game.player, out = {};
  const hub = L.WELLS.find((w) => w.id === 'hub-well');
  game.resetVale(); T.fresh({ at: { x: hub.x, z: hub.z + 1 } });
  T.tap('use'); out.stirred = game.foes.filter((f) => f.minion && f.alive).length;
  for (const f of game.foes) { f.alive = false; game.scene.remove(f.obj); } game.foes = [];
  T.hold(45); const k = game.ritualProg['well:hub-well']; game.hurtPlayer(5, null, { unblockable: true }); out.lose = +(k - game.ritualProg['well:hub-well']).toFixed(2);
  T.fresh({ souls: 10 }); const c = game.summon('pup', true); const h = c.hp; game.hurtFriend(c, 10); out.creatureHurt = h - c.hp;
  game.setGentle(false);
  return out;
});
check(gentle.stirred === 1 && gentle.lose === 0.5 && gentle.creatureHurt === 6, `Gentle: one Mossling stirs at a well, a hit costs a ritual 0.5 s, creatures take less (${JSON.stringify(gentle)})`);

check(page.errors.length === 0, 'no console errors' + (page.errors.length ? ': ' + page.errors.join(' | ') : ''));
await close(page);
done();
