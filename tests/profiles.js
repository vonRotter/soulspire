// Players with human limits, for measuring how hard the rival fights are (tests/challenge.mjs). The autopilot in
// bot.js reads the game's own timers and answers every blow on the right frame; it can show that the game can be
// finished, but not whether a fight is a challenge. These players know only what a person could know: they see a tell
// a moment after it starts, sometimes miss it, take it for another, panic, or swing once too often, and they press a
// button a little early or late. They play through the real input (input.fake), like the autopilot.
//
// EVERY NUMBER BELOW IS AN ASSUMPTION, chosen to be defensible, not measured on children. What they lean on:
//   react: seconds from a tell's first frame until the player starts to answer it. Adults' simple reaction time (one
//     light, one button) averaged 0.231 s in Woods et al. 2015, doi 10.3389/fnhum.2015.00131 (1469 people aged 18 to
//     65). Telling several tells apart and choosing among several buttons takes longer, and choice reactions slow
//     with age all through adulthood (Der & Deary 2006, doi 10.1037/0882-7974.21.1.62). So: 0.30 s for someone who
//     knows the fight and waits for the tell, 0.50 s for someone who has just met the game.
//   the rest (how often a tell is missed or misread, how widely presses scatter, greed, panic) is a judgement.
//
// Learning: a player gets to know each move by seeing it. Familiarity is 1 - exp(-seen / learn), move by move, and is
// kept from try to try: misreadings, panic and scatter shrink with it. "learned" is the same person who has already
// seen every move often.

export const PROFILES = {
  /** Has never held a controller for long: learns each move by meeting it. */
  first: { react: 0.50, spread: 0.10, miss: 0.22, misread: 0.35, panic: 0.30, greed: 0.45, scatter: 0.17, learn: 9, seen: 0, floor: { miss: 0.04, misread: 0.05, panic: 0.06, greed: 0.12, scatter: 0.085, react: 0.36 }, orders: 0.35, reserve: 14, sipAt: 0.42, careful: 0.35, knows: false },
  /** Knows the fight: has seen every move some thirty times; still human. */
  learned: { react: 0.42, spread: 0.06, miss: 0.12, misread: 0.2, panic: 0.15, greed: 0.3, scatter: 0.12, learn: 9, seen: 30, floor: { miss: 0.015, misread: 0.02, panic: 0.02, greed: 0.06, scatter: 0.06, react: 0.28 }, orders: 1, reserve: 30, sipAt: 0.45, careful: 0.9, knows: true },
  /** Presses the buttons and never looks at a tell: walks up, swings, now and then rolls, casts or drinks. */
  masher: { masher: true, react: 0.5, spread: 0.1, learn: 9, seen: 0, floor: { react: 0.5 }, orders: 0, reserve: 0, sipAt: 0.4 },
};

/**
 * What a player brings to a fight: what the autopilot's play-throughs had on average (docs/rework.md: level 10 to 12
 * and an army of 2 to 4 by the end). rank: how many rivals were beaten before this one.
 */
export const LOADOUT = [
  { stats: { vigor: 2, endurance: 1, might: 2, spirit: 2 }, rings: [], army: 2 }, // level 4
  { stats: { vigor: 3, endurance: 2, might: 2, spirit: 3 }, rings: ['flask'], army: 3 }, // level 7
  { stats: { vigor: 4, endurance: 2, might: 3, spirit: 3 }, rings: ['flask', 'guard'], army: 3 }, // level 9
  { stats: { vigor: 4, endurance: 3, might: 3, spirit: 4 }, rings: ['flask', 'guard'], army: 3 }, // level 11: Alma
];
/** On another night (night.js): what the first one left, some levels more, and an army of four. */
const NIGHT_KIT = { stats: { vigor: 5, endurance: 4, might: 5, spirit: 4 }, rings: ['flask', 'guard'], army: 4 }; // level 15
const ORDER = { morrow: ['third', 'quill'], quill: ['morrow', 'third'], third: ['morrow', 'quill'] }; // (which were beaten first)

/** A fight from its start: the save, the wizard at the arena's edge, the words read. Returns the rival. */
export async function setFight(g, id, rank, { gentle = false, god = 'hearth', night = 0 } = {}) {
  const L = await import('/src/game/layout.js'), M = await import('/src/game/towermap.js');
  const { freshSave } = await import('/src/game/game.js');
  // (a later night: everything won before, and a level or so more for each rival met in it)
  const kit = night ? NIGHT_KIT : LOADOUT[id === 'alma' ? 3 : rank], s = freshSave();
  s.night = night;
  Object.assign(s, { god, gentle, souls: 8, voice: false });
  Object.assign(s, { stats: { ...kit.stats }, rings: [kit.rings[0] || null, kit.rings[1] || null], gear: ['oak', ...kit.rings], staff: 'oak' });
  const beaten = id === 'alma' ? ['morrow', 'quill', 'third'] : ORDER[id].slice(0, rank);
  for (const b of beaten) { if (b === 'morrow') s.beaten = true; else s[b] = true; s.altars[b] = 'banished'; s.seals[b] = true; }
  if (beaten.includes('morrow')) { s.gear.push('stone'); s.staff = 'stone'; }
  // the tips have been read long ago (a tip does not stop the game; this only keeps the queue short)
  g.save = s; g.save.level = undefined;
  (await import('/src/game/stats.js')).gearSave(g.save);
  g.voice = false; g.begin(); g.state = 'play';
  for (const f of g.foes) g.scene.remove(f.obj);
  g.foes = []; g.hitStop = 0; g.shake = 0;
  g.save.army = []; g.loadArmy();
  const list = god === 'tide' ? ['crab', 'fish', 'shell'] : ['pup', 'moth', 'coal'];
  const P = g.player;
  const put = { morrow: () => [L.ARENA.x, L.ARENA.z + L.ARENA.r - 2.5], quill: () => [L.READ.x, L.READ.z + L.READ.r - 2.6], third: () => [196.4, 61], alma: () => { const c = M.FLOOR.crown; return [c.cx + Math.sin(c.in) * 8.6, c.cz + Math.cos(c.in) * 8.6]; } }[id]();
  if (id === 'alma') g.toFloor('crown');
  [P.x, P.z] = put; P.hp = P.maxHp; P.flasks = g.maxFlasks; P.mana = g.stats.maxMana; P.stam = g.stats.maxStam;
  g.world.collide(P, 0.4);
  for (let i = 0; i < Math.min(kit.army, g.armyCap()); i++) g.spawnCreature(list[i % 3], P.x + i * 0.7 - 0.7, P.z + 0.6, 0);
  for (const f of g.foes) g.scene.remove(f.obj);
  g.foes = [];
  const B = { morrow: g.boss, quill: g.quill, third: g.third, alma: g.keeper }[id];
  const mid = { morrow: L.ARENA, quill: L.READ, third: L.SUMMIT, alma: { x: M.FLOOR.crown.cx, z: M.FLOOR.crown.cz } }[id];
  for (let i = 0; i < 200 && B.state !== 'duel'; i++) {
    const dx = mid.x - P.x, dz = mid.z - P.z, l = Math.hypot(dx, dz) || 1, { f, r } = g.camBasis();
    g.input.fake = { held: new Set(), move: { x: (dx * r.x + dz * r.z) / l, y: (dx * f.x + dz * f.z) / l } };
    g.step(1 / 30);
    while (g.state === 'dialog') g.dialogNext();
    P.hp = P.maxHp;
  }
  return B;
}

const gauss = () => { let u = 0, v = 0; while (!u) u = Math.random(); while (!v) v = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const BEAST_GOLD = { bite: { parry: true, reach: 6.3 }, kick: { parry: true, reach: 3.5 }, swipe: { parry: true, reach: 3.5 } };

/** One player. mem: how often each move has been seen (kept from try to try). */
export function makePlayer(g, prof, mem, fight) {
  const I = g.input, DT = 1 / 30, fake = I.fake = { held: new Set(), move: { x: 0, y: 0 } };
  const H = { t: 0, tap: null, guard: 0, plan: null, tells: [], last: new Map(), hist: [], stats: { tells: 0, parry: 0, wrong: 0, panic: 0, missed: 0 } };
  const know = (id) => 1 - Math.exp(-(prof.seen + (mem[id] || 0)) / prof.learn);
  /** A limit at this familiarity: from the profile's start value down to its floor. */
  const lim = (k, f) => prof[k] + (prof.floor[k] - prof[k]) * f;
  const rt = (f) => clamp(lim('react', f) + gauss() * prof.spread, 0.2, 1.2);
  const press = (n, move = null) => { H.tap = { n, move, step: 0 }; };
  // (a camp of ordinary foes: the nearest one stands in for the rival)
  const near = () => g.foes.filter((e) => e.alive).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0] || { state: 'none', x: P.x, z: P.z, def: { r: 0 } };
  const beast = fight.startsWith('beast:') ? g.beasts.find((b) => b.id === fight.slice(6)) : null; if (beast) beast.def = { r: 1 };
  const R = () => (beast ? beast : fight.startsWith('camp:') ? near() : { morrow: g.boss, quill: g.quill, third: g.third, alma: g.keeper }[fight]);
  const dirOf = (dx, dz) => { const { f, r } = g.camBasis(), l = Math.hypot(dx, dz) || 1; return { x: (dx * r.x + dz * r.z) / l, y: (dx * f.x + dz * f.z) / l }; };
  const go = (dx, dz, k = 1) => { const m = dirOf(dx, dz); fake.move = { x: m.x * k, y: m.y * k }; };
  const roll = (dx, dz) => { H.guard = 0; press('dodge', dirOf(dx, dz)); };
  const P = g.player, side = () => (Math.random() < 0.5 ? 1 : -1);
  H.ordersOn = Math.random() < prof.orders;

  /** New tells since the last step: each gets seen late, and an answer (right or wrong) planned for it. */
  const watch = () => {
    const see = (key, id, o) => {
      const f = know(id); mem[id] = (mem[id] || 0) + 1; H.stats.tells++;
      const T = { id, key, f, at: H.t + rt(f), ...o };
      if (Math.random() < lim('miss', f)) { T.missed = true; H.stats.missed++; }
      H.tells.push(T); return T;
    };
    const blow = (B, key, name, mv, left, base) => {
      const was = H.last.get(B), now = { mv, left };
      H.last.set(B, now);
      if (was && was.mv === mv && left <= was.left + 1e-6) return;
      const T = see(B, name, { kind: 'blow', mv, B, nom: H.t + base, land: H.t + left });
      if (T.missed || prof.masher) return;
      const f = T.f, err = gauss() * lim('scatter', f);
      T.greedy = !!P.atk && Math.random() < lim('greed', f);
      if (Math.random() < lim('panic', f) * (P.hp < P.maxHp * 0.35 ? 1.4 : 1)) { T.do = 'roll'; T.when = T.at; T.panic = T.panicked = true; H.stats.panic++; return; }
      const wrong = Math.random() < lim('misread', f); T.wrong = wrong; if (wrong) H.stats.wrong++;
      const gold = !!mv.parry !== wrong; // (gold taken for red, or the other way round)
      // a held or a quick blow: a newcomer answers the usual time; someone who knows it waits with it
      const reads = Math.random() < f * 0.85, land = reads ? T.land : T.nom;
      T.do = gold ? (Math.random() < 0.35 + 0.55 * f ? 'parry' : 'guard') : 'roll';
      T.when = Math.max(T.at, T.do === 'parry' ? land - 0.13 + err : T.do === 'guard' ? T.at : land - 0.17 + err);
    };
    const B = R();
    for (const Q of [B]) if (!Q.boss) continue; else if (Q.state === 'duel' && Q.mode === 'melee' && Q.mv) { const n = Object.keys(Q.rival.moves).find((k) => Q.rival.moves[k] === Q.mv); blow(Q, Q, `${fight}:${n}`, Q.mv, Q.mt, Q.windBase); } else H.last.delete(Q);
    for (const e of g.foes) if (e.alive && e.state === 'wind' && e.mv && !e.mv.shot && e.aimAt?.who === P) blow(e, e, `${e.kind}:${e.pose}`, e.mv, e.t + (e.mv.leap ? 0.38 : 0), e.windBase + (e.mv.leap ? 0.38 : 0)); else if (H.last.has(e)) H.last.delete(e);
    // a great beast's golden blows
    if (beast) { const a = beast.act, mv = a && BEAST_GOLD[a.id]; if (mv) blow(beast, beast, `${fight}:${a.id}`, mv, a.t, a.dur); else H.last.delete(beast); }
    // circles and strips on the floor
    for (const q of g.fx.list) {
      if (!(q.warn || q.line) || q.hs) continue;
      q.hs = see(q, q.warn?.inner ? `${fight}:hollow` : q.warn ? `${fight}:circle${q.warn.r.toFixed(1)}` : `${fight}:strip`, { kind: 'floor', q });
      // a hollow ring: does this player see that its middle is the safe place? (a newcomer mostly runs from it)
      if (q.warn?.inner) q.hs.gets = Math.random() < 0.3 + 0.67 * q.hs.f;
      if (q.hs.missed) q.hs.at += 0.6; // (noticed late: it fills up at their feet)
    }
    // a rival's cast is a tell of its own: someone who has seen it wind up is ready when the shots leave the staff
    if (B.state === 'duel' && ['volley', 'feathers', 'mirror', 'lights'].includes(B.mode) && H.castM !== B.mode) { H.cast = see(B, `${fight}:${B.mode}`, { kind: 'cast', land: H.t + B.t + 1.6 }); if (H.cast.missed) H.cast.at = Infinity; }
    H.castM = B.mode;
    // shots: a volley is one tell
    for (const s of g.shots) {
      if (s.from === 'player' || s.from === 'army' || s.hs) continue;
      if (H.vol && H.t - H.vol.t0 < 0.12) { s.hs = H.vol.T; continue; }
      const T = see(s, `${fight}:shot`, { kind: 'shot' });
      if (H.cast && H.t >= H.cast.at && H.t < H.cast.land && !(s.from === 'foe')) { T.at = H.t + 0.05; T.missed = false; }
      T.block = Math.random() < 0.5; T.sd = side(); T.off = gauss() * lim('scatter', T.f);
      s.hs = T; H.vol = { t0: H.t, T };
    }
    H.tells = H.tells.filter((T) => H.t < (T.land ?? T.at + 3) + 0.35);
    // what the rival is doing, as it looked a moment ago
    H.hist.push([H.t, B.mode, B.shell > 0 || B.mode === 'guard']);
    while (H.hist.length > 2 && H.hist[1][0] < H.t - lim2('react')) H.hist.shift();
  };
  const lim2 = (k) => (prof.masher ? 0.5 : lim(k, know(`${fight}:look`)));
  const looks = () => H.hist[0] || [0, 'duel', false];

  H.tick = () => {
    H.t += DT;
    fake.held.clear(); fake.move = { x: 0, y: 0 };
    mem[`${fight}:look`] = (mem[`${fight}:look`] || 0) + DT / 12;
    watch();
    if (P.atk) H.atkAt = H.t;
    if (H.tap) { const q = H.tap; if (q.move) fake.move = q.move; if (q.step === 1) fake.held.add(q.n); if (++q.step > 2) H.tap = null; return; }
    if (g.state === 'dialog') { press('confirm'); return; }
    if (g.state !== 'play') return;
    const B = R(), foe = pick(B), dx = foe.x - P.x, dz = foe.z - P.z, d = Math.hypot(dx, dz) || 1;
    if (!P.lock && B.state === 'duel' && !B.away && (H.lockT = (H.lockT || 0) - DT) <= 0) { H.lockT = 0.6; press('lock'); return; }
    if (H.hold > 0) { H.hold -= DT; fake.held.add(H.holdN); if (H.holdN === 'summon') { if (g.friends.length > H.had || (H.hold < 1 && !P.channel)) H.hold = 0; } return; }
    if (prof.masher) return mash(B, foe, dx, dz, d);
    const busy = P.cast || P.roll > 0 || P.down > 0 || P.getUp > 0 || P.stun > 0 || P.drink;
    // ---- answers that are due ----
    for (const T of H.tells) {
      if (T.kind !== 'blow' || T.done || !T.do || H.t < T.when) continue;
      if (T.greedy) { T.greedy = false; T.when = H.t + 0.35; if (!P.atk || P.atk.t > 0.2) { press('light'); return; } continue; } // (one more...)
      const ax = P.x - T.B.x, az = P.z - T.B.z, away = Math.hypot(ax, az);
      T.done = true;
      if (away > (T.mv.ring || T.mv.reach || 3) + 2.5 && !T.mv.leap) continue; // (too far off to matter)
      if (T.do === 'roll') { const s = side() * 0.7; roll(ax + az * s, az - ax * s); if (T.panic && Math.random() < 0.3) { T.done = false; T.panic = false; T.when = H.t + 0.5; } return; }
      H.guard = Math.max(0.25, (T.B === B ? 0 : 0) + (T.land - H.t) + 0.12); // (kept up until it has landed)
    }
    if (H.shield && H.guard < 0.2 && g.shots.some((q) => q.hs && !q.hs.missed && q.from !== 'player' && Math.hypot(q.x - P.x, q.z - P.z) < 6 && (P.x - q.x) * q.vx + (P.z - q.z) * q.vz > 0)) H.guard = 0.2; // (more on the way)
    if (H.guard <= 0) H.shield = false;
    if (H.guard > 0) { H.guard -= DT; if (P.stam > 4) { fake.held.add('block'); return; } H.guard = 0; }
    // ---- the floor and what flies ----
    let inside = false; // (in the safe middle of a hollow ring: stay)
    for (const q of g.fx.list) {
      if (!q.hs || H.t < q.hs.at || busy) continue;
      const left = q.life - q.t;
      if (q.warn) {
        const w = q.warn, wx = P.x - w.x, wz = P.z - w.z, wd = Math.hypot(wx, wz);
        if (wd > w.r + 0.55) continue;
        if (w.inner && q.hs.gets) {
          const edge = w.r - wd, inn = wd - w.inner + 0.5;
          if (inn <= 0) { inside = true; continue; }
          if (inn < edge + 1.5) { if (inn > left * 5 && P.stam > 6 && !P.atk) { roll(-wx, -wz); return; } if (!P.atk) { go(-wx || 0.1, -wz); return; } continue; } // (in to the middle)
        }
        if (w.r - wd + 0.5 > left * 5 && P.stam > 6 && (!P.atk || P.atk.t > P.atk.def.wind + P.atk.def.act)) { roll(wx || 0.1, wz); return; }
        if (!P.atk) { go(wx || 0.1, wz); return; }
      } else {
        const l = q.line, fx = Math.sin(l.yaw), fz = Math.cos(l.yaw), rx = P.x - l.x, rz = P.z - l.z, al = rx * fx + rz * fz, sd = rx * fz - rz * fx;
        if (al < -0.5 || al > l.len + 0.5 || Math.abs(sd) > l.w / 2 + 0.6) continue;
        const s = sd >= 0 ? 1 : -1;
        if (l.w / 2 - Math.abs(sd) + 0.5 > left * 5 && P.stam > 6 && (!P.atk || P.atk.t > P.atk.def.wind + P.atk.def.act)) { roll(fz * s, -fx * s); return; }
        if (!P.atk) { go(fz * s, -fx * s); return; }
      }
    }
    for (const s of g.shots) {
      const T = s.hs; if (!T || T.done || T.missed || H.t < T.at) continue;
      const rx = P.x - s.x, rz = P.z - s.z, v = Math.hypot(s.vx, s.vz) || 1, al = (rx * s.vx + rz * s.vz) / v, sd = Math.abs(rx * s.vz - rz * s.vx) / v;
      if (al < 0 || sd > 1.0) continue;
      const eta = al / v;
      if (T.block && P.stam > 24) { if (eta < 0.5) { T.done = true; H.guard = eta + 0.3; H.shield = true; } } else if (eta < 0.18 + T.off * 0.6) { T.done = true; T.dt = H.t; if (!P.atk) { roll((-s.vz / v) * T.sd, (s.vx / v) * T.sd); return; } }
    }
    // her bees (Tansy): the staff for them, once they are known for what they are
    for (const s of g.third.swarms || []) {
      const sx = s.x - P.x, sz = s.z - P.z, sd = Math.hypot(sx, sz), f = know('third:swarm'); mem['third:swarm'] = (mem['third:swarm'] || 0) + DT / 4;
      if (sd < 2.7 && !busy && !P.atk && P.stam > 12 && Math.random() < 0.1 + 0.5 * f) { press('light', dirOf(sx, sz)); return; }
    }
    if (g.stickyAt?.(P.x, P.z) < 1 && !busy && !P.atk && Math.random() < 0.04 + 0.12 * know('third:look')) { const p = g.third.pools.find((q) => Math.hypot(P.x - q.x, P.z - q.z) < q.r); if (p) { roll(P.x - p.x || 1, P.z - p.z); return; } }
    if (busy) return;
    if (inside && d > 1.9) return;
    // a tell is seen and its answer is waiting for its moment: hold still (or keep an eye on it from a step off)
    const pend = H.tells.find((T) => T.kind === 'blow' && !T.done && !T.missed && !T.greedy && H.t >= T.at && T.do);
    if (pend) return;
    if (H.cast && H.t >= H.cast.at && ['volley', 'feathers', 'mirror', 'lights'].includes(B.mode) && B.t < 0.6 && !P.atk) { if (P.stam > 30 && B.t < 0.15) { H.guard = 0.35; H.shield = true; fake.held.add('block'); } return; } // (it is about to loose them: wait for it, guard up)
    const m = looks(), BUSY = ['volley', 'feathers', 'mirror', 'lights', 'shoot', 'melee', 'press', 'charge', 'dash', 'beam', 'swarm', 'burst', 'lob'];
    if (BUSY.includes(m[1])) H.actT = H.t;
    // a lull: it reels, or has just finished something and nothing is in the air (someone who knows the fight sips then)
    const calm = ['after', 'stagger', 'fallen', 'harden', 'gather'].includes(m[1]) || B.pace > 0 || (d > 4 && m[1] === 'duel' && H.t - (H.actT ?? 0) < 0.8 && !g.shots.some((q) => q.from !== 'player' && q.from !== 'army') && !(g.third.swarms.length));
    if (P.hp < P.maxHp * prof.sipAt && P.flasks > 0 && !P.atk && (calm || Math.random() > (prof.knows ? 1 - (1 - prof.careful) * 0.1 : prof.careful))) { if (Math.random() < 0.25) { press('flask'); return; } if (prof.knows && d < 5) { go(-dx, -dz); return; } }
    if (beast) return beastPlay(beast);
    if (orders(B, d)) return;
    if (fight === 'alma' && B.phase === 2 && B.mode === 'lamp' && !(foe !== B && d < 3)) return lamps(B);
    if (B.away || B.pace > 0) { const s = g.souls.filter((q) => q.state === 'ground').sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]; if (s) go(s.x - P.x, s.z - P.z); return; }
    strike(B, foe, dx, dz, d, m);
  };

  const beastOpen = (q) => q.ripost > 0 || q.part === 'head' || q.beast.mode === 'listen' || (q.beast.legs && !q.beast.act);
  /** A great beast: what this player makes of it. Someone who knows it does what its tip says; a newcomer gets there with time. */
  const beastPlay = (B) => {
    const f = know(`${fight}:look`), gets = prof.knows || f > 0.3, parts = g.beastParts(false), at = (q) => Math.hypot(q.x - P.x, q.z - P.z), foe = P.lock?.alive && P.lock.beast ? P.lock : parts.sort((a, b) => at(a) - at(b))[0];
    if (!P.lock && foe && (H.lockT = (H.lockT || 0) - DT) <= 0) { H.lockT = 0.6; press('lock'); return; }
    if (B.id !== 'digger' && !(B.id === 'mossback' && gets) && orders(B, at(B))) return;
    const hit = (q) => {
      // (round the Mossback, not into it)
      const bx = B.x - P.x, bz = B.z - P.z, bd = Math.hypot(bx, bz), l = B.legs?.includes(q) && at(q) > 1.5 + q.def.r && bd < 5 && (bx * (q.x - P.x) + bz * (q.z - P.z)) / (bd * at(q)) > 0.5;
      if (l && !P.atk) { const s = Math.sign(bx * (q.z - P.z) - bz * (q.x - P.x)) || 1; go(-bz * s - bx * 0.25, bx * s - bz * 0.25); return; }
      strike(B, q, q.x - P.x, q.z - P.z, at(q) || 1, looks());
    };
    if (B.id === 'wader') {
      if (B.head.alive) return hit(B.head);
      if (B.fly) return;
      const sp = g.god.spells[0], d = at(B);
      if (P.mana > sp.mana + 15 && Math.random() < 0.04) { press('cast1'); return; }
      if (!gets) return hit(B.stilts);
      if (d > 5.6) go(B.x - P.x, B.z - P.z); else if (d < 3.6) go(P.x - B.x, P.z - B.z);
      return;
    }
    if (B.id === 'digger' && !foe) { if (gets) { const e = B.phase === 2 && B.ear, ed = e ? Math.hypot(P.x - e.x, P.z - e.z) : 9; if (ed < 3.4 && know(`${fight}:ear`) > (prof.knows ? 0 : 0.5)) { fake.held.add('block'); go(P.x - e.x || 0.1, P.z - e.z); } else if (ed < 3.4) mem[`${fight}:ear`] = (mem[`${fight}:ear`] || 0) + DT; return; } const a = Math.atan2(P.x - B.d.home.x, P.z - B.d.home.z) + 0.5; go(B.d.home.x + Math.sin(a) * 7 - P.x, B.d.home.z + Math.cos(a) * 7 - P.z); return; }
    if (foe) hit(foe);
  };

  /** Whom to fight: the rival, or a helper that is close (and closer). */
  const pick = (B) => {
    if (beast) return g.beastParts(false).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0] || beast;
    let best = B, bd = B.away ? Infinity : Math.hypot(B.x - P.x, B.z - P.z) * 0.8;
    if (B.sealed && g.inRing(P)) return B;
    for (const e of g.foes) { if (!e.alive) continue; const d = Math.hypot(e.x - P.x, e.z - P.z); if ((d < bd && d < 5) || (prof.knows && e.kind === 'wisp' && d < 12 && best === B)) { bd = Math.min(d, bd); best = e; } }
    if (P.lock && best !== P.lock && best !== B && !(H.sw > H.t)) { H.sw = H.t + 1.5; const { f, r } = g.camBasis(), a = (e) => Math.atan2((e.x - P.x) * r.x + (e.z - P.z) * r.z, (e.x - P.x) * f.x + (e.z - P.z) * f.z); fake.flick = Math.sign(a(best) - a(P.lock)) || 1; } else if (P.lock && best === B && P.lock !== B && !(H.sw > H.t) && !B.away) { H.sw = H.t + 1.5; const { f, r } = g.camBasis(), a = (e) => Math.atan2((e.x - P.x) * r.x + (e.z - P.z) * r.z, (e.x - P.x) * f.x + (e.z - P.z) * f.z); fake.flick = Math.sign(a(B) - a(P.lock)) || 1; }
    return best;
  };

  /** The army: a creature called when there is room for it, and the orders this player uses. */
  const orders = (B, d) => {
    const n = g.friends.length, kind = g.pickKind();
    if (n < g.armyCap() && (d > 8 || B.pace > 1 || (B.phase === 2 && B.mode === 'lamp')) && !g.summonBlock(kind) && !P.atk && Math.random() < (prof.knows ? 0.1 : 0.02)) { H.holdN = 'summon'; H.hold = 1.6; H.had = n; return true; }
    if (!H.ordersOn || !n || H.ordT > H.t) return false;
    const o = g.save.order, lampT = fight === 'alma' && B.phase === 2 && B.mode === 'lamp';
    // creatures under a red circle: call them back (someone who watches them)
    const under = prof.knows && g.fx.list.some((q) => q.warn && q.hs && H.t > q.hs.at && g.friends.filter((c) => Math.hypot(c.x - q.warn.x, c.z - q.warn.z) < q.warn.r).length >= 2);
    if (under && o !== 'back' && !lampT) { H.ordT = H.t + 1.2; H.holdN = 'orderFollow'; H.hold = 0.65; H.had = 99; return true; }
    if (!lampT && o !== 'attack' && !under) { H.ordT = H.t + 2; press('orderAttack'); return true; }
    return false;
  };

  /** Closing in and striking: how many blows, and when to stop. */
  const strike = (B, foe, dx, dz, d, m) => {
    const f = know(`${fight}:look`), reach = 1.45 + foe.def.r, boss = foe === B && !!foe.boss;
    if (g.findCrit() && (H.crit = (H.crit || 0) + DT) > (prof.knows ? 0.2 : 0.45)) { H.crit = 0; press('light'); return; }
    if (!g.findCrit()) H.crit = 0;
    const sp = g.god.spells;
    if (!P.atk && d > 5.5 && d < 15 && P.mana > sp[0].mana + 25 && Math.random() < 0.05) { press('cast1'); return; }
    if (!P.atk && d < 3 && P.mana > sp[1].mana + 25 && Math.random() < 0.02) { press('cast2'); return; }
    const tired = P.stam < prof.reserve + 12;
    if (tired && !P.atk) { H.rest = true; }
    if (P.stam > 60 + prof.reserve * 0.5) H.rest = false;
    const wind = boss && m[1] === 'melee', opening = boss ? ['after', 'stagger', 'fallen'].includes(m[1]) : foe.beast ? beastOpen(foe) : ['rest', 'stagger', 'flinch'].includes(foe.state);
    if (H.rest && !opening) { if (d < 5) go(-dx, -dz, 0.8); return; }
    if (boss && m[2] && (Math.random() < 0.3 + 0.7 * f)) { // a raised guard, a shell: the heavy blow
      if (d > reach + 0.5) { go(dx, dz); return; }
      if (!P.atk && P.stam > 28) { H.holdN = 'heavy'; H.hold = 0.45 + 0.75 * f; }
      return;
    }
    if (d > reach) { if (!P.atk) { go(dx, dz); if (d > 7 && P.stam > 60) { fake.held.add('dodge'); } } return; }
    if (wind) return; // (it is winding up: the plans above answer it)
    // in reach: a string of blows; between them, a person who knows the fight stops when the opening ends
    if (!P.atk) { H.left = opening ? (prof.knows ? 3 : 2 + Math.floor(Math.random() * 2)) : prof.knows ? 1 : 1 + Math.floor(Math.random() * 3); if ((H.wait = (H.wait || 0) - DT) > 0) { return; } if (!opening && prof.knows && boss && Math.random() < 0.8) { H.wait = 0.8; return; } H.wait = opening ? 0 : prof.knows ? 1.3 : 0.3; H.left--; if (Math.random() < 0.1) { press('heavy'); } else press('light'); return; }
    if (H.left > 0 && P.atk.t > P.atk.def.wind + 0.05 && P.stam > prof.reserve) { H.left--; press('light'); }
  };

  /** The three lamps (Alma's second part). Not knowing: from one lit lamp to the next. Knowing: the army on hold at one. */
  const lamps = (B) => {
    const all = Object.values(g.world.tower.lamps), dist = (q) => Math.hypot(q.x - P.x, q.z - P.z), f = know('alma:lamps');
    mem['alma:lamps'] = (mem['alma:lamps'] || 0) + DT / 5;
    const spot = (l) => ({ x: l.x - Math.sin(l.a) * 1.3, z: l.z - Math.cos(l.a) * 1.3 }), o = g.save.order;
    const uses = g.friends.length && (prof.knows || f > 0.75);
    if (uses && o !== 'hold') {
      H.army ||= all.slice().sort((a, b) => dist(a) - dist(b))[0];
      const s = spot(H.army); if (dist(s) < 0.8) { if (!(H.ordT > H.t)) { H.ordT = H.t + 1; press('orderHold'); } } else go(s.x - P.x, s.z - P.z);
      return;
    }
    if (!uses) H.army = null;
    const mine = all.filter((l) => l !== H.army || !uses), l = mine.filter((q) => q.lit).sort((a, b) => dist(a) - dist(b))[0] || mine.sort((a, b) => a.dark - b.dark)[0], s = spot(l);
    if (dist(s) > 0.5) { go(s.x - P.x, s.z - P.z); if (prof.knows && dist(s) > 5 && P.stam > 40) fake.held.add('dodge'); }
  };

  /** Buttons, and no eye for tells. */
  const mash = (B, foe, dx, dz, d) => {
    if (P.hp < P.maxHp * prof.sipAt && P.flasks > 0 && Math.random() < 0.03) { press('flask'); return; }
    if (B.away || B.pace > 0) {
      if (foe !== B && d < 6) { if (d > 1.9) go(dx, dz); else if (Math.random() < 0.15) press('light'); return; }
      const l = Object.values(g.world.tower.lamps).filter((q) => q.lit).sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0];
      if (l) { const tx = l.x - Math.sin(l.a) * 1.3 - P.x, tz = l.z - Math.cos(l.a) * 1.3 - P.z; if (Math.hypot(tx, tz) > 0.5) go(tx, tz); }
      return;
    }
    const r = Math.random();
    if (r < 0.006) { roll(Math.random() - 0.5, Math.random() - 0.5); return; }
    if (r < 0.012) { press(Math.random() < 0.5 ? 'cast1' : 'cast2'); return; }
    if (d > 1.6 + foe.def.r) { go(dx, dz); return; }
    if (r < 0.03) { H.holdN = 'heavy'; H.hold = 0.2 + Math.random() * 0.6; return; }
    if (r < 0.16) press('light');
  };
  return H;
}

/** Ordinary foes: a camp as it stands in the vale, met at a level and with an army a player has by then. */
export async function setCamp(g, id, { stats = null, army = 0, beaten = 0, gentle = false } = {}) {
  const { freshSave } = await import('/src/game/game.js'), s = freshSave();
  Object.assign(s, { god: 'hearth', gentle, souls: 0, voice: false }); if (stats) s.stats = { ...stats };
  if (beaten > 0) s.beaten = true; if (beaten > 1) s.quill = true; if (beaten > 2) s.third = true;
  g.save = s; g.save.level = undefined; (await import('/src/game/stats.js')).gearSave(g.save);
  g.voice = false; g.begin(); g.state = 'play'; g.hitStop = 0; g.shake = 0; g.save.army = []; g.loadArmy();
  for (const f of g.foes) if (f.camp !== id) g.scene.remove(f.obj);
  g.foes = g.foes.filter((f) => f.camp === id);
  const P = g.player, c = g.foes.reduce((a, f) => ({ x: a.x + f.x / g.foes.length, z: a.z + f.z / g.foes.length }), { x: 0, z: 0 });
  // from a clear spot nine metres off
  let best = null;
  for (let a = 0; a < 6.28; a += 0.4) { const q = { x: c.x + Math.sin(a) * 9, z: c.z + Math.cos(a) * 9, y: 0 }, o = { ...q }; g.world.collide(q, 0.5); const m = Math.hypot(q.x - o.x, q.z - o.z); if (!best || m < best.m) best = { m, ...q }; }
  P.x = best.x; P.z = best.z; P.hp = P.maxHp; P.flasks = g.maxFlasks; P.mana = g.stats.maxMana; P.stam = g.stats.maxStam;
  for (let i = 0; i < Math.min(army, g.armyCap()); i++) g.spawnCreature(['pup', 'moth', 'coal'][i % 3], P.x + i * 0.7 - 0.7, P.z + 0.6, 0);
  return { state: 'none', boss: false, max: 1, hp: 1, mode: null };
}

/** A great beast, struck awake by a player with what one has after `rank` rivals. */
export async function setBeast(g, id, rank, { gentle = false, army = null, kit = null } = {}) {
  const { freshSave } = await import('/src/game/game.js'), s = freshSave(), K = { ...LOADOUT[rank], ...kit };
  Object.assign(s, { god: 'hearth', gentle, souls: 8, voice: false, stats: { ...K.stats }, rings: [K.rings[0] || null, K.rings[1] || null], gear: ['oak', ...K.rings] });
  g.save = s; g.save.level = undefined; (await import('/src/game/stats.js')).gearSave(g.save);
  g.voice = false; g.begin(); g.state = 'play'; g.opening = null; for (const f of g.foes) g.scene.remove(f.obj); g.foes = []; g.hitStop = 0; g.save.army = []; g.loadArmy();
  const B = g.beasts.find((b) => b.id === id), P = g.player, a = B.face; g.resetBeasts();
  P.x = B.x + Math.sin(a) * 5; P.z = B.z + Math.cos(a) * 5; g.world.collide(P, 0.5); P.hp = P.maxHp; P.flasks = g.maxFlasks; P.mana = g.stats.maxMana; P.stam = g.stats.maxStam; P.face = a + Math.PI; g.camYaw = a;
  for (let i = 0; i < Math.min(army ?? K.army, g.armyCap()); i++) g.spawnCreature(['pup', 'moth', 'coal'][i % 3], P.x + i * 0.7 - 0.7, P.z + 0.6, 0);
  g.input.fake = { held: new Set(), move: { x: 0, y: 0 } };
  g.hurt(B.bed, 5, null, false, { staff: true });
  for (let i = 0; i < 120 && B.state !== 'fight'; i++) g.step(1 / 30);
  return B;
}

/** One try at a fight. Returns { win, t, hits, hp, cause, phase }. */
export async function tryFight(g, id, rank, profName, mem, o = {}) {
  const camp = id.startsWith('camp:'), big = id.startsWith('beast:'), B = big ? await setBeast(g, id.slice(6), rank, o) : camp ? await setCamp(g, id.slice(5), { ...o, ...o.kit }) : await setFight(g, id, rank, o), P = g.player, prof = PROFILES[profName];
  const H = makePlayer(g, prof, mem, id), hits0 = g.hits || 0, t0 = g.time;
  let cause = '', hits = {}; const why = {};
  const orig = g.hurtPlayer;
  g.hurtPlayer = function (dmg, push, q = {}) {
    const hp = P.hp, pre = { block: P.block, stam: Math.round(P.stam), atk: !!P.atk, stun: P.stun > 0, roll: P.roll > 0, cast: !!P.cast, drink: !!P.drink, lock: P.lock === B, res: null }, r = orig.call(this, dmg, push, q);
    if (P.hp < hp && r !== 'block') { if (q.from?.shot && o.onShot) o.onShot(g.shots.filter((x) => x.from !== 'player' && x.from !== 'army').sort((a, b) => Math.hypot(a.x - P.x, a.z - P.z) - Math.hypot(b.x - P.x, b.z - P.z))[0]?.hs, H, P, Object.assign(pre, { res: r }), B); const T = H.tells.filter((x) => x.kind === 'blow' && Math.abs(x.land - H.t) < 0.2)[0]; const w = !T ? (q.from?.shot ? 'shot' : 'none') : T.missed ? 'missed' : T.panicked ? 'panic' : T.wrong ? 'wrong' : !T.done ? (H.atkAt > H.t - 0.7 ? 'swinging' : 'undone') : H.atkAt > T.when - 0.35 ? 'swinging' : `late ${T.do}`; why[w] = (why[w] || 0) + 1; cause = g.lastHit?.id ?? (B.mode === 'melee' && B.mv && q.from === B ? Object.keys(B.rival.moves).find((k) => B.rival.moves[k] === B.mv) : q.from?.shot ? (q.from.shot === 'foe' ? 'helper shot' : 'shot') : q.from?.kind || (q.from ? 'body' : 'floor')); hits[cause] = (hits[cause] || 0) + 1; }
    return r;
  };
  let win = false, end = 'time', n = 0;
  const max = (o.max || 420) * 30;
  for (; n < max; n++) {
    H.tick(); g.step(1 / 30);
    if (big && B.state === 'home') { end = 'left'; break; }
    if (big ? B.state === 'yield' : camp ? !g.foes.some((e) => e.alive) : B.state !== 'duel') { win = true; end = 'win'; break; }
    if (g.state === 'fade') { end = 'faded'; break; }
  }
  delete g.hurtPlayer;
  const r = { win, end, t: Math.round(g.time - t0), hits: (g.hits || 0) - hits0, hp: Math.max(0, Math.round((100 * P.hp) / P.maxHp)), left: Math.round((100 * Math.max(0, B.hp)) / B.max), phase: B.phase, cause: end === 'faded' ? cause : '', by: hits, why, flasks: P.flasks, army: g.friends.length, ...H.stats };
  // away with it all
  g.input.fake = { held: new Set(), move: { x: 0, y: 0 } };
  g.dialogNext = null; g.hud.say(null, null); g.hud.menu(null); g.state = 'pause'; g.fx.clear(); if (big) g.resetBeasts();
  for (const f of g.foes) g.scene.remove(f.obj); g.foes = [];
  return r;
}
