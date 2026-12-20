// A simple autopilot for the tests, run inside the page. It follows a plan of legs (go to a shrine and light it and
// rest once; go into a rival's arena and fight until the rival yields; go to a shortcut's far side and open it; go
// back to the hub's shrine), finding its way over the connected world with a flood of walking distances from the
// leg's goal (tests/flood.js), and fights what it meets on the way. It plays through the real input (input.fake),
// like a child with a pad.
export function installBot(game, F, plan) {
  const I = game.input;
  I.fake = { held: new Set(), move: { x: 0, y: 0 } };
  let tap = null; // a button pressed for one step
  const bot = { log: [], legs: [], lastState: null, leg: 0, rested: {}, regions: new Set(), ignore: new Map(), best: Infinity, bestT: 0 };
  const press = (n) => { tap = n; };
  const doorsKey = () => game.world.doors.map((d) => (d.closed() ? 1 : 0)).join('') + Object.keys(game.save.open).sort().join();
  let field = null, fieldFor = -1, fieldKey = '';
  const goalOf = (L) => L.to;
  const fieldNow = () => {
    const L = plan[bot.leg], key = doorsKey();
    if (!field || fieldFor !== bot.leg || key !== fieldKey) {
      const [gx, gz] = goalOf(L);
      field = F.flood(F.walkMask(game.world, null, 0.4), gx, gz); // (a safe margin from the edges)
      fieldFor = bot.leg; fieldKey = key;
    }
    return field;
  };
  bot.tick = () => {
    const P = game.player, Fk = I.fake;
    bot.t = (bot.t || 0) + 1 / 30;
    Fk.held.clear(); Fk.move = { x: 0, y: 0 };
    if (tap) { Fk.held.add(tap); tap = null; return; }
    if (game.state !== bot.lastState) { bot.log.push(game.state); bot.lastState = game.state; }
    if (game.hud.menuState) { if (game.state === 'win') press('confirm'); return; }
    if (game.state === 'dialog') { press('confirm'); return; }
    if (game.state !== 'play') return;
    const L = plan[bot.leg];
    if (!L) return;
    // after fading you come back at the last shrine you rested at: the way counts from there
    if ((game.save.faded || 0) !== (bot.fadedSeen ?? (bot.fadedSeen = game.save.faded || 0))) { bot.fadedSeen = game.save.faded || 0; bot.regions = new Set(); bot.legFaded = true; bot.fromReg = null; }
    bot.regions.add(F.regionAt(P.x, P.z));
    if (bot.legFaded && !bot.fromReg) bot.fromReg = F.regionAt(P.x, P.z); // (where you came back)
    // the leg is done: on to the next
    if (L.done(game, bot)) {
      bot.legs.push({ name: L.name, t: Math.round(game.time), regions: [...bot.regions].sort().join(), faded: !!bot.legFaded, from: bot.fromReg || null });
      bot.legFaded = false;
      bot.regions = new Set([F.regionAt(P.x, P.z)]);
      bot.leg++; bot.best = Infinity; bot.bestT = bot.t;
      return;
    }
    const { f, r } = game.camBasis();
    const go = (dx, dz) => { const l = Math.hypot(dx, dz) || 1; Fk.move = { x: (dx * r.x + dz * r.z) / l, y: (dx * f.x + dz * f.z) / l }; };
    // shrines: light the one you are at, and rest at it once
    for (const s of game.world.shrines) {
      if (!L.shrine || L.shrine !== s.id || bot.rested[s.id] || Math.hypot(P.x - s.x, P.z - s.z) >= 2.2) continue;
      if (!s.lit) { press('use'); return; }
      if (!P.rest) { bot.rested[s.id] = true; press('use'); return; }
    }
    if (P.rest && P.rest.t < 1.2) return; // sit by the fire a moment
    // the thing to use at the end of the leg (a lever, a tree, a ladder)
    if (L.use && Math.hypot(P.x - L.to[0], P.z - L.to[1]) < 1.4 && game.nearUse()) { press('use'); return; }
    if (P.hp < 45 && P.flasks > 0 && !P.drink) { press('flask'); return; }
    // the nearest foe close enough to matter (one that would not come to grief after a long while is let be)
    let foe = null, fd = Infinity;
    for (const e of game.targets()) {
      const ig = bot.ignore.get(e);
      if (ig && ig > bot.t) continue;
      const d = Math.hypot(e.x - P.x, e.z - P.z);
      if (d < fd) { fd = d; foe = e; }
    }
    if (foe && fd < 14 && game.friends.length === 0 && game.save.souls >= 3) { press('summon'); return; }
    // step out of a warning circle
    for (const q of game.fx.list) {
      const w = q.warn;
      if (w && Math.hypot(P.x - w.x, P.z - w.z) < w.r + 0.8) {
        go(P.x - w.x || 1, P.z - w.z); if (P.stam > 30 && Math.hypot(P.x - w.x, P.z - w.z) < w.r) Fk.held.add('dodge'); return;
      }
      // the rival's charge strip: step sideways out of it
      const Ln = q.line;
      if (Ln) {
        const fx = Math.sin(Ln.yaw), fz = Math.cos(Ln.yaw), rx = P.x - Ln.x, rz = P.z - Ln.z;
        const along = rx * fx + rz * fz, side = rx * fz - rz * fx;
        if (along > -1 && along < Ln.len + 1 && Math.abs(side) < Ln.w / 2 + 1) {
          const s = side >= 0 ? 1 : -1;
          go(fz * s, -fx * s);
          if (q.t > q.life * 0.6 && P.stam > 30) Fk.held.add('dodge');
          return;
        }
      }
    }
    if (foe && fd < 15) {
      bot.bestT = bot.t; // (fighting is not being stuck)
      // a fight that goes nowhere (a foe out of reach on a ledge): after 25 s without hurting it, let it be a while
      if (bot.fightWith !== foe) { bot.fightWith = foe; bot.fightT = bot.t; bot.fightHp = foe.hp; }
      if (foe.hp < bot.fightHp) { bot.fightHp = foe.hp; bot.fightT = bot.t; }
      if (!foe.boss && bot.t - bot.fightT > 25) { bot.ignore.set(foe, bot.t + 40); bot.fightWith = null; if (P.lock) press('lock'); return; }
      // lock on (every other step, so a lock that finds nothing does not stall), then fight what is locked
      if (!P.lock && (bot.lockTry = (bot.lockTry || 0) + 1) % 2) { press('lock'); return; }
      if (P.lock) {
        const ld = Math.hypot(P.lock.x - P.x, P.lock.z - P.z);
        if ((ld > fd + 4 || (bot.ignore.get(P.lock) ?? 0) > bot.t) && bot.t - (bot.relock ?? -9) > 1.5) { bot.relock = bot.t; press('lock'); return; }
        foe = P.lock; fd = ld;
      }
      const dx = foe.x - P.x, dz = foe.z - P.z;
      // the Stonewarden's shield faces you: go round it, or burst its guard at close range
      if (foe.def.shield && !(foe.guardOff > 0)) {
        const sp = game.god.spells[1], reach = sp.kind === 'ring' ? sp.radius : sp.radius - 1;
        if (fd < reach && P.mana >= sp.mana) { Fk.held.add('cast2'); return; }
        if (foe.state === 'wind' && fd < 4) { go(-dx, -dz); if (P.stam > 30) Fk.held.add('dodge'); return; }
        go(fd > reach - 0.5 ? dx : -dz, fd > reach - 0.5 ? dz : dx);
        return;
      }
      // keep a little distance, sideways in the duel
      if (foe.state === 'wind' && fd < 3.2) { go(-dx, -dz); if (P.stam > 30 && fd < 2.6) Fk.held.add('dodge'); return; }
      if (fd < 5) go(-dx, -dz); else if (foe.boss) go(-dz, dx); else if (fd > 10) go(dx, dz);
      if (fd < 4.5 && P.mana >= game.god.spells[1].mana) Fk.held.add('cast2'); else Fk.held.add('cast1');
      return;
    }
    if (P.lock) { press('lock'); return; }
    // on along the leg: down the slope of walking distance to its goal
    const fl = fieldNow();
    const here = fl.at(P.x, P.z, 2);
    if (here < bot.best - 0.5) { bot.best = here; bot.bestT = bot.t; }
    if (bot.t - (bot.bestT ?? bot.t) > 5) { // no nearer for a while: a little shake to come free
      bot.bestT = bot.t; bot.unstick = bot.t + 0.6; bot.unstickA = Math.random() * Math.PI * 2; bot.stuck = (bot.stuck || 0) + 1;
    }
    if (bot.unstick > bot.t) { go(Math.sin(bot.unstickA), Math.cos(bot.unstickA)); return; }
    if (here < 1.2) { go(L.to[0] - P.x, L.to[1] - P.z); return; }
    const nx = fl.ahead(P.x, P.z);
    if (nx) go(nx[0] - P.x, nx[1] - P.z); else go(L.to[0] - P.x, L.to[1] - P.z);
  };
  bot.run = (s, dt = 1 / 30) => { for (let k = 0; k < s / dt; k++) { bot.tick(); game.step(dt); } };
  return bot;
}

/** The plan for a play-through: the regions in the order given (ruins: Morrow, library: Quill, terraces: the summit), each one a walk from
 * the hub's shrine to the region's shrine (light it, rest once), into the rival's arena until the rival yields, to
 * the region's shortcut (opened from its far side), and back through it to the hub's shrine. */
export function playPlan(order, L, W) {
  const seat = (id) => { const s = W.shrineSeat(L.SHRINES.find((q) => q.id === id), 2.0); return [s.x, s.z]; };
  const near = (g, [x, z], r) => Math.hypot(g.player.x - x, g.player.z - z) < r;
  const legs = [];
  for (const reg of order) {
    const sc = L.SHORTCUTS.find((s) => s.region === reg);
    // (the terraces' rival comes later: for now, up to the summit's stone circle)
    const rival = reg === 'ruins' ? { to: [L.ARENA.x, L.ARENA.z], done: (g) => g.save.beaten && g.boss.state === 'yielded' }
      : reg === 'library' ? { to: [L.READ.x, L.READ.z], done: (g) => g.save.quill && g.quill.state === 'yielded' }
        : { to: [L.SUMMIT.x, L.SUMMIT.z], done: (g) => near(g, [L.SUMMIT.x, L.SUMMIT.z], 2.5) };
    legs.push(
      { name: `${reg}: shrine`, to: seat(reg), shrine: reg, done: (g, b) => !!b.rested[reg] && !g.player.rest },
      { name: `${reg}: rival`, to: rival.to, done: rival.done },
      { name: `${reg}: shortcut`, to: [sc.use.x, sc.use.z], use: true, done: (g) => !!g.save.open[sc.id] },
      { name: `${reg}: hub`, to: seat('landing'), done: (g) => near(g, seat('landing'), 3) },
    );
  }
  return legs;
}
