// A simple autopilot for the tests, run inside the page: walks up the vale, fights what it meets, lights the
// ruins shrine (and rests there once), duels the rival, then goes on through the north gate, lights the library
// shrine (rests once) and duels Quill. It plays through the real input (input.fake), like a child with a pad: it
// fights with the staff (light chains, a heavy blow for shields and guards, ripostes and backstabs when they open),
// raises its guard against gold blows (just in time, to parry, more often than not), rolls away from red ones and
// from volleys, steps out of warning circles and strips, backs off to get its stamina back, and casts when it has
// magic to spare and the foe is far.
export function installBot(game, W) {
  const I = game.input;
  I.fake = { held: new Set(), move: { x: 0, y: 0 } };
  let tap = null; // a button let go, pressed for one step, then let go again (with a move throughout)
  const bot = { log: [], lastState: null, goal: 'ruins', hold: {}, parryLuck: 0.7 };
  const press = (n, move = null) => { tap = { n, move, step: 0 }; };
  /** Hold a button for n steps (a guard, a heavy blow's charge). */
  const holdFor = (n, steps) => { bot.hold[n] = Math.max(bot.hold[n] || 0, steps); };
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
    if (game.hud.menuState) { bot.hold = {}; if (game.state === 'win') press('confirm'); return; }
    if (game.state === 'dialog') { bot.hold = {}; press('confirm'); return; }
    if (game.state !== 'play') return;
    const { f, r } = game.camBasis();
    const dirOf = (dx, dz) => { const l = Math.hypot(dx, dz) || 1; return { x: (dx * r.x + dz * r.z) / l, y: (dx * f.x + dz * f.z) / l }; };
    const go = (dx, dz) => { F.move = dirOf(dx, dz); };
    const roll = (dx, dz) => { bot.hold = {}; F.held.clear(); press('dodge', dirOf(dx, dz)); bot.rolls = (bot.rolls || 0) + 1; };
    const ruins = game.world.shrines.find((s) => s.id === 'ruins'), lib = game.world.shrines.find((s) => s.id === 'library');
    // light the shrine, then rest at it once (lighting no longer heals: resting does, and wakes the foes again)
    bot.rested = bot.rested || {};
    const worn = P.hp < 55 && P.flasks === 0 && !(bot.t < bot.noBack); // hurt with no flask left: back to the fire for a rest
    for (const s of [ruins, lib]) {
      if ((bot.rested[s.id] && !worn) || Math.hypot(P.x - s.x, P.z - s.z) >= 2) continue;
      if (!s.lit) { press('use'); return; }
      if (!P.rest) { bot.rested[s.id] = true; press('use'); return; }
    }
    if (P.rest && P.rest.t < 1.2) return; // sit by the fire a moment
    const busy = P.atk || P.cast || P.roll > 0 || P.down > 0 || P.getUp > 0 || P.stun > 0 || P.drink;
    // the nearest foe close enough to matter
    let foe = null, fd = Infinity;
    for (const e of game.targets()) { const d = Math.hypot(e.x - P.x, e.z - P.z); if (d < fd) { fd = d; foe = e; } }
    // ---- dangers first ----
    // warning circles: step out (roll if deep inside)
    for (const q of game.fx.list) {
      const w = q.warn;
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
    // a sip from the flask when it is safe: nothing flying this way, no rival about to cast (a blow mid-sip spills it)
    const calm = !game.shots.some((s) => s.from !== 'player' && Math.hypot(s.x - P.x, s.z - P.z) < 9)
      && ![game.boss, game.quill].some((B) => B.state === 'duel' && (['feathers', 'mirror', 'shoot', 'volley', 'melee', 'press'].includes(B.mode) || (B.mode === 'duel' && B.cool < 0.8)));
    if (P.hp < 45 && P.flasks > 0 && !P.drink && !busy && (calm || P.hp < 20) && (!foe || fd > 5 || foe.state === 'stagger' || P.hp < 25)) { press('flask'); return; }
    // a friend helps when souls allow
    if (foe && fd < 14 && game.friends.length === 0 && game.save.souls >= 3 && !busy) { press('summon'); return; }
    if (foe && fd < 15) {
      // lock on (every other step, so a lock that finds nothing does not stall), then fight what is locked
      if (!P.lock && (bot.lockTry = (bot.lockTry || 0) + 1) % 2) { press('lock'); return; }
      if (P.lock) {
        // locked on to one much farther than the nearest: switch (at most every 1.5 s)
        const ld = Math.hypot(P.lock.x - P.x, P.lock.z - P.z);
        if (ld > fd + 4 && bot.t - (bot.relock ?? -9) > 1.5) { bot.relock = bot.t; press('lock'); return; }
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
    // walk up the path (to the ruins shrine first, then the ring; then the library shrine and the reading hall)
    const home = lib.lit ? lib : ruins.lit ? ruins : null;
    const target = worn && home ? { x: home.x, z: home.z } : !ruins.lit ? { x: ruins.x, z: ruins.z } : !game.save.beaten ? { x: W.ARENA.x, z: W.ARENA.z }
      : !lib.lit ? { x: lib.x, z: lib.z } : { x: W.READ.x, z: W.READ.z };
    // stuck (a closed gate, a wall): give up going back for a while, and step aside a moment
    if (!bot.pin || Math.hypot(P.x - bot.pin.x, P.z - bot.pin.z) > 2) bot.pin = { x: P.x, z: P.z, t: bot.t };
    else if (bot.t - bot.pin.t > 8) {
      if (worn) bot.noBack = bot.t + 90;
      bot.pin = null; bot.wiggle = { t: bot.t + 1, x: Math.random() - 0.5, z: Math.random() - 0.5 };
    }
    if (bot.wiggle && bot.t < bot.wiggle.t) { go(bot.wiggle.x, bot.wiggle.z); return; }
    const ahead = target.z < P.z ? Math.max(target.z, P.z - 6) : Math.min(target.z, P.z + 6); // (back down the path, too)
    const tx = Math.abs(ahead - target.z) < 0.1 ? target.x : W.pathX(ahead);
    go(tx - P.x, ahead - P.z);
    // sprint on the open path (the roll button held a good while: let go quickly, it would roll)
    if (P.stam > 60 && !P.sprint) holdFor('dodge', 12);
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
    for (const B of [game.boss, game.quill]) {
      if (B.state !== 'duel' || B.mode !== 'melee' || !B.mv) continue;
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
    const open = foe.boss ? ['after', 'stagger', 'duel', 'volley', 'slam', 'charge', 'feathers', 'moon', 'mirror', 'shoot'].includes(foe.mode) : ['rest', 'stagger', 'flinch', 'chase', 'idle', 'home'].includes(foe.state) || (foe.state === 'wind' && foe.mv?.shot);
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
    const shielded = foe.def.shield ? !(foe.guardOff > 0) && Math.cos(foe.face - Math.atan2(-dx, -dz)) > 0.3 : foe.mode === 'guard';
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

  bot.run = (s, dt = 1 / 30) => { for (let k = 0; k < s / dt; k++) { bot.tick(); game.step(dt); } };
  return bot;
}
