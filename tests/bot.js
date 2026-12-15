// A simple autopilot for the tests, run inside the page: walks up the vale, fights what it meets, lights the
// ruins shrine, and duels the rival. It plays through the real input (input.fake), like a child with a pad.
export function installBot(game, W) {
  const I = game.input;
  I.fake = { held: new Set(), move: { x: 0, y: 0 } };
  let tap = null; // a button pressed for one step
  const bot = { log: [], lastState: null, goal: 'ruins' };
  const press = (n) => { tap = n; };
  bot.tick = () => {
    const P = game.player, F = I.fake;
    F.held.clear(); F.move = { x: 0, y: 0 };
    if (tap) { F.held.add(tap); tap = null; return; }
    if (game.state !== bot.lastState) { bot.log.push(game.state); bot.lastState = game.state; }
    if (game.hud.menuState) { if (game.state === 'win') press('confirm'); return; }
    if (game.state === 'dialog') { press('confirm'); return; }
    if (game.state !== 'play') return;
    const { f, r } = game.camBasis();
    const go = (dx, dz) => { const l = Math.hypot(dx, dz) || 1; F.move = { x: (dx * r.x + dz * r.z) / l, y: (dx * f.x + dz * f.z) / l }; };
    // light the ruins shrine on the way
    const ruins = game.world.shrines.find((s) => s.id === 'ruins');
    if (!ruins.lit && Math.hypot(P.x - ruins.x, P.z - ruins.z) < 2) { press('use'); return; }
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
    }
    if (foe && fd < 15) {
      if (!P.lock || P.lock !== foe) { if (P.lock) { press('lock'); return; } press('lock'); return; }
      const dx = foe.x - P.x, dz = foe.z - P.z;
      // keep a little distance, sideways in the duel
      if (fd < 5) go(-dx, -dz); else if (foe.boss) go(-dz, dx); else if (fd > 10) go(dx, dz);
      if (fd < 4.5 && P.mana >= game.god.spells[1].mana) F.held.add('cast2'); else F.held.add('cast1');
      return;
    }
    if (P.lock) { press('lock'); return; }
    // walk up the path (to the ruins shrine first, then the ring)
    const target = !ruins.lit ? { x: ruins.x, z: ruins.z } : { x: W.ARENA.x, z: W.ARENA.z };
    const ahead = Math.max(target.z, P.z - 6);
    const tx = Math.abs(ahead - target.z) < 0.1 ? target.x : W.pathX(ahead);
    go(tx - P.x, ahead - P.z);
  };
  bot.run = (s, dt = 1 / 30) => { for (let k = 0; k < s / dt; k++) { bot.tick(); game.step(dt); } };
  return bot;
}
