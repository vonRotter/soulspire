// A simple autopilot for the tests, run inside the page: walks up the vale, fights what it meets, lights the
// ruins shrine (and rests there once), duels the rival, then goes on through the north gate, lights the library shrine (rests once) and duels Quill. It plays through the real input (input.fake), like a child with a pad.
export function installBot(game, W) {
  const I = game.input;
  I.fake = { held: new Set(), move: { x: 0, y: 0 } };
  let tap = null; // a button pressed for one step
  const bot = { log: [], lastState: null, goal: 'ruins' };
  const press = (n) => { tap = n; };
  bot.tick = () => {
    const P = game.player, F = I.fake;
    bot.t = (bot.t || 0) + 1 / 30;
    F.held.clear(); F.move = { x: 0, y: 0 };
    if (tap) { F.held.add(tap); tap = null; return; }
    if (game.state !== bot.lastState) { bot.log.push(game.state); bot.lastState = game.state; }
    if (game.hud.menuState) { if (game.state === 'win') press('confirm'); return; }
    if (game.state === 'dialog') { press('confirm'); return; }
    if (game.state !== 'play') return;
    const { f, r } = game.camBasis();
    const go = (dx, dz) => { const l = Math.hypot(dx, dz) || 1; F.move = { x: (dx * r.x + dz * r.z) / l, y: (dx * f.x + dz * f.z) / l }; };
    // light the ruins shrine on the way
    const ruins = game.world.shrines.find((s) => s.id === 'ruins'), lib = game.world.shrines.find((s) => s.id === 'library');
    // light the shrine, then rest at it once (lighting no longer heals: resting does, and wakes the foes again)
    bot.rested = bot.rested || {};
    for (const s of [ruins, lib]) {
      if (bot.rested[s.id] || Math.hypot(P.x - s.x, P.z - s.z) >= 2) continue;
      if (!s.lit) { press('use'); return; }
      if (!P.rest) { bot.rested[s.id] = true; press('use'); return; }
    }
    if (P.rest && P.rest.t < 1.2) return; // sit by the fire a moment
    if (P.hp < 45 && P.flasks > 0 && !P.drink) { press('flask'); return; }
    // the nearest foe close enough to matter
    let foe = null, fd = Infinity;
    for (const e of game.targets()) { const d = Math.hypot(e.x - P.x, e.z - P.z); if (d < fd) { fd = d; foe = e; } }
    // a friend helps when souls allow
    if (foe && fd < 14 && game.friends.length === 0 && game.save.souls >= 3) { press('summon'); return; }
    // step out of a warning circle
    for (const q of game.fx.list) {
      const w = q.warn;
      if (w && Math.hypot(P.x - w.x, P.z - w.z) < w.r + 0.8) {
        go(P.x - w.x || 1, P.z - w.z); if (P.stam > 30 && Math.hypot(P.x - w.x, P.z - w.z) < w.r) F.held.add('dodge'); return;
      }
      // the rival's charge strip: step sideways out of it
      const L = q.line;
      if (L) {
        const fx = Math.sin(L.yaw), fz = Math.cos(L.yaw), rx = P.x - L.x, rz = P.z - L.z;
        const along = rx * fx + rz * fz, side = rx * fz - rz * fx;
        if (along > -1 && along < L.len + 1 && Math.abs(side) < L.w / 2 + 1) {
          const s = side >= 0 ? 1 : -1;
          go(fz * s, -fx * s);
          if (q.t > q.life * 0.6 && P.stam > 30) F.held.add('dodge');
          return;
        }
      }
    }
    if (foe && fd < 15) {
      // lock on (every other step, so a lock that finds nothing does not stall), then fight what is locked
      if (!P.lock && (bot.lockTry = (bot.lockTry || 0) + 1) % 2) { press('lock'); return; }
      if (P.lock) {
        // locked on to one much farther than the nearest: let go and lock again (at most every 1.5 s)
        const ld = Math.hypot(P.lock.x - P.x, P.lock.z - P.z);
        if (ld > fd + 4 && bot.t - (bot.relock ?? -9) > 1.5) { bot.relock = bot.t; press('lock'); return; }
        foe = P.lock; fd = ld;
      }
      const dx = foe.x - P.x, dz = foe.z - P.z;
      // the Stonewarden's shield faces you: go round it, or burst its guard at close range
      if (foe.def.shield && !(foe.guardOff > 0)) {
        const sp = game.god.spells[1], reach = sp.kind === 'ring' ? sp.radius : sp.radius - 1;
        if (fd < reach && P.mana >= sp.mana) { F.held.add('cast2'); return; }
        if (foe.state === 'wind' && fd < 4) { go(-dx, -dz); if (P.stam > 30) F.held.add('dodge'); return; }
        go(fd > reach - 0.5 ? dx : -dz, fd > reach - 0.5 ? dz : dx);
        return;
      }
      // keep a little distance, sideways in the duel
      if (foe.state === 'wind' && fd < 3.2) { go(-dx, -dz); if (P.stam > 30 && fd < 2.6) F.held.add('dodge'); return; }
      if (fd < 5) go(-dx, -dz); else if (foe.boss) go(-dz, dx); else if (fd > 10) go(dx, dz);
      if (fd < 4.5 && P.mana >= game.god.spells[1].mana) F.held.add('cast2'); else F.held.add('cast1');
      return;
    }
    if (P.lock) { press('lock'); return; }
    // walk up the path (to the ruins shrine first, then the ring; then the library shrine and the reading hall)
    const target = !ruins.lit ? { x: ruins.x, z: ruins.z } : !game.save.beaten ? { x: W.ARENA.x, z: W.ARENA.z }
      : !lib.lit ? { x: lib.x, z: lib.z } : { x: W.READ.x, z: W.READ.z };
    const ahead = Math.max(target.z, P.z - 6);
    const tx = Math.abs(ahead - target.z) < 0.1 ? target.x : W.pathX(ahead);
    go(tx - P.x, ahead - P.z);
  };
  bot.run = (s, dt = 1 / 30) => { for (let k = 0; k < s / dt; k++) { bot.tick(); game.step(dt); } };
  return bot;
}
