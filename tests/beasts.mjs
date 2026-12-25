// The three great beasts (beasts.js): they sleep until struck, each has its own way of being beaten, and at the end they
// give something and sleep on; what they give works. Needs the dev server: npx vite --port 5174 --strictPort
import { open, close, check, done } from './helper.mjs';

const page = await open({ width: 640, height: 360 });
await page.evaluate(async () => {
  localStorage.clear(); game.loop = () => {};
  const { setBeast } = await import('/tests/profiles.js');
  window.T = {
    /** Awake and in the fight, alone (unless army), the wizard five metres in front. */
    async wake(id, o = {}) { const B = await setBeast(game, id, 0, { army: 0, ...o }); game.input.fake = { held: new Set(), move: { x: 0, y: 0 } }; return B; },
    run(s, each) { for (let i = 0; i < s * 30; i++) { game.step(1 / 30); if (each?.(i)) return i / 30; } return -1; },
    place(x, z) { const P = game.player; P.x = x; P.z = z; P.vx = P.vz = 0; },
    face(q) { const P = game.player; P.face = Math.atan2(q.x - P.x, q.z - P.z); },
    hit(q, dmg = 10, poise = 12, o = {}) { return game.hurt(q, dmg, null, false, { staff: true, poise, ...o }); },
  };
});

// ---------- asleep ----------
const sleep = await page.evaluate(async () => {
  const { REGIONS } = await import('/src/game/layout.js'), out = {};
  await T.wake('mossback'); game.resetBeasts();
  out.states = game.beasts.map((B) => B.state).join(); out.n = game.beasts.length;
  out.regions = game.beasts.map((B) => B.d.region).sort().join(); out.known = game.beasts.every((B) => REGIONS[B.d.region]);
  out.locked = []; out.hints = []; out.unmoved = true; out.hp0 = game.player.hp;
  for (const B of game.beasts) {
    T.place(B.x + 4, B.z); T.run(5); out.locked.push(game.beastParts(false).length); out.hints.push(game.beastHint());
    if (B.state !== 'sleep') out.unmoved = false;
    // nobody walks through it; a creature's blow does not wake it either
    T.place(B.x + 0.2, B.z); T.run(0.1); if (Math.hypot(game.player.x - B.x, game.player.z - B.z) < B.d.solid.r) out.through = B.id;
    if (game.hurt(B.bed, 9, null, false, { creature: true }) !== 'pass' || B.state !== 'sleep') out.woken = B.id;
  }
  out.hp1 = game.player.hp;
  return out;
});
check(sleep.n === 3 && sleep.known && new Set(sleep.regions.split(',')).size === 3, `one great beast in each region (${sleep.regions})`);
check(sleep.states === 'sleep,sleep,sleep' && sleep.unmoved && sleep.hp1 === sleep.hp0, 'they sleep, and leave you alone while you stand next to them');
check(sleep.locked.every((n) => n === 0), 'a sleeping beast is nothing to lock on to');
check(sleep.hints.every((h) => h.length > 8) && new Set(sleep.hints).size === 3, `each has a word to say what it is (${sleep.hints[0]})`);
check(!sleep.through && !sleep.woken, 'nobody walks through one, and creatures do not wake them');

// ---------- a real blow wakes one; running away sends it back to bed ----------
const wake = await page.evaluate(async () => {
  const out = {}; await T.wake('mossback'); game.resetBeasts(); T.run(1);
  const B = game.beasts[0], P = game.player; T.place(B.x + Math.sin(B.face) * 3.9, B.z + Math.cos(B.face) * 3.9); T.face(B);
  game.input.fake.held = new Set(['light']); T.run(0.05); game.input.fake.held = new Set();
  out.t = T.run(3, () => B.state === 'wake'); out.fight = T.run(3, () => B.state === 'fight'); out.boss = !!document.querySelector('.bossbar.on, .bossbar:not([hidden])');
  B.hp *= 0.5; T.place(B.d.home.x + 40, B.d.home.z); T.run(1.5, () => { T.place(B.d.home.x + 30, B.d.home.z); }); out.soon = B.state;
  T.run(3, () => { T.place(B.d.home.x + 30, B.d.home.z); }); out.later = B.state; T.run(12, () => { T.place(B.d.home.x + 30, B.d.home.z); }); out.bed = B.state;
  T.hit(B.bed); T.run(2.5); out.whole = B.hp / B.max; out.again = B.state; out.hpmax = B.max;
  game.resetVale(); out.rest = B.state;
  return out;
});
check(wake.t >= 0 && wake.fight >= 0, `a blow of the staff wakes it (${wake.t.toFixed(1)} s, then ${wake.fight.toFixed(1)} s until it fights)`);
check(wake.soon === 'fight' && wake.later !== 'fight' && wake.bed === 'sleep', `run far away and it goes back to bed (${wake.soon}, ${wake.later}, ${wake.bed})`);
check(wake.again === 'fight' && wake.whole > 0.99, 'and it is whole when it wakes again');
check(wake.rest === 'sleep', 'a rest puts it back to bed too');

// ---------- the Mossback ----------
const moss = await page.evaluate(async () => {
  const out = {}, B = await T.wake('mossback'), P = game.player; let hp = B.hp;
  out.shell = T.hit(B.shell, 50); out.shellHurt = hp - B.hp;
  T.hit(B.legs[0], 20, 5); out.legHurt = hp - B.hp;
  // one leg, and it stands again; two, and it is on its back
  T.hit(B.legs[0], 1, 99); out.one = B.open > 0; out.down = B.legs[0].down; out.legGone = !game.beastParts(false).includes(B.legs[0]);
  T.run(15, () => { P.hp = P.maxHp; }); out.up = B.legs[0].alive && !(B.legs[0].down > 0);
  T.hit(B.legs[1], 1, 99); P.lock = B.legs[2]; T.hit(B.legs[2], 1, 99, { creature: true, staff: false }); out.two = B.open > 0; out.lock = P.lock === B.belly;
  T.place(B.x + 4.4, B.z); T.face(B); T.run(0.6); T.face(B); out.crit = game.findCrit()?.e === B.belly || !!game.findCrit();
  hp = B.hp; T.hit(B.belly, 20); out.belly = hp - B.hp;
  T.run(9, () => { P.hp = P.maxHp; T.place(B.x + 9, B.z); }); out.rises = !(B.open > 0) && B.legs.every((l) => l.alive);
  // its stomp: a red circle under the foot, which hurts whoever stays and nobody who left
  const stomp = (stay) => { game.resetBeasts(); T.hit(B.bed); T.run(2.2); let hurt = 0; const h0 = game.hurtPlayer; game.hurtPlayer = function (d, p, o) { if (B.last === 'stomp') hurt++; return h0.call(this, d, p, o); }; let seen = null;
    T.run(12, () => { P.hp = P.maxHp; P.down = 0; P.stun = 0; P.getUp = 0; const l = B.legs[0]; if (B.act?.id === 'stomp' && !seen) seen = B.act.dur; if (stay || !seen) T.place(l.x + Math.sin(B.face + 0.8) * 1.1, l.z + Math.cos(B.face + 0.8) * 1.1); else T.place(B.x + 12, B.z); return seen && !B.act; }); game.hurtPlayer = h0; delete game.hurtPlayer; return { seen, hurt }; };
  out.stay = stomp(true); out.leave = stomp(false);
  return out;
});
check(moss.shell === 'deflect' && moss.shellHurt === 0, 'the Mossback: a blow bounces off its shell');
check(moss.legHurt > 0 && moss.legHurt <= 5, `a leg hardly feels it (${moss.legHurt} of 20)`);
check(!moss.one && moss.down > 8 && moss.legGone && moss.up, `one leg off balance buckles for ${moss.down.toFixed(0)} s and it stands again`);
check(moss.two && moss.lock, 'two at the same time (one by a creature) and it is on its back; the lock goes to the belly');
check(moss.crit && moss.belly === 20, `there a blow counts in full, and there is room for one great blow (${moss.belly} of 20)`);
check(moss.rises, 'then it is up again, all four legs firm');
check(moss.stay.seen > 0.9 && moss.stay.hurt > 0 && moss.leave.hurt === 0, `its stomp is announced ${moss.stay.seen?.toFixed(2)} s ahead, and hurts only who stays`);

// ---------- the Wader ----------
const wade = await page.evaluate(async () => {
  const out = {}, B = await T.wake('wader'), P = game.player; const keep = () => { P.hp = P.maxHp; P.down = 0; P.stun = 0; P.getUp = 0; };
  let hp = B.hp; T.hit(B.stilts, 20); out.legs = hp - B.hp; out.headUp = B.head.alive; P.lock = B.stilts;
  // rolling away from the stab: the beak sticks, and the head is there to strike
  out.stuck = T.run(14, () => { keep(); if (B.act?.id === 'stab') T.place(B.x + Math.sin(B.face + 1) * 6, B.z + Math.cos(B.face + 1) * 6); else if (!(B.stuck > 0)) T.place(B.x + Math.sin(B.face) * 5, B.z + Math.cos(B.face) * 5); return B.stuck > 0; });
  out.head = B.head.alive; out.lock = P.lock === B.head; hp = B.hp; T.hit(B.head, 20, 5); out.headHurt = hp - B.hp; T.run(0.3); out.beak = B.pose.tip.y;
  T.hit(B.head, 1, 200); out.reel = B.reel; T.run(0.2); out.kneel = B.reel > 0 && B.head.ripost > 0;
  T.run(8, () => { keep(); return !(B.reel > 0); }); out.back = P.lock === B.stilts || P.lock === null;
  // hurt, it takes to the air; its shadow follows; nothing to strike until it lands
  B.hp = B.max * 0.6; B.flyT = 0; P.lock = B.stilts; out.flies = T.run(16, () => { keep(); return !!B.fly; }); out.none = game.beastParts(false).length; T.run(2, keep); out.high = B.fly?.y; out.shadow = B.shadow.material.opacity; out.under = Math.hypot(B.x - P.x, B.z - P.z);
  out.lands = T.run(6, () => { keep(); return !B.fly; }); out.relock = P.lock?.beast === B;
  out.stay = B.d.leash >= Math.hypot(B.x - B.d.home.x, B.z - B.d.home.z) - 0.1;
  return out;
});
check(wade.legs > 0 && wade.legs <= 6 && !wade.headUp, `the Wader: its legs hardly feel it (${wade.legs} of 20), and its head is out of reach`);
check(wade.stuck >= 0 && wade.head && wade.lock && wade.headHurt === 20, `the stab that misses sticks, and the head takes it all; the lock follows (${wade.headHurt} of 20)`);
check(wade.beak < 0.4, `the beak really is in the ground (${wade.beak.toFixed(2)} m)`);
check(wade.reel > 4 && wade.kneel && wade.back, `off balance it kneels for ${wade.reel.toFixed(1)} s, and gets up again`);
check(wade.flies >= 0 && wade.none === 0 && wade.high > 6 && wade.shadow > 0.4 && wade.under < 4, `hurt, it flies up (${wade.high?.toFixed(1)} m), and its shadow comes after you`);
check(wade.lands >= 0 && wade.relock && wade.stay, 'it lands, the lock is back on it, and it keeps to its own ground');

// ---------- the Old Digger ----------
const dig = await page.evaluate(async () => {
  const out = {}; let B = await T.wake('digger'); const P = game.player, I = game.input; const keep = () => { P.hp = P.maxHp; P.down = 0; P.stun = 0; P.getUp = 0; };
  // stand still: he comes up to listen, and a blow counts in full
  out.listen = T.run(5, () => B.mode === 'listen'); out.up = B.mole.alive; let hp = B.hp; T.hit(B.mole, 20, 5); out.hurt = hp - B.hp;
  // struck too much, he starts up and slams
  for (let i = 0; i < 12 && B.mode === 'listen'; i++) T.hit(B.mole, 20, 5); out.startle = B.mode === 'up' && B.act?.id === 'slam';
  // walk: he comes for you, and bursts up where you are (announced)
  const hunt = async (held, second) => { B = await T.wake('digger'); if (second) B.hp = B.max * 0.4; const a = Math.atan2(P.x - B.x, P.z - B.z); T.place(B.x + Math.sin(a) * 6, B.z + Math.cos(a) * 6); const d0 = 6; let first = null;
    T.run(4, (i) => { keep(); I.fake.held = new Set(held); I.fake.move = { x: Math.sin(i / 12) > 0 ? 1 : -1, y: 0 }; first ??= ['burst', 'listen'].includes(B.mode) ? B.mode : null; return first; }); I.fake.held = new Set(); I.fake.move = { x: 0, y: 0 }; return { first, d: Math.hypot(P.x - B.x, P.z - B.z), d0 }; };
  out.walk = await hunt([]); out.guard = await hunt(['block']);
  // second half: he goes to where he last heard you, though you stand still
  B = await T.wake('digger'); B.hp = B.max * 0.4; B.ear = null; T.place(B.x + 5, B.z); I.fake.move = { x: 1, y: 0 }; T.run(0.3); I.fake.move = { x: 0, y: 0 }; const from = Math.hypot(B.x - P.x, B.z - P.z); T.run(3, () => { keep(); return B.mode === 'burst'; }); out.remembers = B.mode === 'burst'; out.from = from;
  // no sound beyond his ground keeps him under for good
  B = await T.wake('digger'); B.hp = B.max * 0.4; const H = B.d.home; T.place(H.x + 20, H.z); B.ear = { x: H.x + 20, z: H.z }; B.earT = 2.6; out.free = T.run(9, () => B.mode === 'listen');
  return out;
});
check(dig.listen >= 0 && dig.up && dig.hurt === 20, `the Old Digger: stand still and he comes up to listen (${dig.listen.toFixed(1)} s), and a blow counts in full`);
check(dig.startle, 'struck too often he startles, and slams');
check(dig.walk.first === 'burst' && dig.walk.d < 2.5, `walk and he bursts up beneath you (${dig.walk.first}, ${dig.walk.d.toFixed(1)} m)`);
check(dig.guard.first === 'listen', `with the guard up a step makes no sound (${dig.guard.first})`);
check(dig.remembers, 'in the second half he goes to where he last heard you');
check(dig.free >= 0, 'and gives up a sound beyond his ground');

// ---------- beaten: gifts, once and for all, and again on a later night ----------
const gifts = await page.evaluate(async () => {
  const out = {}, { STAFFS, RINGS } = await import('/src/game/stats.js'), { nextNight } = await import('/src/game/night.js'), { freshSave } = await import('/src/game/game.js');
  for (const id of ['mossback', 'wader', 'digger']) {
    const B = await T.wake(id), P = game.player, near = (id === 'digger' ? B.mole : id === 'wader' ? B.stilts : B.legs[0]);
    B.hp = 1; if (id === 'digger') { B.mode = 'up'; B.upT = 9; B.mole.alive = true; } const n0 = game.souls.length; T.hit(near, 30, 1); const st = B.state; T.run(6);
    const o = (out[id] = { st, saved: !!game.save.beasts[id], gear: game.save.gear.includes(B.d.gear), known: !!(STAFFS[B.d.gear] || RINGS[B.d.gear]), sleeps: B.state === 'sleep' && B.done, hint: game.beastHint(), souls: game.souls.length + game.save.souls });
    T.hit(B.bed); T.run(1); o.stays = B.state === 'sleep'; game.resetVale(); o.after = B.state === 'sleep' && B.done; o.home = Math.hypot(B.x - B.d.home.x, B.z - B.d.home.z) < 0.01;
  }
  out.kept = game.save.beasts.digger; const n = nextNight(game.save, freshSave()); out.next = Object.keys(n.beasts || {}).length; out.gearKept = n.gear.includes('thump');
  return out;
});
for (const id of ['mossback', 'wader', 'digger']) { const g = gifts[id]; check(g.st === 'yield' && g.saved && g.gear && g.known && g.sleeps, `${id}: it gives in, gives its gift, and sleeps (${g.hint})`); check(g.stays && g.after && g.home, `${id}: nothing wakes it again, and it lies in its own bed after a rest`); }
check(gifts.next === 0 && gifts.gearKept, 'on a later night they can be woken again, and the gifts are kept');

const gear = await page.evaluate(async () => {
  const out = {}, P = game.player, { gearSave } = await import('/src/game/stats.js');
  await T.wake('digger'); game.resetBeasts(); T.place(28, 2); game.camYaw = 0; P.face = Math.PI;
  const wear = (staff, rings) => { game.save.gear = ['oak', 'beak', 'moss', 'thump']; game.save.staff = staff; game.save.rings = rings; gearSave(game.save); game.recomputeStats(); return game.stats; };
  const reach = (staff) => { wear(staff, [null, null]); let most = 0; for (let d = 1.6; d < 5; d += 0.1) { for (const f of game.foes) game.scene.remove(f.obj); game.foes = []; T.place(28, 2); P.atk = null; P.stam = 100; P.face = Math.PI; const e = game.makeFoe('moss', 28, 2 - d, {}); e.cool = 1e9; game.foes.push(e); const h = e.hp; game.input.fake.held = new Set(['light']); game.step(1 / 30); game.input.fake.held = new Set(); T.run(0.7, () => { e.x = 28; e.z = 2 - d; e.state = 'idle'; P.x = 28; P.z = 2; P.face = Math.PI; }); if (e.hp < h) most = d; } return most; };
  out.oak = reach('oak'); out.beak = reach('beak');
  for (const f of game.foes) game.scene.remove(f.obj); game.foes = [];
  // the Moss Ring: up to half, and not just after a blow
  wear('oak', ['moss', null]); P.hp = P.maxHp * 0.2; P.unhurt = 0; T.run(4); out.early = P.hp / P.maxHp; T.run(40); out.late = P.hp / P.maxHp; wear('oak', [null, null]); P.hp = P.maxHp * 0.2; T.run(12); out.without = P.hp / P.maxHp;
  // the Digger's Ring: the end of a roll takes balance
  const roll = (ring) => { wear('oak', [ring, null]); for (const f of game.foes) game.scene.remove(f.obj); game.foes = []; T.place(28, 2); P.stam = 100; P.roll = 0; const e = game.makeFoe('warden', 28, -1.5, {}); e.cool = 1e9; game.foes.push(e); e.state = 'chase'; const p0 = e.poise; let low = p0; game.input.fake.move = { x: 0, y: 1 }; T.run(0.1); game.input.fake.held = new Set(['dodge']); T.run(0.07); game.input.fake.held = new Set(); T.run(1.2, () => { low = Math.min(low, e.poise); }); game.input.fake.move = { x: 0, y: 0 }; return p0 - low; };
  out.thump = roll('thump'); out.plain = roll(null);
  return out;
});
check(gear.beak - gear.oak > 0.7, `the Beak Staff reaches farther (${gear.oak.toFixed(1)} m, ${gear.beak.toFixed(1)} m)`);
check(gear.early < 0.21 && Math.abs(gear.late - 0.5) < 0.02 && gear.without < 0.21, `the Moss Ring: health comes back after a while, up to half (${gear.early.toFixed(2)}, ${gear.late.toFixed(2)})`);
check(gear.thump > 10 && gear.plain === 0, `the Digger's Ring: a roll ends in a thump (${gear.thump} balance, ${gear.plain} without)`);

// ---------- words ----------
const words = await page.evaluate(async () => {
  const I = await import('/src/core/i18n.js'), keys = ['beast', 'foe', 'hint', 'tip', 'yield'].flatMap((k) => ['mossback', 'wader', 'digger'].map((b) => `${k}.${b}`)).concat(['tip.beast', 'tip.mossflip', 'tip.waderfly', 'tip.diggerquiet', 'tip.diggerstart', 'tip.diggerear', 'toast.shell', 'toast.legs', 'banner.beast', 'gear.moss', 'gear.moss.text', 'gear.beak', 'gear.beak.text', 'gear.thump', 'gear.thump.text']);
  const get = (l) => { I.setLang(l); return keys.map((k) => I.t(k)); }, en = get('en'), no = get('no'); I.setLang('en');
  return { missing: keys.filter((k, i) => en[i] === k || no[i] === k || en[i] === no[i]), n: keys.length };
});
check(words.missing.length === 0, `every word in English and Norwegian (${words.n}) ${words.missing.join()}`);
// a player who knows the fights wins them; one who only presses buttons does not
const fights = await page.evaluate(async () => { const { tryFight } = await import('/tests/profiles.js'), out = []; for (const id of ['mossback', 'wader', 'digger']) { const r = { id, learned: 0, masher: 0 }; for (const p of ['learned', 'masher']) for (let i = 0; i < 3; i++) r[p] += (await tryFight(game, `beast:${id}`, 1, p, {}, { max: 200 })).win ? 1 : 0; out.push(r); } return out; });
for (const f of fights) check(f.learned >= 2 && f.masher <= 2, `${f.id}: whoever knows it wins ${f.learned} of 3, a masher ${f.masher} of 3`);
check(page.errors.length === 0, `no console errors ${page.errors.slice(0, 3).join(' | ')}`);
await close(page);
done();
