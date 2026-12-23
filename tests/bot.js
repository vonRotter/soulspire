// A simple autopilot for the tests, run inside the page. It follows a plan of legs (go to a shrine and light it and
// rest once; go into a rival's arena and fight until the rival yields; go to a shortcut's far side and open it; go
// back to the hub's shrine), finding its way over the connected world with a flood of walking distances from the
// leg's goal (tests/flood.js), and fights what it meets on the way. It plays through the real input (input.fake),
// like a child with a pad: it fights with the staff (light chains, a heavy blow for shields and guards, ripostes and
// backstabs when they open), raises its guard against gold blows (just in time, to parry, more often than not), rolls
// away from red ones and from volleys, steps out of warning circles and strips, backs off to get its stamina back,
// and casts when it has magic to spare and the foe is far. Hurt with no flask left, it goes back to the last shrine
// it rested at for another rest.
// The army: when no fight is near it calls creatures (a tap of the summon button picks the kind, holding it calls
// one) up to a mix of two fighters, a sturdy one, two ranged and a helper, as souls and magic allow; it orders them to
// attack when a fight starts and to follow when the way is clear (and to fall back when it goes back hurt), and walks
// over the souls foes leave on the ground. At a well or an altar it starts the ritual and keeps kneeling (a guard
// only pauses it) while its army deals with what comes; a hit breaks it, and it fights and starts again.
import { GOD_ARMY, costOf } from '../src/game/army.js';
import { FLOORS, STAIR, SCALES, LAMPS, LOOKS, at as towerAtPolar, inTower, floorAt, towerAt } from '../src/game/towermap.js';

/** The army the autopilot calls, in order (roles: 0 fighter, 1 ranged, 2 sturdy, 3 helper). */
const WANT = [0, 2, 1, 0, 3, 1];

export function installBot(game, FL, plan) {
  const I = game.input;
  I.fake = { held: new Set(), move: { x: 0, y: 0 } };
  let tap = null; // a button let go, pressed for one step, then let go again (with a move throughout)
  const bot = { log: [], legs: [], lastState: null, leg: 0, rested: {}, regions: new Set(), ignore: new Map(), best: Infinity, bestT: 0, hold: {}, parryLuck: 0.7 };
  const press = (n, move = null) => { tap = { n, move, step: 0 }; };
  /** Hold a button for n steps (a guard, a heavy blow's charge). */
  const holdFor = (n, steps) => { bot.hold[n] = Math.max(bot.hold[n] || 0, steps); };
  const doorsKey = () => game.world.doors.map((d) => (d.closed() ? 1 : 0)).join('') + Object.keys(game.save.open).sort().join();
  let field = null, fieldKey = '';
  /** The walking distances to a goal (FL: tests/flood.js) (made again when the goal changes or a door opens or shuts). */
  const fieldTo = ([gx, gz]) => {
    const key = `${gx},${gz};${doorsKey()}`;
    if (!field || key !== fieldKey) { field = FL.flood(FL.walkMask(game.world, null, 0.4), gx, gz); fieldKey = key; } // (a safe margin from the edges)
    return field;
  };
  const threatNow = () => { const q = bot.threat(game.player); return q && q.t < 0.5; };
  bot.tick = () => {
    const P = game.player, F = I.fake;
    bot.t = (bot.t || 0) + 1 / 30;
    F.held.clear(); F.move = { x: 0, y: 0 };
    if (tap) {
      if (tap.move) F.move = tap.move;
      if (tap.step === 1) F.held.add(tap.n);
      if (++tap.step > 2) tap = null;
      return;
    }
    for (const [n, s] of Object.entries(bot.hold)) { if (s > 0) { F.held.add(n); bot.hold[n] = s - 1; } }
    if (game.player.stam < 12 && bot.hold.block) { bot.hold.block = 0; F.held.delete('block'); } // (a guard with no stamina breaks)
    if (game.state !== bot.lastState) { bot.log.push(game.state); bot.lastState = game.state; }
    if (game.hud.menuState) { bot.hold = {}; if (game.state === 'choice' && bot.pickLight && game.hud.menuState.index !== bot.pickLight) press('right'); else if (game.state === 'win' || game.state === 'choice') press('confirm'); else if (game.state === 'shrine') bot.shrine(); return; }
    if (game.state === 'dialog') { bot.hold = {}; press('confirm'); return; }
    if (game.state !== 'play') return;
    // (for the report: how big the army is as each rival's duel begins)
    bot.duelArmy ||= {};
    for (const [id, B] of [['morrow', game.boss], ['quill', game.quill], ['third', game.third], ['alma', game.keeper]]) if (B?.state === 'duel' && bot.duelArmy[id] === undefined) bot.duelArmy[id] = game.friends.length;
    let L = plan[bot.leg];
    if (!L) return;
    // (faded on the way up, or out by the door: in at the spire's door again)
    if (L.region === 'spire' && !inTower(P.x)) L = { ...L, region: 'hub', home: L.hub, to: L.door, use: true, floor: undefined, shrine: null };
    // after fading you come back at the last shrine you rested at: the way counts from there
    if ((game.save.faded || 0) !== (bot.fadedSeen ?? (bot.fadedSeen = game.save.faded || 0))) { bot.fadedSeen = game.save.faded || 0; bot.regions = new Set(); bot.legFaded = true; bot.fromReg = null; }
    bot.regions.add(FL.regionAt(P.x, P.z));
    if (bot.legFaded && !bot.fromReg) bot.fromReg = FL.regionAt(P.x, P.z); // (where you came back)
    // the leg is done: on to the next
    if (L.done(game, bot)) {
      bot.legs.push({ name: L.name, t: Math.round(game.time), regions: [...bot.regions].sort().join(), faded: !!bot.legFaded, from: bot.fromReg || null, fades: (game.save.faded || 0) - (bot.legFade0 || 0), hits: (game.hits || 0) - (bot.legHits0 || 0) });
      bot.legFade0 = game.save.faded || 0; bot.legHits0 = game.hits || 0;
      bot.legFaded = false;
      bot.regions = new Set([FL.regionAt(P.x, P.z)]);
      bot.leg++; bot.best = Infinity; bot.bestT = bot.t;
      return;
    }
    const { f, r } = game.camBasis();
    const dirOf = (dx, dz) => { const l = Math.hypot(dx, dz) || 1; return { x: (dx * r.x + dz * r.z) / l, y: (dx * f.x + dz * f.z) / l }; };
    const go = (dx, dz) => { F.move = dirOf(dx, dz); };
    const roll = (dx, dz) => { bot.hold = {}; F.held.clear(); press('dodge', dirOf(dx, dz)); bot.rolls = (bot.rolls || 0) + 1; };
    // light the leg's shrine, then rest at it once (lighting no longer heals: resting does, and wakes the foes again);
    // hurt with no flask left, back to a fire for another rest: the region's shrine once rested at, else the hub's
    const inside = inTower(P.x); // (inside the Soulspire there is one fire, by the gallery: no going back in between)
    const worn = !inside && P.hp < 55 && P.flasks === 0 && !(bot.t < bot.noBack);
    const home = bot.rested[L.region] ? { id: L.region, to: L.home } : { id: 'landing', to: L.hub };
    for (const s of game.world.shrines) {
      const mine = L.shrine === s.id && !bot.rested[s.id], back = worn && home.id === s.id;
      if ((!mine && !back) || Math.hypot(P.x - s.x, P.z - s.z) >= 2.2) continue;
      if (!s.lit) { press('use'); return; }
      if (!P.rest) { if (mine) bot.rested[s.id] = true; bot.atFire = false; press('use'); return; }
    }
    // by the fire: the shrine's menu once a rest (grow stronger, put on what was found)
    if (P.rest && P.rest.t > 0.5 && !bot.atFire) { bot.atFire = true; bot.menuPresses = 0; press('use'); return; }
    if (P.rest && P.rest.t < 1.2) return; // sit by the fire a moment
    // the thing to use at the end of the leg (a lever, a tree, a ladder; a well or an altar comes below)
    if (L.use && !L.site && Math.hypot(P.x - L.to[0], P.z - L.to[1]) < 1.4 && game.nearUse()) { press('use'); return; }
    const busy = P.atk || P.cast || P.roll > 0 || P.down > 0 || P.getUp > 0 || P.stun > 0 || P.drink;
    // the nearest foe close enough to matter
    // (one that would not come to grief after a long while is let be)
    let foe = null, fd = Infinity;
    for (const e of game.targets()) {
      const ig = bot.ignore.get(e);
      if (ig && ig > bot.t) continue;
      const d = Math.hypot(e.x - P.x, e.z - P.z);
      if (d < fd) { fd = d; foe = e; }
    }
    // ---- dangers first ----
    // warning circles: step out (roll if deep inside)
    let inRing = false;
    for (const q of game.fx.list) {
      const w = q.warn;
      // a hollow ring: its middle is the safe place
      if (w?.inner && Math.hypot(P.x - w.x, P.z - w.z) < w.r + 0.8) {
        const wd = Math.hypot(P.x - w.x, P.z - w.z);
        if (wd < w.inner - 0.6) { inRing = true; continue; }
        if (wd - w.inner < w.r - wd + 2) { if (wd - w.inner + 0.5 > (q.life - q.t) * 4 && P.stam > 25 && !busy) roll(w.x - P.x, w.z - P.z); else go(w.x - P.x, w.z - P.z); return; }
      }
      if (w && Math.hypot(P.x - w.x, P.z - w.z) < w.r + 0.8) {
        if (P.stam > 25 && Math.hypot(P.x - w.x, P.z - w.z) < w.r && q.t > q.life * 0.45 && !busy) { roll(P.x - w.x || 1, P.z - w.z); return; }
        go(P.x - w.x || 1, P.z - w.z); return;
      }
      // a rival's charge strip or a wave strip: step sideways out of it
      const L = q.line;
      if (L) {
        const fx = Math.sin(L.yaw), fz = Math.cos(L.yaw), rx = P.x - L.x, rz = P.z - L.z;
        const along = rx * fx + rz * fz, side = rx * fz - rz * fx;
        if (along > -1 && along < L.len + 1 && Math.abs(side) < L.w / 2 + 1) {
          const s = side >= 0 ? 1 : -1;
          if (q.t > q.life * 0.6 && P.stam > 25 && !busy) { roll(fz * s, -fx * s); return; }
          go(fz * s, -fx * s); return;
        }
      }
    }
    // the third rival's amber holds the feet: out of it (a roll when there is stamina for it), away from its middle
    const T3 = game.third;
    if (T3?.pools.length && game.stickyAt(P.x, P.z) < 1 && !busy) {
      const p = T3.pools.find((q) => Math.hypot(P.x - q.x, P.z - q.z) < q.r);
      if (p) { if (P.stam > 45 && !threatNow()) { roll(P.x - p.x || 1, P.z - p.z); return; } go(P.x - p.x || 1, P.z - p.z); return; }
    }
    // her swarms: swat one coming close in front with the staff; one from behind, roll away from
    for (const s of T3?.swarms || []) {
      const dx = s.x - P.x, dz = s.z - P.z, d = Math.hypot(dx, dz);
      if (d > 3.1) continue;
      const front = (dx * Math.sin(P.face) + dz * Math.cos(P.face)) / (d || 1) > 0.1;
      if (!busy && front && P.stam > 14) { bot.hold = {}; press('light'); return; }
      if (!busy && !front && d < 2.2 && P.stam > 12) { roll(-dx, -dz); return; }
    }
    // shots coming at the wizard: blocked from the front while stamina lasts, else rolled from (sideways)
    let incoming = 0, shotDir = null;
    for (const s of game.shots) {
      if (s.from === 'player') continue;
      const rx = P.x - s.x, rz = P.z - s.z, v = Math.hypot(s.vx, s.vz) || 1, along = (rx * s.vx + rz * s.vz) / v, side = Math.abs(rx * s.vz - rz * s.vx) / v;
      if (along > 0 && along < 4.5 && side < 1.0) { incoming++; shotDir = { x: s.vx / v, z: s.vz / v }; }
    }
    if (incoming && !P.atk && !(P.roll > 0)) {
      // (the guard only covers the front: a shot from the side or behind is rolled from, too)
      const front = -(shotDir.x * Math.sin(P.face) + shotDir.z * Math.cos(P.face)) > 0.45;
      if ((P.stam < 30 || !front) && P.stam > 12) { const s = (bot.side = -(bot.side || 1)); roll(-shotDir.z * s, shotDir.x * s); return; }
      if (P.stam < 15) { const s = bot.side || 1; go(-shotDir.z * s, shotDir.x * s); return; } // (no stamina to guard with: step out of its way)
      holdFor('block', 6); F.held.add('block'); return;
    }
    // blows coming: gold ones are parried (or blocked), red ones rolled away from
    const threat = bot.threat(P);
    if (threat) {
      const { e, t, mv, d } = threat;
      const away = { x: P.x - e.x || 0.1, z: P.z - e.z };
      if (mv.leap || !mv.parry || mv.ring) {
        // red (or all round): roll out, away and to the side, just before it lands
        if (t < 0.3 && P.stam > 8 && !P.atk) { const s = (bot.side = -(bot.side || 1)); roll(away.x + away.z * 0.6 * s, away.z - away.x * 0.6 * s); return; }
        if (!P.atk) { go(away.x, away.z); return; }
      } else if (!P.atk) {
        // gold: raise the guard just before it lands (a parry, mostly); some of the time, early (a block)
        const lucky = threat.luck;
        if (lucky ? t < 0.13 : t < 0.45) { if (P.stam > 15 || lucky) { holdFor('block', 8); F.held.add('block'); return; } roll(away.x, away.z); return; }
        if (P.block && !lucky) { F.held.add('block'); return; }
        if (d > 2.2) { go(away.x, away.z); return; }
        return; // wait for it
      }
    }
    // a parry or a broken poise opens a riposte; an unaware foe's back, a backstab
    if (!busy && game.findCrit()) { bot.hold = {}; press('light'); return; }
    if (bot.hold.block > 0) return; // (holding the guard a moment after a blow)
    if (inRing && !(foe && fd < 2.2)) return; // (in the safe middle of a hollow ring: stay until it bursts)
    // a sip from the flask when it is safe: nothing flying this way, no rival about to cast (a blow mid-sip spills it)
    const calm = !game.shots.some((s) => s.from !== 'player' && Math.hypot(s.x - P.x, s.z - P.z) < 9)
      && ![game.boss, game.quill, game.third, game.echo, game.keeper].some((B) => B && B.state === 'duel' && !B.away && (['feathers', 'mirror', 'shoot', 'volley', 'melee', 'press', 'lob', 'swarm', 'burst'].includes(B.mode) || (B.mode === 'duel' && B.cool < 0.8)))
      && !(game.third?.swarms.length);
    if (P.hp < 45 && P.flasks > 0 && !P.drink && !busy && (calm || P.hp < 20) && (!foe || fd > 5 || foe.state === 'stagger' || P.hp < 25)) { press('flask'); return; }
    // ---- the army ----
    // kneeling at a well or an altar: keep at it (the guard above only pauses it); the army deals with what comes
    // (the last creature at the altar fell: up, and call another)
    if (P.ritual?.kind === 'altar' && !game.altarCreature(P.ritual.site) && bot.wantKind() && !game.summonBlock(bot.wantKind())) { press('summon'); return; }
    // (the altar's guards are at you: up, beat them, and kneel again; each wave comes once)
    if (P.ritual?.kind === 'altar' && foe && fd < 13) { press('light'); return; }
    if (P.ritual) return;
    // calling a creature: keep the button held until it comes (the dangers above may roll out of it)
    if (P.channel || bot.hold.summon > 0) { if (!P.channel && bot.hold.summon < 30) { bot.hold.summon = 0; bot.sumRest = bot.t + 0.5; } return; }
    const army = game.friends, fight = foe && fd < 15 && game.engaged(foe), o = game.save.order;
    if (inside && bot.inTower(L, go, roll, busy, foe, fd)) return;
    if (army.length && !(inside && o === 'hold') && bot.t - (bot.orderT ?? -9) > 2) {
      // (fall back, a long press of follow, when going back to a fire hurt; attack in a fight; follow on the way)
      if (worn && !fight && o !== 'back') { bot.orderT = bot.t; holdFor('orderFollow', 22); return; }
      if (fight && o !== 'attack') { bot.orderT = bot.t; press('orderAttack'); return; }
      if (!worn && !fight && o !== 'follow' && (!foe || fd > 18)) { bot.orderT = bot.t; press('orderFollow'); return; }
    }
    // (souls go to levels too: outside a duel, an army of two or more is only filled from what is left over after the
    // next level's price)
    const want = bot.wantKind(), duel = [game.boss, game.quill, game.third, game.keeper].some((B) => B?.state === 'duel');
    const spare = game.save.souls - (duel || army.length < 2 ? 0 : Math.min(game.levelPrice?.() ?? 0, 99));
    if (want && spare >= costOf(want).souls && !busy && !(bot.sumRest > bot.t) && (!foe || (fd > 14 && !fight) || fd > 20) && !game.summonBlock(want)) {
      if (game.pickKind() !== want) { press('summon'); return; } // (a tap: the next kind)
      holdFor('summon', 48); F.held.add('summon'); return;
    }
    // a well or an altar at the end of the leg: start the ritual once no foe is close
    if (L.site && Math.hypot(P.x - L.to[0], P.z - L.to[1]) < 2.2 && (!foe || fd > 8) && !busy && game.nearUse()) { press('use'); return; }
    if (foe && fd < 15) {
      bot.bestT = bot.t; // (fighting is not being stuck)
      // a fight that goes nowhere (a foe out of reach on a ledge): after 25 s without hurting it, let it be a while
      if (bot.fightWith !== foe) { bot.fightWith = foe; bot.fightT = bot.t; bot.fightHp = foe.hp; }
      if (foe.hp < bot.fightHp) { bot.fightHp = foe.hp; bot.fightT = bot.t; }
      if (!foe.boss && bot.t - bot.fightT > 25) { bot.ignore.set(foe, bot.t + 40); bot.fightWith = null; if (P.lock) press('lock'); return; }
      // lock on (every other step, so a lock that finds nothing does not stall), then fight what is locked
      if (!P.lock && (bot.lockTry = (bot.lockTry || 0) + 1) % 2) { press('lock'); return; }
      if (P.lock) {
        // locked on to one much farther than the nearest: switch (at most every 1.5 s)
        const ld = Math.hypot(P.lock.x - P.x, P.lock.z - P.z);
        if ((ld > fd + 4 || (bot.ignore.get(P.lock) ?? 0) > bot.t) && bot.t - (bot.relock ?? -9) > 1.5) { bot.relock = bot.t; press('lock'); return; }
        // a small foe close by while a rival is locked: flick the lock over to it (it would hit from the side)
        if (P.lock.boss && (fd < 5 || (ld > 6 && fd < 9)) && !foe.boss && bot.t - (bot.relock ?? -9) > 1.5) {
          bot.relock = bot.t;
          const { f: cf, r: cr } = game.camBasis(), ang = (e) => Math.atan2((e.x - P.x) * cr.x + (e.z - P.z) * cr.z, (e.x - P.x) * cf.x + (e.z - P.z) * cf.z);
          F.flick = Math.sign(ang(foe) - ang(P.lock)) || 1; return;
        }
        foe = P.lock; fd = ld;
      }
      return bot.fight(foe, fd, go, roll, busy);
    }
    if (P.lock) { press('lock'); return; }
    // souls on the ground close by: walk over them (a soul it cannot get to in 6 s is let be)
    let soul = null, sd = 10;
    for (const q of game.souls) {
      if (q.state !== 'ground' || (bot.ignore.get(q) ?? 0) > bot.t) continue;
      const d = Math.hypot(q.x - P.x, q.z - P.z);
      if (d < sd) { sd = d; soul = q; }
    }
    if (soul && !worn) {
      if (bot.soul !== soul) { bot.soul = soul; bot.soulT = bot.t; }
      if (bot.t - bot.soulT > 6) bot.ignore.set(soul, bot.t + 600);
      else { go(soul.x - P.x, soul.z - P.z); return; }
    }
    if (inside) { bot.climb(L, go); return; }
    // on along the leg (or back to the fire): down the slope of walking distance to its goal
    const goal = worn ? home.to : L.to;
    const fl = fieldTo(goal);
    const here = fl.at(P.x, P.z, 2);
    if (bot.goalKey !== goal.join()) { bot.goalKey = goal.join(); bot.best = Infinity; bot.bestT = bot.t; }
    if (here < bot.best - 0.5) { bot.best = here; bot.bestT = bot.t; }
    if (bot.t - (bot.bestT ?? bot.t) > 5) { // no nearer for a while: a little shake to come free (and, going back, give up on that a while)
      bot.bestT = bot.t; bot.unstick = bot.t + 0.6; bot.unstickA = Math.random() * Math.PI * 2; bot.stuck = (bot.stuck || 0) + 1;
      if (worn) bot.noBack = bot.t + 90;
    }
    if (bot.unstick > bot.t) { go(Math.sin(bot.unstickA), Math.cos(bot.unstickA)); return; }
    // off the walkable map's safe ground (a fight or a soul took it into a nook the flood does not reach): back the way
    // it came, to where the flood last reached
    bot.trail ||= [];
    if (Number.isFinite(here)) { const q = bot.trail[bot.trail.length - 1]; if (!q || Math.hypot(q[0] - P.x, q[1] - P.z) > 1) { bot.trail.push([P.x, P.z]); if (bot.trail.length > 40) bot.trail.shift(); } }
    else if (bot.trail.length) {
      const q = bot.trail[bot.trail.length - 1];
      if (Math.hypot(q[0] - P.x, q[1] - P.z) < 0.5 && bot.trail.length > 1) bot.trail.pop();
      go(q[0] - P.x, q[1] - P.z); bot.offMap = (bot.offMap || 0) + 1; return;
    }
    if (here < 1.2) { go(goal[0] - P.x, goal[1] - P.z); return; }
    const nx = fl.ahead(P.x, P.z);
    if (nx) go(nx[0] - P.x, nx[1] - P.z); else go(goal[0] - P.x, goal[1] - P.z);
    // sprint on the way (the roll button held a good while: let go quickly, it would roll)
    if (P.stam > 60 && !P.sprint && here > 8) holdFor('dodge', 12);
  };

  /** Inside the Soulspire: on towards the leg's floor (by the halls' doors and the stairs round the outside), then to
   * the leg's spot on it. */
  bot.climb = (L, go) => {
    const P = game.player, f = floorAt(P.x), i = L.floor ?? f.i;
    const to = (p) => go(p.x - P.x, p.z - P.z);
    // stuck for a while: a little shake
    const here = `${Math.round(P.x / 2)},${Math.round(P.z / 2)}`;
    if (here !== bot.towerHere) { bot.towerHere = here; bot.towerT = bot.t; }
    if (bot.t - bot.towerT > 5 && f.i < i) { bot.towerT = bot.t; bot.unstick = bot.t + 0.5; bot.unstickA = Math.random() * 6.28; bot.stuck = (bot.stuck || 0) + 1; }
    if (bot.unstick > bot.t) { go(Math.sin(bot.unstickA), Math.cos(bot.unstickA)); return; }
    if (f.i >= i) { go(L.to[0] - P.x, L.to[1] - P.z); return; }
    const dx = P.x - f.cx, dz = P.z - f.cz, r = Math.hypot(dx, dz), a = Math.atan2(dx, dz), part = towerAt(P.x, P.z).part;
    if (part === 'hall' && r < 12.6) {
      // to the door (first to in front of it), out of it
      const off = Math.abs(Math.atan2(Math.sin(a - f.out), Math.cos(a - f.out)));
      to(towerAtPolar(f, f.out, r > 7.5 && off < 0.16 ? 13.9 : 8.2));
      return;
    }
    let up = (a - f.out) % (Math.PI * 2); if (up < -0.6) up += Math.PI * 2;
    if (up > STAIR.sweep - 0.1) { to(towerAtPolar(f, f.out + STAIR.sweep, 10.2)); return; }
    to(towerAtPolar(f, f.out + Math.min(STAIR.sweep, up + 0.22), STAIR.r));
  };
  /** The halls' own rules: the amber hall's scales (an army on hold on one, you on the other). True: it acted. */
  bot.inTower = (L, go, roll, busy, foe, fd) => {
    const P = game.player, f = floorAt(P.x), S = game.save.spire, army = game.friends;
    const near = (p, d) => Math.hypot(P.x - p.x, P.z - p.z) < d;
    if (f.id === 'amber' && S.stage < 2 && towerAt(P.x, P.z).part === 'hall') {
      if (!army.length) {
        if (game.springNeeded()) { const s = game.world.tower.spring; if (near(s, 1.9)) press('use'); else go(s.x - P.x, s.z - P.z); return true; }
        return false; // (the rules below call one)
      }
      if (game.save.order !== 'hold') {
        if (near(SCALES[0], 0.7)) press('orderHold'); else go(SCALES[0].x - P.x, SCALES[0].z - P.z);
        return true;
      }
      const c = army.find((q) => Math.hypot(q.x - SCALES[0].x, q.z - SCALES[0].z) < SCALES[0].r);
      if (!c && near(SCALES[0], 3)) return true; // (waiting for them to come to it)
      if (!near(SCALES[1], 0.7)) go(SCALES[1].x - P.x, SCALES[1].z - P.z);
      return true;
    }
    if (f.id === 'crown' && game.keeper?.state === 'duel') return bot.keeperFight(go, roll, busy, foe, fd);
    if (game.save.order === 'hold' && f.id !== 'crown') { press('orderFollow'); return true; }
    return false;
  };

  /** The keeper at the top. The duels: as with any rival (in the ring of light, only her). The three lamps: the army
   * on hold at one, itself at the others in turn; lamplings close by are fought off; a red circle on the army: fall
   * back. When she falls, everyone at her. Souls that lie about are turned into creatures when nobody is near. */
  bot.keeperFight = (go, roll, busy, foe, fd) => {
    const P = game.player, K = game.keeper, army = game.friends, o = game.save.order, dist = (q) => Math.hypot(q.x - P.x, q.z - P.z), kd = dist(K);
    const order = (id) => { if (o === id || !army.length || bot.t - (bot.orderT ?? -9) < 0.8) return false; bot.orderT = bot.t; if (id === 'back') holdFor('orderFollow', 22); else press({ hold: 'orderHold', attack: 'orderAttack', follow: 'orderFollow' }[id]); return true; };
    if (busy && !P.atk) return true;
    // a creature called while there is room to (between the parts, or with nobody close)
    const want = bot.wantKind(), calm = K.pace > 0.8 || (K.phase === 2 && K.mode === 'lamp' && (!foe || fd > 7)) || (K.sealed && !game.inRing(P));
    if (want && calm && !busy && !(bot.sumRest > bot.t) && game.save.souls >= costOf(want).souls && !game.summonBlock(want)) {
      if (game.pickKind() !== want) { press('summon'); return true; }
      holdFor('summon', 48); I.fake.held.add('summon'); return true;
    }
    if (K.pace > 0) { // souls on the ground meanwhile
      const s = game.souls.filter((q) => q.state === 'ground').sort((a, b) => dist(a) - dist(b))[0];
      if (s) go(s.x - P.x, s.z - P.z);
      return true;
    }
    if (K.phase !== 2 || K.mode === 'fallen') {
      if (order('attack')) return true;
      if (foe && !foe.boss && fd < 3 && !(K.phase === 3 && K.sealed)) { bot.fight(foe, fd, go, roll, busy); return true; }
      bot.fight(K, kd, go, roll, busy);
      return true;
    }
    // ---- the lamps ----
    const lamps = Object.values(game.world.tower.lamps), out = (l) => !l.lit;
    const q = game.fx.list.find((e) => e.warn && e.warn.r > 3 && army.some((c) => Math.hypot(c.x - e.warn.x, c.z - e.warn.z) < e.warn.r));
    if (q && q.life - q.t < 1.9) { if (order('back')) { bot.armyLamp = null; } }
    if (foe && fd < 3.2) { bot.fight(foe, fd, go, roll, busy); return true; }
    const spot = (l) => { const dx = -Math.sin(l.a), dz = -Math.cos(l.a); return { x: l.x + dx * 1.3, z: l.z + dz * 1.3 }; }; // (in its ring, on the floor's side of it)
    if (army.length && !(q && o === 'back')) {
      if (o !== 'hold') {
        bot.armyLamp ||= lamps.slice().sort((a, b) => dist(a) - dist(b))[0];
        const s = spot(bot.armyLamp);
        if (dist(s) < 0.6) order('hold'); else go(s.x - P.x, s.z - P.z);
        return true;
      }
    } else bot.armyLamp = null;
    // the lamp that is lit (nearest first); all but one's own dark: wait in the ring for the last
    const mine = lamps.filter((l) => l !== bot.armyLamp), lit = mine.filter((l) => !out(l)).sort((a, b) => dist(a) - dist(b)), l = lit[0] || mine.sort((a, b) => a.dark - b.dark)[0];
    const s = spot(l);
    if (dist(s) > 0.5) { go(s.x - P.x, s.z - P.z); if (dist(s) > 5 && P.stam > 30 && !P.sprint) holdFor('dodge', 12); }
    return true;
  };

  /** The shrine's menu, through the menu's own keys (down, up, confirm): a point at a time in the stats while the
   * souls last (Vigor and Might first), then the staff and the rings it likes best of what it has. */
  // (a player who mixes both: health and the staff first, and Spirit for a bigger army)
  const STATS = ['vigor', 'endurance', 'might', 'spirit'], WEIGHT = { vigor: 3, endurance: 1, might: 2, spirit: 2.5 };
  bot.staffs = ['stone', 'oak']; bot.rings = ['banner', 'guard', 'flask', 'breath', 'soul', 'hush'];
  bot.wantStat = () => {
    const s = game.save;
    if (!(s.souls >= game.levelPrice())) return null;
    const open = STATS.filter((k) => s.stats[k] < 10);
    return open.sort((a, b) => s.stats[a] / WEIGHT[a] - s.stats[b] / WEIGHT[b])[0] || null;
  };
  bot.wantGear = () => {
    const s = game.save, staff = bot.staffs.find((id) => s.gear.includes(id)) || s.staff;
    if (s.staff !== staff) return { slot: 'staff', id: staff };
    const want = bot.rings.filter((id) => s.gear.includes(id)).slice(0, 2), missing = want.filter((id) => !s.rings.includes(id));
    if (!missing.length) return null;
    return { slot: [0, 1].find((i) => !s.rings[i] || !want.includes(s.rings[i])), id: missing[0] };
  };
  bot.shrine = () => {
    const m = game.hud.menuState;
    if ((bot.menuPresses = (bot.menuPresses || 0) + 1) > 300) { press('back'); return; } // (never stuck in a menu)
    const goTo = (i) => { if (m.index !== i) press(m.index < i ? 'down' : 'up'); else { press('confirm'); if (m.kind === 'level' && i < 4) bot.levels = (bot.levels || 0) + 1; } };
    const stat = bot.wantStat(), gear = bot.wantGear();
    if (m.kind === 'shrine') return goTo(stat ? 0 : gear ? 1 : 2);
    if (m.kind === 'level') return goTo(stat ? STATS.indexOf(stat) : 4);
    if (m.kind === 'gear') return goTo(gear ? (gear.slot === 'staff' ? 0 : gear.slot + 1) : 3);
    if (m.kind === 'pick') { const i = gear && gear.slot === m.slot ? m.ids.indexOf(gear.id) : -1; return goTo(i >= 0 ? i : m.items.length - 1); }
    press('back');
  };

  /** The blow coming soonest at the wizard: { e, t (s until it lands), mv, d }. */
  bot.threat = (P) => {
    let best = null;
    const near = (e, mv, d) => (mv.ring ? d < mv.ring + 1.2 : mv.leap ? true : d < (mv.reach || 2) + 1.3);
    for (const e of game.foes) {
      if (!e.alive || !e.mv || e.aimAt?.who !== P) continue;
      const d = Math.hypot(e.x - P.x, e.z - P.z);
      let t = null;
      if (e.state === 'wind' && !e.mv.shot) t = e.t + (e.mv.leap ? 0.38 : 0);
      else if (e.state === 'leap') t = e.leap.dur - e.leap.t;
      if (t === null || !near(e, e.mv, d)) continue;
      if (!best || t < best.t) best = { e, t, mv: e.mv, d };
    }
    for (const B of [game.boss, game.quill, game.third, game.echo, game.keeper]) {
      if (!B || B.state !== 'duel' || B.mode !== 'melee' || !B.mv) continue;
      const d = Math.hypot(B.x - P.x, B.z - P.z);
      if (near(B, B.mv, d) && (!best || B.mt < best.t)) best = { e: B, t: B.mt, mv: B.mv, d };
    }
    // will it try to parry this one, or block it? (decided once per wind-up: keyed by when it lands)
    if (best) {
      const k = best.e, key = Math.round((game.time + best.t) * 5);
      if (k.botKey !== key && Math.abs((k.botKey ?? -99) - key) > 1) { k.botKey = key; k.botLuck = Math.random() < bot.parryLuck; }
      best.luck = k.botLuck;
    }
    return best;
  };

  /** Fight one foe (or a rival): close in, strike in its openings, mind the stamina. */
  bot.fight = (foe, fd, go, roll, busy) => {
    const P = game.player, F = I.fake, dx = foe.x - P.x, dz = foe.z - P.z, reach = 1.5 + foe.def.r;
    const open = foe.boss ? ['after', 'stagger', 'duel', 'volley', 'slam', 'charge', 'feathers', 'moon', 'mirror', 'shoot', 'lob', 'swarm', 'burst', 'harden', 'lights', 'beam', 'gather', 'fallen'].includes(foe.mode) : ['rest', 'stagger', 'flinch', 'chase', 'idle', 'home'].includes(foe.state) || (foe.state === 'wind' && foe.mv?.shot);
    // spells: when the foe is far (a bolt), or a burst when it is close and magic is plenty
    const g = game.god, sp0 = g.spells[0], sp1 = g.spells[1];
    if (!busy && P.mana >= sp1.mana + 20 && fd < (sp1.kind === 'ring' ? sp1.radius - 0.5 : sp1.radius - 1.5) && (foe.def.shield ? !(foe.guardOff > 0) : foe.boss)) { press('cast2'); return; }
    if (!busy && P.mana >= sp0.mana + 30 && fd > 6 && fd < 15) { press('cast1'); return; }
    // a rival about to loose (or loosing) feathers or bolts: guard up (from the front), no blow now
    if (foe.boss && ((['feathers', 'mirror'].includes(foe.mode) && foe.t < 0.55 && foe.spell?.kind !== 'ring' && foe.spell?.kind !== 'wave') || (foe.mode === 'shoot' && foe.burst > 0) || (foe.mode === 'volley'))) {
      // (from afar: keep closing in, and let the shot rules above block or roll what comes)
      if (fd < 5) { if (!busy && P.stam > 20) { holdFor('block', 4); F.held.add('block'); } return; }
      if (!busy) go(dx, dz);
      return;
    }
    // out of stamina: back off and let it come back
    if (P.stam < 22 && !P.atk) { go(-dx, -dz); return; }
    // the Stonewarden's shield, Morrow's raised guard: a charged heavy blow breaks it; else go round the shield
    const shielded = foe.def.shield ? !(foe.guardOff > 0) && Math.cos(foe.face - Math.atan2(-dx, -dz)) > 0.3 : foe.mode === 'guard' || foe.shell > 0;
    if (shielded) {
      if (fd < reach + 0.4 && !busy && P.stam > 30) { holdFor('heavy', 14); F.held.add('heavy'); return; }
      if (!busy) go(dx, dz);
      return;
    }
    if (fd > reach) {
      // close in (sprinting from afar: a running attack when it arrives)
      if (!busy) { go(dx, dz); if (fd > 6 && P.stam > 50 && !P.sprint) holdFor('dodge', 12); }
      return;
    }
    if (!open || busy && !P.atk) return;
    // in reach and open: a light chain (a heavy blow on a staggered big foe is wasted: riposte instead)
    if (!P.atk || P.atk.t > 0.25) {
      if (bot.useHeavy(foe)) { holdFor('heavy', 6); F.held.add('heavy'); return; }
      if (!(P.atk && P.buf) && (bot.lt = !bot.lt)) F.held.add('light'); // (a press each other step)
    }
  };
  /** A heavy blow now and then on big foes and rivals (to break their poise). */
  bot.useHeavy = (foe) => (foe.boss || foe.kind === 'warden') && Math.random() < 0.08 && game.player.stam > 45;

  /** The kind of creature to call next (the first of WANT the army lacks), or null. */
  bot.wantKind = () => {
    const list = GOD_ARMY[game.save.god] || GOD_ARMY.hearth, have = {};
    if (game.friends.length >= game.armyCap()) return null;
    for (const c of game.friends) have[c.kind] = (have[c.kind] || 0) + 1;
    for (const i of WANT) { const k = list[i]; if (have[k]) have[k]--; else return k; }
    return null;
  };

  bot.run = (s, dt = 1 / 30) => { for (let k = 0; k < s / dt; k++) { bot.tick(); game.step(dt); } };
  return bot;
}

/** The plan for a play-through: the hub's well first (claimed), then the regions in the order given (ruins: Morrow,
 * library: Quill, terraces: Tansy), each one a walk from the hub's shrine to the region's shrine (light it, rest
 * once), into the rival's arena until the rival yields, to the rival's altar (the ritual: the rival banished, a seal
 * broken), to the region's shortcut (opened from its far side), and back through it to the hub's shrine; one piece
 * of gear off the way in each region. At the end, with all three seals broken, into the spire (the ending). */
const GEAR_LEG = { ruins: { id: 'guard', before: 'shrine' }, library: { id: 'well', before: 'shortcut' }, terraces: { id: 'flask', before: 'shrine' } };
export function playPlan(order, L, W) {
  const seat = (id) => { const s = W.shrineSeat(L.SHRINES.find((q) => q.id === id), 2.0); return [s.x, s.z]; };
  const near = (g, [x, z], r) => Math.hypot(g.player.x - x, g.player.z - z) < r;
  // a spot beside a site (a well, an altar), a little towards where you come from (the site itself may be solid)
  const beside = (s, from, k = 1.2) => { const dx = from.x - s.x, dz = from.z - s.z, l = Math.hypot(dx, dz) || 1; return [s.x + (dx / l) * k, s.z + (dz / l) * k]; };
  const hubWell = L.WELLS.find((w) => w.id === 'hub-well');
  // first the hub's well (claimed: more magic back), then each region
  const legs = [{ region: 'hub', home: seat('landing'), hub: seat('landing'), name: 'hub: well', to: beside(hubWell, { x: 0, z: 40 }), use: true, site: true, done: (g) => g.save.wells?.['hub-well'] === 'me' }];
  for (const reg of order) {
    const sc = L.SHORTCUTS.find((s) => s.region === reg);
    const rival = reg === 'ruins' ? { id: 'morrow', from: L.ARENA, to: [L.ARENA.x, L.ARENA.z], done: (g) => g.save.beaten && g.boss.state === 'yielded' }
      : reg === 'library' ? { id: 'quill', from: L.READ, to: [L.READ.x, L.READ.z], done: (g) => g.save.quill && g.quill.state === 'yielded' }
        : { id: 'third', from: L.SUMMIT, to: [L.SUMMIT.x, L.SUMMIT.z], done: (g) => g.save.third && g.third.state === 'yielded' };
    const at = { region: reg, home: seat(reg), hub: seat('landing') }; // (where it goes back to rest when worn)
    // one piece of gear off the way in each region (the ruins' wall end, the library's scriptorium on the way back,
    // the terraces' lookout on the way up), taken like a lever
    const gw = GEAR_LEG[reg], sp = L.GEAR_SPOTS?.find((q) => q.id === gw.id);
    const gearLeg = sp && { ...at, name: `${reg}: gear`, to: [sp.x, sp.z], use: true, done: (g) => g.save.gear.includes(gw.id) };
    const regLegs = [
      { ...at, name: `${reg}: shrine`, to: seat(reg), shrine: reg, done: (g, b) => !!b.rested[reg] && !g.player.rest },
      { ...at, name: `${reg}: rival`, to: rival.to, done: rival.done },
      // the rival yielded and waits at their altar: undo it there (with a creature at hand)
      ...(rival.id ? [{ ...at, name: `${reg}: altar`, to: beside(L.ALTARS.find((a) => a.rival === rival.id), rival.from), use: true, site: true, done: (g) => g.save.altars?.[rival.id] === 'banished' }] : []),
      { ...at, name: `${reg}: shortcut`, to: [sc.use.x, sc.use.z], use: true, done: (g) => !!g.save.open[sc.id] },
      { ...at, name: `${reg}: hub`, to: seat('landing'), done: (g) => near(g, seat('landing'), 3) },
    ];
    if (gearLeg) regLegs.splice(regLegs.findIndex((l) => l.name === `${reg}: ${gw.before}`), 0, gearLeg);
    legs.push(...regLegs);
  }
  legs.push(...spirePlan(L, W));
  return legs;
}

/** All three seals broken: in at the spire's door, up through the three halls, a rest at the fire near the top (and a
 * look out of its windows), and the keeper at the top, until the ending. */
export function spirePlan(L, W) {
  const seat = (id) => { const s = W.shrineSeat(L.SHRINES.find((q) => q.id === id), 2.0); return [s.x, s.z]; };
  const G = FLOORS[2], C = FLOORS[3], at = { region: 'spire', home: seat('spire'), hub: seat('landing'), door: [L.SPIRE.door.x, L.SPIRE.door.z + 1.6] };
  return [
    { region: 'hub', home: seat('landing'), hub: seat('landing'), name: 'hub: spire', to: [L.SPIRE.door.x, L.SPIRE.door.z + 1.6], use: true, done: (g) => inTower(g.player.x) },
    { ...at, name: 'spire: echo hall', floor: 1, to: [FLOORS[1].cx, 0], done: (g) => floorAt(g.player.x).i >= 1 },
    { ...at, name: 'spire: amber hall', floor: 2, to: [G.cx, 0], done: (g) => floorAt(g.player.x).i >= 2 && g.save.spire.met.quill },
    ...LOOKS.map((l) => ({ ...at, name: `spire: window ${l.id}`, floor: 2, to: [l.x, l.z], use: true, done: (g) => !!g.save.spire.looks[l.id] && g.state === 'play' })),
    { ...at, name: 'spire: shrine', floor: 2, to: seat('spire'), shrine: 'spire', done: (g, b) => !!b.rested.spire && !g.player.rest },
    { ...at, name: 'spire: keeper', floor: 3, to: [C.cx, C.cz], done: (g) => !!g.save.spire.won && g.state === 'play' },
  ];
}
