// Combat rules (phase 1a): stamina costs and the guard break, the light chain and the heavy blow (charged, and on a
// shield), the input buffer and the late roll cancel, block and parry (the window) and the riposte, the backstab and
// awareness, poise and stagger (foes and rivals), flinch and knockdown, lock-on and switching, magic (what refills it,
// and an interrupted cast), the foes' tells (gold for parryable, red for not), at most two attackers, and the leash.
// Needs the dev server: npx vite --port 5174 --strictPort
import { open, close, check, done } from './helper.mjs';

const page = await open();
await page.evaluate(() => {
  localStorage.clear();
  game.save = { ...game.save, god: 'hearth' };
  game.begin();
  // a bare field: no foes but the ones a test sets up, the wizard on open ground in the hub (east of the spire's crag,
  // flat and clear for 9 m to each side, 17 m ahead and 27 m behind)
  const I = game.input;
  window.T = {
    B: { x: 28, z: 2 },
    fresh(kinds = []) {
      for (const f of game.foes) { f.alive = false; game.scene.remove(f.obj); }
      game.foes = []; game.hitStop = 0; game.shake = 0; game.tips = [];
      for (const k of Object.keys(game.save.tips)) delete game.save.tips[k];
      const P = game.player;
      Object.assign(P, { x: T.B.x, z: T.B.z, face: Math.PI, hp: 100, stam: 100, stamWait: 0, mana: 100, atk: null, buf: null, cast: null, roll: 0, stun: 0, down: 0, getUp: 0, inv: 0, block: false, parryT: 0, parryCd: 0, drink: 0, lock: null, chainT: 0, afterRoll: 0, afterSprint: 0, rest: null });
      game.camYaw = 0; // the camera looks along -z (where the wizard faces)
      I.fake = { held: new Set(), move: { x: 0, y: 0 } };
      return kinds.map(([kind, dx, dz, extra]) => { const e = game.makeFoe(kind, P.x + dx, P.z + dz, extra || {}); game.foes.push(e); return e; });
    },
    /** Hold these buttons (and move) for n steps of 1/30 s. */
    hold(n, held = [], move = { x: 0, y: 0 }, each = null) {
      for (let i = 0; i < n; i++) { I.fake.held = new Set(held); I.fake.move = move; game.hitStop = 0; game.step(1 / 30); each?.(i); }
      I.fake.held = new Set();
    },
    /** One press: down for a step, then up. */
    tap(b) { T.hold(1, [b]); T.hold(1); },
    passive(e) { e.cool = 1e9; e.state = 'chase'; e.notice = 1; return e; },
  };
});

// ---------- stamina ----------
const stam = await page.evaluate(() => {
  const P = game.player, out = {};
  T.fresh(); T.tap('light'); out.light = 100 - P.stam;
  T.hold(40); T.fresh(); T.tap('heavy'); out.heavy = 100 - P.stam;
  T.hold(50); T.fresh(); T.tap('dodge'); out.roll = 100 - P.stam; out.rolled = P.roll > 0;
  T.hold(30); T.fresh(); T.hold(30, ['dodge'], { x: 0, y: 1 }); out.sprint = +(100 - P.stam).toFixed(1); out.sprinting = P.sprint; out.fast = P.speed > 7.5;
  T.hold(2);
  // it comes back after a short pause, slower with the guard up
  T.fresh(); P.stam = 40; P.stamWait = 0; T.hold(15); out.regen = +((P.stam - 40) / 0.5).toFixed(1);
  T.fresh(); T.hold(2, ['block']); P.stam = 40; P.stamWait = 0; T.hold(15, ['block']); out.regenBlock = +((P.stam - 40) / 0.5).toFixed(1);
  // none left: no blow, no roll
  T.fresh(); P.stam = 0; P.stamWait = 5; T.tap('light'); out.lightAt0 = !!P.atk; T.tap('dodge'); out.rollAt0 = P.roll > 0;
  return out;
});
check(stam.light === 14 && stam.heavy === 26 && stam.roll === 22, `stamina: a light blow costs 14, a heavy 26, a roll 22 (${JSON.stringify(stam)})`);
check(stam.sprinting && stam.fast && stam.sprint > 10 && stam.sprint < 14, 'holding the roll button while moving sprints (faster), and that drains stamina (17 a second)');
check(stam.regen > 40 && stam.regen <= 46.5 && stam.regenBlock > 10 && stam.regenBlock <= 14.5, 'stamina comes back at 46 a second, 14 with the guard up');
check(!stam.lightAt0 && !stam.rollAt0, 'with no stamina left, no blow and no roll');

// ---------- the light chain, the buffer, the heavy blow ----------
const chain = await page.evaluate(() => {
  const P = game.player, out = { ids: [] };
  // a sturdy dummy: a Mossling facing the wizard, held in a long wind-up (it never strikes, flinches or staggers)
  const [e] = T.fresh([['moss', 0, -1.9, { face: 0 }]]);
  T.passive(e); e.def = { ...e.def, poise: 9999 }; e.hp = e.max = 500; e.poise = 9999;
  e.state = 'wind'; e.mv = e.def.moves.slam; e.windBase = e.wind = e.t = 99; e.aimAt = { who: P };
  const hp0 = e.hp;
  // press light during each blow: the press waits and the next one follows on its own
  let last = null;
  T.tap('light');
  for (let i = 0; i < 60; i++) { if (P.atk && P.atk.id !== last) { last = P.atk.id; out.ids.push(last); } T.hold(1, i % 8 === 3 && out.ids.length < 3 ? ['light'] : []); e.t = 99; }
  out.dmg = hp0 - e.hp;
  return out;
});
check(chain.ids.join() === 'l1,l2,l3', `light blows chain: three, the last a sweep (${chain.ids.join()})`);
check(chain.dmg === 36, `the chain lands 10 + 11 + 15 (${chain.dmg})`);

const heavy = await page.evaluate(() => {
  const P = game.player, out = {};
  // (each Mossling faces the wizard: one turned away would be open to a backstab instead)
  const setup = () => { const [e] = T.fresh([['moss', 0, -1.7, { face: 0 }]]); T.passive(e); e.hp = e.max = 500; e.poise = 999; e.face = 0; e.state = 'wind'; e.mv = e.def.moves.slam; e.windBase = e.wind = e.t = 99; e.aimAt = { who: P }; return e; };
  let e = setup(); T.tap('heavy'); T.hold(30, [], undefined, () => { e.t = 99; }); out.tap = 500 - e.hp;
  e = setup(); T.hold(36, ['heavy'], undefined, () => { e.t = 99; }); T.hold(30, [], undefined, () => { e.t = 99; }); out.charged = 500 - e.hp;
  // poise: a heavy blow staggers a Mossling at once; a light one does not
  [e] = T.fresh([['moss', 0, -1.7, { face: 0 }]]); T.passive(e); e.hp = 500; T.tap('heavy'); T.hold(20); out.heavyStagger = e.state === 'stagger' && e.ripost > 0;
  [e] = T.fresh([['moss', 0, -1.7, { face: 0 }]]); T.passive(e); e.hp = 500; T.tap('light'); T.hold(9); out.lightState = e.state; out.poiseLeft = Math.round(e.poise);
  // the Stonewarden's shield: a light blow from the front bounces off (and staggers you a moment); a heavy one knocks it aside
  [e] = T.fresh([['warden', 0, -2.0, { face: 0 }]]); T.passive(e); e.face = 0; // (facing the wizard: +z)
  T.tap('light'); T.hold(12, [], undefined, () => { e.face = 0; e.cool = 99; }); out.bounce = e.hp === e.max && P.stun > 0;
  T.hold(20); T.tap('heavy'); T.hold(25, [], undefined, () => { e.face = 0; e.cool = 99; }); out.broke = e.guardOff > 0 && e.hp < e.max;
  return out;
});
check(heavy.tap === 22 && heavy.charged === 34, `the heavy blow hits 22, held to charge 34 (${JSON.stringify(heavy)})`);
check(heavy.heavyStagger && heavy.lightState === 'flinch' && heavy.poiseLeft === 14, 'a heavy blow breaks a Mossling\'s poise (stagger, riposte open); a light one makes it flinch (poise 26 - 12)');
check(heavy.bounce && heavy.broke, 'light blows bounce off the Stonewarden\'s shield; a heavy blow knocks the shield aside');

// ---------- the roll cancels only the late recovery; the buffered roll ----------
const cancel = await page.evaluate(() => {
  const P = game.player, out = {};
  T.fresh(); T.tap('light'); // l1: wind 0.2, act 0.12, rec 0.4 -> a roll can cut in 0.2 + 0.12 + 0.4 x 0.5 = 0.52 s in
  while (P.atk.t < 0.3) T.hold(1);
  T.tap('dodge'); // pressed at the start of the recovery: it waits
  let last = 0;
  for (let i = 0; i < 30 && !(P.roll > 0); i++) { last = P.atk?.t ?? last; T.hold(1); }
  out.rollAt = +last.toFixed(2); out.rolled = P.roll > 0;
  // a light blow pressed in the middle of a blow comes right after it (the buffer), from 20% into the recovery
  T.fresh(); T.tap('light'); while (P.atk.t < 0.25) T.hold(1);
  T.tap('light'); let prev = 0; for (let i = 0; i < 30 && P.atk?.id === 'l1'; i++) { prev = P.atk.t; T.hold(1); }
  out.chainAt = +prev.toFixed(2); out.next = P.atk?.id;
  return out;
});
check(cancel.rolled && cancel.rollAt >= 0.5 && cancel.rollAt <= 0.56, `a roll pressed during a blow waits for the late part of its recovery (${JSON.stringify(cancel)})`);
check(cancel.next === 'l2' && cancel.chainAt >= 0.38 && cancel.chainAt <= 0.44, 'a light blow pressed during a blow is kept and follows at the chain point');

// ---------- block, parry, riposte ----------
const guard = await page.evaluate(() => {
  const P = game.player, out = {};
  // a Mossling's gold slam: raised just before it lands -> parry; raised early (held) -> a block
  const run = (raiseAt, kind = 'moss', move = 'slam') => {
    const [e] = T.fresh([[kind, 0, -1.6]]); e.state = 'chase'; e.notice = 1; e.cool = 0; e.face = 0;
    game.startMove(e, move, { who: P, x: P.x, z: P.z }); e.hold = 0; e.wind = e.t = e.windBase;
    const hp = P.hp, st0 = game.stats.parries, bl0 = game.stats.blocks;
    let res = 'none';
    for (let i = 0; i < 60 && res === 'none'; i++) {
      T.hold(1, e.t <= raiseAt ? ['block'] : []);
      if (game.stats.parries > st0) res = 'parry'; else if (game.stats.blocks > bl0) res = 'block'; else if (P.hp < hp) res = 'hit';
    }
    return { res, e, lost: hp - P.hp, stam: P.stam };
  };
  let r = run(0.15); out.late = r.res; out.foe = r.e.state; out.ripostable = r.e.ripost > 0;
  // the riposte: a light blow now
  const hp0 = r.e.hp; r.e.hp = r.e.max = 200; T.tap('light'); out.riposte = P.atk?.id; out.inv = P.inv > 0.5; T.hold(20); out.ripDmg = 200 - r.e.hp;
  r = run(0.6); out.early = r.res; out.blockLost = r.lost; out.blockStam = Math.round(100 - r.stam);
  r = run(-1); out.none = r.res;
  // a red blow (the Stonewarden's shield bash) cannot be parried: the same timing only blocks it
  r = run(0.15, 'warden', 'bash'); out.red = r.res;
  // the window is 0.22 s: raised 0.3 s before the blow, it is a block
  r = run(0.32); out.edge = r.res;
  // the guard break: not enough stamina to hold a heavy blow
  const [w] = T.fresh([['warden', 0, -2]]); w.state = 'chase'; w.notice = 1; w.face = 0;
  T.hold(3, ['block']); P.stam = 20; P.stamWait = 9;
  game.startMove(w, 'slam', { who: P, x: P.x, z: P.z }); w.hold = 0; w.wind = w.t = w.windBase;
  const gb0 = game.stats.guardBreaks;
  T.hold(45, ['block'], undefined, () => { P.stamWait = 9; });
  out.guardBreak = game.stats.guardBreaks === gb0 + 1 && P.stam <= 1;
  out.gentleTip = !!game.save.tips.guardBreak;
  return out;
});
check(guard.late === 'parry' && guard.foe === 'stagger' && guard.ripostable, `the guard raised just before a gold blow parries it: the foe staggers, open to a riposte (${JSON.stringify(guard)})`);
check(guard.riposte === 'riposte' && guard.inv && guard.ripDmg === 45, 'a light blow on it then is a riposte (45, and you cannot be hit meanwhile)');
check(guard.early === 'block' && guard.blockLost === 2 && guard.blockStam === 24, 'a guard held up early blocks: 15% gets through (2 of 14), and it costs stamina (14 x 1.4 + 4 = 24)');
check(guard.none === 'hit' && guard.red === 'block' && guard.edge === 'block', 'no guard: hit; a red blow is only blocked, never parried; raised 0.32 s early is outside the 0.22 s window');
check(guard.guardBreak, 'with too little stamina, a blocked blow breaks the guard');

// ---------- backstab and awareness ----------
const sneak = await page.evaluate(() => {
  const P = game.player, out = {};
  // a Mossling standing guard with its back to the wizard: creep up (slowly: quiet), it does not notice; strike
  let [e] = T.fresh([['moss', 0, -6, { face: Math.PI }]]); // (facing -z, away from the wizard)
  e.lookT = 99;
  T.hold(52, [], { x: 0, y: 0.45 }, () => { e.lookT = 99; });
  out.dist = +Math.hypot(e.x - P.x, e.z - P.z).toFixed(2); out.unaware = e.state === 'idle';
  T.tap('light'); out.kind = P.atk?.id; T.hold(20); out.dead = !e.alive;
  // sprinting up behind one: it hears you
  [e] = T.fresh([['moss', 0, -7, { face: Math.PI }]]); e.lookT = 99;
  T.hold(25, ['dodge'], { x: 0, y: 1 }, () => { e.lookT = 99; }); out.heard = e.state !== 'idle';
  // in front of it: seen
  [e] = T.fresh([['moss', 0, -8, { face: 0 }]]); e.lookT = 99; T.hold(40, [], undefined, () => { e.lookT = 99; }); out.seen = e.state !== 'idle';
  // an aware one facing you: a light blow is just a blow
  [e] = T.fresh([['moss', 0, -1.6, { face: 0 }]]); T.passive(e); e.face = 0; T.tap('light'); out.front = P.atk?.id;
  return out;
});
check(sneak.unaware && sneak.kind === 'backstab' && sneak.dead, `creeping up behind an unaware foe and striking: a backstab (50; a Mossling is beaten) (${JSON.stringify(sneak)})`);
check(sneak.heard && sneak.seen && sneak.front === 'l1', 'foes hear you sprint up behind them, see you in front of them; from the front a blow is just a blow');

// ---------- a rising curve, held blows, the hollow ring, and what a fade says ----------
const rise = await page.evaluate(async () => {
  const { RED_CUE } = await import('/src/game/bosses.js'), { lessonOf } = await import('/src/game/lessons.js'), L = await import('/src/game/layout.js');
  const P = game.player, B = game.boss, out = {}, keep = { ...game.save };
  const start = (o) => { Object.assign(game.save, { beaten: false, quill: false, third: false }, o); T.fresh([]); game.resetBoss(); game.foes = []; for (const f of game.friends) game.scene.remove(f.obj); game.friends = []; P.x = L.ARENA.x; P.z = L.ARENA.z + 3; game.step(1 / 30); while (game.state === 'dialog') game.dialogNext(); B.cool = B.mcool = B.pcool = 99; P.hp = P.maxHp; P.inv = 0; };
  out.max = [{}, { quill: true }, { quill: true, third: true }].map((o) => { start(o); return [B.rank, B.max]; });
  // which close moves he may start, and end a combo with, by rank
  const seen = (rank) => { B.rank = rank; const s = new Set(); for (let i = 0; i < 300; i++) { game.rivalMove(B); for (let k = 0; k < 4 && B.mode === 'melee'; k++) { s.add(Object.keys(B.rival.moves).find((q) => B.rival.moves[q] === B.mv)); P.x = L.ARENA.x + 9; game.rivalStrike(B); } } return [...s].sort().join(); };
  out.first = seen(0); out.later = seen(1);
  // a red blow flares RED_CUE before it lands, held back or not
  const cue = (hold) => { start({ quill: true }); const r = Math.random; Math.random = () => (hold ? 0 : 0.99); game.rivalStart(B, 'crush'); Math.random = r; let at = null, t = 0; while (B.mode === 'melee' && t < 4) { P.x = L.ARENA.x + 9; game.step(1 / 60); t += 1 / 60; if (B.cue && at === null) at = B.mt; } return { t: +t.toFixed(2), at: +at.toFixed(2) }; };
  out.plain = cue(false); out.held = cue(true); out.red = RED_CUE;
  // the hollow ring: standing in the middle is safe, half way out is not
  const hollow = (off) => { start({ quill: true }); const x = P.x, z = P.z, hp = P.hp; game.hollow('morrow', x, z, 0xffffff); P.x += off; for (let i = 0; i < 50; i++) { B.x = x - 12; B.mode = 'duel'; B.cool = B.mcool = B.pcool = 99; game.step(1 / 30); } return hp - P.hp; };
  out.hollow = [0, 1.2, 3.5, 7].map(hollow);
  // the fade names the cause, once per fight, and only when it is known
  out.kinds = [[{ kind: 'gold' }, 'gold'], [{ kind: 'gold', held: true }, 'goldHeld'], [{ kind: 'red', swinging: true }, 'swinging'], [{ kind: 'around' }, 'around'], [{ kind: 'circle', stuck: true }, 'stuck'], [{ kind: 'hollow' }, 'hollow'], [{ kind: 'hit' }, null], [null, null]].every(([h, k]) => lessonOf(h) === k);
  start({}); game.taught = {}; const fall = () => { P.hp = 1; P.inv = 0; P.down = 0; game.hurtPlayer(5, null, { from: B, parry: true, by: { who: 'morrow', kind: 'gold' } }); };
  fall(); out.say1 = document.querySelector('.overlay .why')?.textContent || ''; out.fade1 = game.fadeT; game.afterFade();
  start({}); fall(); out.say2 = document.querySelector('.overlay .why')?.textContent || ''; out.fade2 = game.fadeT; game.afterFade();
  Object.assign(game.save, { beaten: keep.beaten, quill: keep.quill, third: keep.third }); game.resetVale();
  return out;
});
check(rise.max.map((q) => q[0]).join() === '0,1,2' && rise.max[0][1] < rise.max[1][1] && rise.max[2][1] < rise.max[0][1] * 1.3, `the later a rival is met, the more health, but never a third as much again (${JSON.stringify(rise.max)})`);
check(rise.first === 'combo,combo2,combo3,crush' && rise.later === 'combo,combo2,combo3,crush,crush2', `met first, Morrow's combo ends in gold; met later it may end in red (${rise.first} / ${rise.later})`);
check(Math.abs(rise.plain.at - rise.red) < 0.03 && Math.abs(rise.held.at - rise.red) < 0.03 && rise.held.t > rise.plain.t + 0.4, `a red blow flares ${rise.red} s before it lands, also one held back (${rise.plain.t} s and ${rise.held.t} s)`);
check(rise.hollow[0] === 0 && rise.hollow[1] === 0 && rise.hollow[2] > 0 && rise.hollow[3] === 0, `the hollow ring: 0 in its middle, ${rise.hollow[2]} half way out, 0 outside`);
check(rise.kinds && /Morrow/.test(rise.say1) && rise.fade1 > 5 && rise.say2 === '' && rise.fade2 < 3, `a fade says what felled you and what answers it, once per fight ("${rise.say1}")`);

// ---------- poise and stagger ----------
const poise = await page.evaluate(() => {
  const P = game.player, out = {};
  let [e] = T.fresh([['moss', 0, -1.6, { face: 0 }]]); T.passive(e); e.hp = 500;
  game.hurt(e, 1, null, false, { poise: 12, staff: true }); game.hurt(e, 1, null, false, { poise: 12, staff: true }); out.after2 = e.state; out.p2 = e.poise;
  T.hold(120, [], undefined, () => { e.cool = 1e9; }); out.back = Math.round(e.poise); // (it comes back after 2.2 s)
  game.hurt(e, 1, null, false, { poise: 12 }); game.hurt(e, 1, null, false, { poise: 12 }); game.hurt(e, 1, null, false, { poise: 12 }); out.after3 = e.state;
  // a big foe needs heavy blows: the Stonewarden shrugs off three light ones
  [e] = T.fresh([['warden', 0, -2, { face: Math.PI }]]); T.passive(e); e.hp = 500;
  for (let i = 0; i < 3; i++) game.hurt(e, 1, null, false, { poise: 12, staff: true }); out.warden3 = e.state;
  game.hurt(e, 1, null, false, { poise: 50, staff: true, heavy: true }); out.wardenHeavy = e.state;
  // the rivals too: Morrow's poise 70
  const B = game.boss; game.resetRival(B); B.state = 'duel'; B.mode = 'duel';
  game.hurt(B, 5, null, false, { poise: 50 }); out.b1 = B.mode; game.hurt(B, 5, null, false, { poise: 25 }); out.b2 = B.mode; out.bRip = B.ripost > 0;
  B.state = 'wait'; B.mode = null; B.hp = B.max;
  return out;
});
check(poise.after2 !== 'stagger' && poise.p2 === 2 && poise.back === 26 && poise.after3 === 'stagger', `poise: two light blows do not stagger a Mossling (26 - 24), it comes back after a pause, three in a row do (${JSON.stringify(poise)})`);
check(poise.warden3 !== 'stagger' && poise.wardenHeavy === 'stagger', 'the Stonewarden shrugs off three light blows; a heavy one after them staggers it');
check(poise.b1 !== 'stagger' && poise.b2 === 'stagger' && poise.bRip, 'a rival staggers when its poise (70) runs out, open to a riposte');

// ---------- flinch and knockdown ----------
const knock = await page.evaluate(() => {
  const P = game.player, out = {};
  T.fresh(); game.hurtPlayer(10, { x: 0, z: 0.5 }, { from: { x: T.B.x, z: T.B.z - 1 } }); out.flinch = P.stun > 0 && !(P.down > 0);
  T.fresh(); game.hurtPlayer(26, { x: 0, z: 0.5 }, { from: { x: T.B.x, z: T.B.z - 1 } }); out.down = P.down > 0; out.safe = P.inv >= P.down + 0.4;
  out.again = game.hurtPlayer(26, null, { from: { x: T.B.x, z: T.B.z - 1 } }); T.hold(40); out.up = P.down <= 0 && P.getUp <= 0;
  // after a flinch, a moment's grace (a second feather of a fan does not hit too), longer than the flinch itself
  T.fresh(); game.hurtPlayer(10, null, { from: { x: T.B.x, z: T.B.z - 1 } }); T.hold(12); out.graceMiss = game.hurtPlayer(10, null, { from: { x: T.B.x, z: T.B.z - 1 } }); out.free = P.stun <= 0;
  T.hold(8); out.graceOver = game.hurtPlayer(10, null, { from: { x: T.B.x, z: T.B.z - 1 } });
  // the flask heals a little past halfway through the sip: a blow before that spills it, one after does not
  T.fresh(); P.hp = 40; P.flasks = 2; T.tap('flask'); T.hold(10); out.spill = game.hurtPlayer(5, null, { from: { x: T.B.x, z: T.B.z - 1 } }); out.spilled = P.hp === 35 && P.flasks === 1;
  T.hold(30); T.fresh(); P.hp = 40; P.flasks = 2; T.tap('flask'); T.hold(15); out.early = P.hp; T.hold(3); out.healed = P.hp; game.hurtPlayer(5, null, { from: { x: T.B.x, z: T.B.z - 1 } }); out.kept = P.hp;
  return out;
});
check(knock.graceMiss === 'miss' && knock.free && knock.graceOver === 'hit', `after a flinch (0.32 s) a blow cannot land again for 0.6 s (${JSON.stringify(knock)})`);
check(knock.spill === 'hit' && knock.spilled && knock.early === 40 && knock.healed === 78 && knock.kept === 73, 'a flask heals 38 about 0.6 s into the sip; hit before that, the sip is spilled (the flask is gone)');
check(knock.flinch && knock.down && knock.safe && knock.again === 'miss' && knock.up, `most hits make the wizard flinch; big ones knock you down, and you cannot be hit while down and getting up (${JSON.stringify(knock)})`);

// ---------- lock-on and switching ----------
const lock = await page.evaluate(() => {
  const P = game.player, out = {};
  const [l, c, r] = T.fresh([['moss', -5, -8], ['moss', 0.3, -9], ['moss', 5, -8]]);
  for (const e of [l, c, r]) { T.passive(e); e.state = 'idle'; e.def = { ...e.def, aggro: 0, hear: 0 }; }
  T.tap('lock'); out.first = P.lock === c ? 'c' : P.lock === l ? 'l' : P.lock === r ? 'r' : 'none';
  game.input.fake.flick = 1; T.hold(1); out.right = P.lock === r;
  game.input.fake.flick = -1; T.hold(1); out.back = P.lock === c;
  game.input.fake.flick = -1; T.hold(1); out.left = P.lock === l;
  // locked on, the wizard faces the foe and strafes round it
  T.hold(20, [], { x: 1, y: 0 }); const dx = l.x - P.x, dz = l.z - P.z; out.facing = Math.cos(P.face - Math.atan2(dx, dz)) > 0.95;
  // the locked foe beaten: the lock moves to the next one close by
  T.fresh([]); const [a, b] = T.fresh([['moss', 0, -3], ['moss', 2, -5]]); T.passive(a); T.passive(b);
  T.tap('lock'); out.a = P.lock === a; a.hp = 1; game.hurt(a, 5); T.hold(1); out.next = P.lock === b;
  T.tap('lock'); out.off = P.lock === null;
  return out;
});
check(lock.first === 'c' && lock.right && lock.back && lock.left, `lock on takes the foe nearest the middle; a flick switches right and left (${JSON.stringify(lock)})`);
check(lock.facing && lock.a && lock.next && lock.off, 'locked on, the wizard faces the foe while strafing; when it is beaten the lock moves on; pressed again, it lets go');

// ---------- magic ----------
const magic = await page.evaluate(() => {
  const P = game.player, out = {};
  T.fresh(); P.mana = 50; T.hold(60); out.trickle = +((P.mana - 50) / 2).toFixed(2);
  const [e] = T.fresh([['moss', 0, -1.6, { face: 0 }]]); T.passive(e); e.hp = 500; P.mana = 50; T.tap('light'); T.hold(8); out.perHit = +(P.mana - 50).toFixed(1);
  T.fresh(); P.mana = 5; T.tap('cast1'); out.cantCast = !P.cast;
  // a cast knocked out of your hands: no spell, and the magic is not spent
  T.fresh(); P.mana = 60; T.tap('cast1'); out.casting = !!P.cast; game.hurtPlayer(5, null, { from: { x: T.B.x, z: T.B.z - 1 } }); T.hold(3); out.interrupted = !P.cast && game.shots.length === 0 && P.mana > 59.9;
  // a full cast spends it
  T.fresh(); P.mana = 60; T.tap('cast1'); T.hold(12); out.spent = +(60 - P.mana).toFixed(1); out.shot = game.shots.length > 0;
  // resting fills it
  const s = game.world.shrines.find((q) => q.id === 'landing'); P.mana = 10; game.rest(s); out.rested = P.mana === 100; game.standUp(true);
  return out;
});
check(magic.trickle > 1.1 && magic.trickle < 1.3 && magic.perHit > 5 && magic.perHit < 5.6, `magic trickles back slowly (1.2 a second); a staff blow that lands gives 5 (${JSON.stringify(magic)})`);
check(magic.cantCast && magic.casting && magic.interrupted, 'no cast without magic; a hit during the wind-up stops the spell, and its magic is not spent');
check(magic.spent > 11 && magic.spent < 12 && magic.shot && magic.rested, 'a cast spends the spell\'s magic (Ember Bolt 12, less the trickle); resting fills it');

// ---------- tells, and at most two attackers ----------
const crowd = await page.evaluate(async () => {
  const P = game.player, out = { gold: 0, red: 0, kinds: {} };
  const { FOE } = await import('/src/game/foes.js');
  for (const k of ['moss', 'spit', 'warden', 'wisp']) { const m = Object.values(FOE[k].moves); out.kinds[k] = { n: m.filter((q) => !q.combo).length, gold: m.some((q) => q.parry), red: m.some((q) => !q.parry) }; }
  const ring = [0, 1, 2, 3, 4, 5].map((i) => ['moss', Math.sin(i) * 3, Math.cos(i) * 3]);
  const foes = T.fresh(ring);
  for (const e of foes) { e.state = 'chase'; e.notice = 1; e.cool = Math.random(); }
  let most = 0, winds = 0;
  T.hold(300, [], undefined, () => {
    P.inv = 9; P.hp = 100; P.x = T.B.x; P.z = T.B.z;
    const n = game.foes.filter((e) => game.attacksPlayer(e)).length; most = Math.max(most, n);
    for (const e of game.foes) if (e.state === 'wind' && e.t > e.wind - 0.04) { winds++; if (e.mv.parry) out.gold++; else out.red++; }
  });
  out.most = most; out.winds = winds;
  // the colour of the glow while winding up: gold for a parryable move, red for one that is not
  const { setGlow } = await import('/src/game/models.js');
  const [g] = T.fresh([['moss', 0, -1.6]]); g.state = 'chase'; g.notice = 1; g.face = 0;
  game.startMove(g, 'slam', { who: P, x: P.x, z: P.z }); T.hold(5); out.goldHex = g.obj.userData.glow[0].emissive.getHex().toString(16);
  game.startMove(g, 'leap', { who: P, x: P.x, z: P.z }); T.hold(5); out.redHex = g.obj.userData.glow[0].emissive.getHex().toString(16);
  return out;
});
check(Object.values(crowd.kinds).every((k) => k.n >= 2), `each foe kind has two or more moves (${JSON.stringify(crowd.kinds)})`);
check(crowd.kinds.moss.gold && crowd.kinds.moss.red && crowd.kinds.warden.gold && crowd.kinds.warden.red && crowd.goldHex === 'ffb52a' && crowd.redHex === 'ff3a28', 'Mosslings and the Stonewarden have parryable (gold glow) and unparryable (red glow) moves');
check(crowd.most === 2 && crowd.winds >= 8, `six Mosslings round the wizard: never more than two attack at once (${crowd.most}), and they do take turns (${crowd.winds} attacks in 10 s)`);

// ---------- the leash ----------
const leash = await page.evaluate(() => {
  const P = game.player, out = {};
  const [e] = T.fresh([['moss', 0, -6]]); e.state = 'chase'; e.notice = 1;
  e.x = e.hx + 0; e.z = e.hz + 21; e.hp = 10; P.x = e.x; P.z = e.z + 10; P.inv = 99;
  T.hold(10); out.home = e.state === 'home';
  T.hold(200, [], undefined, () => { P.inv = 99; }); out.back = e.state === 'idle' && Math.hypot(e.x - e.hx, e.z - e.hz) < 0.6 && e.hp === e.max;
  return out;
});
check(leash.home && leash.back, `run far and a foe goes home, healed (${JSON.stringify(leash)})`);

await page.evaluate(() => { game.input.fake = null; });
check(page.errors.length === 0, 'no console errors' + (page.errors.length ? ': ' + page.errors.join(' | ') : ''));
await close(page);
done();
