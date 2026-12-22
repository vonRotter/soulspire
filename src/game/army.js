import { t } from '../core/i18n.js';
import { sfx, voice } from '../core/audio.js';
import { heightAt, inWater, outside } from './terrain.js';
import { makePup, makeShell, makeMoth, makeCoalbear, makeWick, makeCrab, makeFish, makeSnail, makeSoul, setGlow } from './models.js';
import { turnTo, GENTLE } from './combat.js';

// The army (phase 2a of the rework): instead of one friend, up to six creatures. Each god gives four kinds with
// different roles: a quick fighter, a ranged one, a sturdy one that draws foes to itself, and a helper that heals.
// Calling one costs souls and mana (the wizard's one pool, shared with spells) and takes a short channel that a hit
// breaks. One button picks the kind (a tap) and calls it (held). Four orders: follow me, attack (the locked foe, else
// the nearest), hold here, and fall back (follow pressed twice, or held). Creatures fight with a wind-up and a blow
// (or a shot), wearing down the foes' poise like your staff does; foes and rivals fight them back. A creature that
// falls leaves its souls on the ground. Souls from beaten foes lie where the foe fell until you (or a creature
// following you) pick them up.

export const ROLES = ['fighter', 'ranged', 'sturdy', 'helper'];
/** The prices, in one table (by role, the same for both gods): souls and mana. */
export const ARMY_COST = {
  fighter: { souls: 2, mana: 20 },
  ranged: { souls: 3, mana: 25 },
  sturdy: { souls: 4, mana: 35 },
  helper: { souls: 3, mana: 30 },
};
/** Calling: hold the button this long to start, then the channel (s); you move slowly meanwhile. */
export const SUMMON = { hold: 0.3, channel: 1.0, slow: 0.35 };
/** Orders. Follow pressed twice within `twice` s, or held `long` s, is fall back. */
export const ORDERS = ['follow', 'attack', 'hold', 'back'];
const ORDER_TWICE = 0.45, ORDER_LONG = 0.6;

/**
 * The creatures. hp, speed, r (size); fighters and sturdy ones: reach (from their edge to the foe's), wind (the
 * wind-up, s), dmg, poise (taken off a foe's poise), rest (after a blow); ranged: keep (how far off they stay), range,
 * shot; sturdy: taunt (foes this close go for it), steady (not knocked out of a wind-up); helpers: heal (every s:
 * ally and you, within r).
 */
export const CREATURES = {
  // the Hearth Lantern's
  pup: { role: 'fighter', name: 'sp.pup', make: makePup, color: 0xff8c42, hp: 40, speed: 6.6, r: 0.4, reach: 1.1, wind: 0.32, dmg: 6, poise: 7, rest: 0.6, hop: true },
  moth: { role: 'ranged', name: 'sp.moth', make: makeMoth, color: 0xffb050, hp: 24, speed: 5.6, r: 0.35, keep: 7, range: 12, wind: 0.55, rest: 1.3, poise: 4, shot: { v: 17, dmg: 6, r: 0.17 }, fly: true },
  coal: { role: 'sturdy', name: 'sp.coal', make: makeCoalbear, color: 0xff7a30, hp: 120, speed: 3.9, r: 0.7, reach: 1.2, wind: 0.7, dmg: 10, poise: 16, rest: 1.1, taunt: 7, steady: true },
  wick: { role: 'helper', name: 'sp.wick', make: makeWick, color: 0xffd060, hp: 30, speed: 5.2, r: 0.35, heal: { every: 3, ally: 10, you: 4, r: 7 } },
  // the Tide Bell's
  crab: { role: 'fighter', name: 'sp.crab', make: makeCrab, color: 0x3aa88a, hp: 46, speed: 6.2, r: 0.45, reach: 1.1, wind: 0.3, dmg: 5, poise: 7, rest: 0.55 },
  fish: { role: 'ranged', name: 'sp.fish', make: makeFish, color: 0x6ac8e0, hp: 26, speed: 5.2, r: 0.4, keep: 7, range: 11, wind: 0.6, rest: 1.3, poise: 4, shot: { v: 13, dmg: 5, r: 0.21, slow: 1.5 }, fly: true },
  shell: { role: 'sturdy', name: 'sp.shell', make: makeShell, color: 0x3ddc97, hp: 130, speed: 3.7, r: 0.7, reach: 1.2, wind: 0.75, dmg: 8, poise: 18, rest: 1.1, taunt: 7, steady: true },
  snail: { role: 'helper', name: 'sp.snail', make: makeSnail, color: 0x7ad8ff, hp: 34, speed: 4.3, r: 0.4, heal: { every: 3, ally: 10, you: 4, r: 7 } },
};
/** Each god's four kinds, in the order the button cycles them. */
export const GOD_ARMY = { hearth: ['pup', 'moth', 'coal', 'wick'], tide: ['crab', 'fish', 'shell', 'snail'] };
export const costOf = (kind) => ARMY_COST[CREATURES[kind].role];

/** Souls on the ground: you pick them up within PICK m (they drift to you within PULL m); a creature within GRAB. */
const SOUL = { pick: 1.4, pull: 2.6, grab: 1.0, fetch: 8, fetchFromYou: 14 };
// slots behind the wizard (follow): angle off straight behind, and distance
const SLOTS = [[-0.5, 2.3], [0.5, 2.3], [-1.0, 2.9], [1.0, 2.9], [-1.45, 3.4], [1.45, 3.4]];
const BACK_SLOTS = [[-0.35, 1.5], [0.35, 1.5], [-0.8, 1.8], [0.8, 1.8], [-1.2, 2.1], [1.2, 2.1]];

export const ArmyMixin = {
  armyCap() { return Math.min(6, this.stats?.armyCap ?? 6); },
  /** The kind the summon button would call now. */
  pickKind() { const list = GOD_ARMY[this.save.god] || GOD_ARMY.hearth; return list[(this.save.pick || 0) % list.length]; },

  // ---------- calling ----------

  /** Why this kind cannot be called now (a toast), or null. */
  summonBlock(kind) {
    const c = costOf(kind), P = this.player;
    if (this.friends.length >= this.armyCap()) return t('toast.tooMany', { n: this.armyCap() });
    if (this.save.souls < c.souls) return t('toast.noSouls', { n: c.souls, name: t(CREATURES[kind].name) });
    if (P.mana < c.mana) return t('toast.noManaSummon', { n: c.mana, name: t(CREATURES[kind].name) });
    return null;
  },

  /** Call a creature at once (pays its price). Tests and the end of a channel. Returns the creature or null. */
  summon(kind = this.pickKind(), quiet = false) {
    const why = this.summonBlock(kind);
    if (why) { if (!quiet) this.hud.toast(why); return null; }
    const c = costOf(kind);
    this.save.souls -= c.souls; this.player.mana -= c.mana; this.armyStats.spent = (this.armyStats.spent || 0) + c.souls;
    const P = this.player;
    const cr = this.spawnCreature(kind, P.x + Math.sin(P.face) * 1.6, P.z + Math.cos(P.face) * 1.6, P.face);
    this.fx.poof(cr.x, heightAt(cr.x, cr.z) + 0.6, cr.z, cr.d.color, 16, 0.12, 3);
    this.fx.ring(cr.x, heightAt(cr.x, cr.z), cr.z, 1.4, cr.d.color, 0.45);
    sfx('summon', cr); voice(kind, cr);
    this.hud.toast(t('toast.summon', { name: t(cr.d.name) }));
    this.armyStats.summoned++; this.save.called = (this.save.called || 0) + 1;
    this.tipOnce('orders', t('tip.orders'));
    this.saveArmy();
    return cr;
  },

  spawnCreature(kind, x, z, face = 0) {
    const d = CREATURES[kind], obj = d.make(), hp = this.creatureHp(d);
    obj.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    const p = { x, z }; this.world.collide(p, d.r);
    obj.position.set(p.x, heightAt(p.x, p.z), p.z);
    this.scene.add(obj);
    const cr = { kind, d, obj, x: p.x, z: p.z, hp, max: hp, face, t: Math.random() * 3, alive: true, friend: true, def: { r: d.r },
      state: 'move', st: 0, cool: 0.4, tg: null, strike: 0, move: 0, flash: 0, healT: d.heal ? 1 : 0, slow: 0 };
    this.friends.push(cr);
    return cr;
  },

  /** A creature's health: its kind's, times the stats' (the Banner Ring). */
  creatureHp(d) { return Math.round(d.hp * (this.stats?.creatureHpMul ?? 1)); },

  saveArmy() { this.save.army = this.friends.map((c) => c.kind); this.store(); },

  /** The army from the save (a new game session, or after loading): beside the wizard, whole. */
  loadArmy() {
    for (const c of this.friends) this.scene.remove(c.obj);
    this.friends = [];
    const P = this.player;
    for (const [i, kind] of (this.save.army || []).entries()) {
      if (!CREATURES[kind]) continue;
      const [a, r] = SLOTS[i % SLOTS.length], ang = P.face + Math.PI + a;
      this.spawnCreature(kind, P.x + Math.sin(ang) * r, P.z + Math.cos(ang) * r, P.face);
    }
  },

  /** Rest: whole again, back beside you. Fading (Gentle): the same. */
  armyHome(heal = true) {
    const P = this.player;
    this.friends.forEach((c, i) => {
      if (heal) { c.max = this.creatureHp(c.d); c.hp = c.max; } // (whole, and as the gear worn now has it)
      const [a, r] = SLOTS[i % SLOTS.length], ang = P.face + Math.PI + a;
      c.x = P.x + Math.sin(ang) * r; c.z = P.z + Math.cos(ang) * r; c.state = 'move'; c.tg = null; c.fetch = null;
      this.world.collide(c, c.d.r);
    });
    if (this.save.order === 'hold') this.save.order = 'follow';
  },

  /** The summon button: a tap picks the next kind, holding it calls one (a channel a hit breaks). */
  summonInput(dt, free) {
    const I = this.input, P = this.player;
    if (I.held('summon')) P.sumHold = (P.sumHold || 0) + dt;
    if (P.channel) {
      if (!I.held('summon')) this.stopChannel(); // let go too soon: nothing is spent
    } else if (I.held('summon') && P.sumHold >= SUMMON.hold && !P.sumUsed && free) {
      P.sumUsed = true; // (held through a blow or a sip: it starts once you are free)
      this.startChannel(this.pickKind());
    }
    if (!I.held('summon')) {
      if (I.released('summon') && (P.sumHold || 0) < SUMMON.hold && !P.sumUsed) this.cycleKind();
      P.sumHold = 0; P.sumUsed = false;
    }
    if (P.channel) {
      const C = P.channel;
      C.t += dt;
      if ((C.fxT = (C.fxT || 0) - dt) <= 0) { C.fxT = 0.25; this.fx.ring(P.x + Math.sin(P.face) * 1.6, P.y, P.z + Math.cos(P.face) * 1.6, 0.6 + 0.8 * (C.t / C.dur), CREATURES[C.kind].color, 0.3); }
      if (C.t >= C.dur) { P.channel = null; this.summon(C.kind); }
    }
  },

  cycleKind() {
    const list = GOD_ARMY[this.save.god] || GOD_ARMY.hearth;
    this.save.pick = ((this.save.pick || 0) + 1) % list.length;
    const k = this.pickKind(), c = costOf(k);
    sfx('select');
    this.hud.toast(`${t(CREATURES[k].name)}: ${t('role.' + CREATURES[k].role)} · ◈${c.souls} ✦${c.mana}`, 2.2);
  },

  startChannel(kind) {
    const why = this.summonBlock(kind);
    if (why) { this.hud.toast(why); return false; }
    const P = this.player;
    P.channel = { kind, t: 0, dur: SUMMON.channel };
    P.model.cast(SUMMON.channel + 0.2);
    sfx('warn');
    return true;
  },

  stopChannel(hit = false) {
    const P = this.player;
    if (!P.channel) return;
    P.channel = null;
    if (hit) { this.hud.toast(t('toast.channelBroken'), 2); this.armyStats.broken++; }
  },

  // ---------- orders ----------

  orderInput(dt) {
    const I = this.input, P = this.player;
    if (I.pressed('orderFollow')) {
      if (this.time - (this.followAt ?? -9) < ORDER_TWICE) this.order('back');
      else this.order('follow');
      this.followAt = this.time; P.followHeld = 0;
    }
    if (I.held('orderFollow')) { P.followHeld = (P.followHeld || 0) + dt; if (P.followHeld >= ORDER_LONG && this.save.order !== 'back') this.order('back'); }
    if (I.pressed('orderAttack')) this.order('attack');
    if (I.pressed('orderHold')) this.order('hold');
  },

  /** Give an order to the whole army: follow, attack, hold, back (fall back). */
  order(o) {
    const P = this.player;
    this.save.order = o;
    if (o === 'hold') this.holdAt = { x: P.x, z: P.z, face: P.face };
    for (const c of this.friends) { c.tg = null; c.fetch = null; if (o === 'back' && c.state === 'wind') { c.state = 'move'; setGlow(c.obj, 0); } }
    this.armyStats.orders[o] = (this.armyStats.orders[o] || 0) + 1;
    let text = t('order.' + o);
    if (o === 'attack' && !this.attackTarget()) text = t('order.noFoe');
    if (this.friends.length) this.hud.toast(text, 1.8);
    sfx('select'); if (this.friends.length) voice(this.friends[0].kind, this.friends[0]); // (one answers for all)
    for (const c of this.friends) this.fx.ring(c.x, heightAt(c.x, c.z), c.z, 0.9, c.d.color, 0.3);
  },

  /** The foe the attack order goes for: the locked one, else the nearest within 22 m of the wizard. */
  attackTarget() {
    const P = this.player;
    if (P.lock?.alive && !P.lock.friend && !P.lock.echo && !P.lock.sealed) return P.lock;
    let best = null, bd = 22;
    for (const e of this.targets()) {
      if (e.echo || e.sealed) continue;
      const d = Math.hypot(e.x - P.x, e.z - P.z);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  },

  /** A foe already in the fight (it noticed you, or a rival in a duel). */
  engaged(e) { return e.alive && (e.boss ? e.state === 'duel' : !['idle', 'home'].includes(e.state)); },

  // ---------- each frame ----------

  updateArmy(dt) {
    const P = this.player, order = this.save.order || 'follow', g = this.gentle;
    this.orderInput(dt);
    // the formation turns with where you are heading (slowly, so a quick turn does not send them all round you)
    const sp = Math.hypot(P.vx, P.vz);
    if (this.armyFace === undefined) this.armyFace = P.face;
    if (sp > 0.5) this.armyFace = turnTo(this.armyFace, Math.atan2(P.vx, P.vz), dt * 2.5);
    const atk = order === 'attack' ? this.attackTarget() : null;
    const tgs = this.targets().filter((e) => !e.echo && !e.sealed); // (creatures cannot touch an echo, nor the keeper inside her ring)
    this.friends.forEach((c, i) => {
      const D = c.d;
      c.t += dt; c.cool -= dt; c.flash -= dt; c.slow = Math.max(0, c.slow - dt);
      const toP = Math.hypot(P.x - c.x, P.z - c.z);
      // ---- what to fight ----
      let tg = null;
      if (D.heal) tg = null;
      else if (order === 'attack') tg = atk;
      else if (order === 'follow' || order === 'hold') {
        const cx = order === 'hold' ? this.holdAt.x : P.x, cz = order === 'hold' ? this.holdAt.z : P.z, R = order === 'hold' ? 7 : 10;
        let bd = Infinity;
        for (const e of tgs) {
          if (!this.engaged(e)) continue;
          const near = Math.hypot(e.x - cx, e.z - cz) < (e.boss ? 20 : R) || e.aimAt?.who === c;
          const d = Math.hypot(e.x - c.x, e.z - c.z);
          if (near && d < bd) { bd = d; tg = e; }
        }
        // (on follow, a fight that drags far from you is left)
        if (tg && order === 'follow' && toP > 16 && !tg.boss) tg = null;
      }
      if (c.state === 'wind' && c.tg?.alive && order !== 'back') tg = c.tg; // a blow being wound up is finished
      else if (c.state === 'wind') { c.state = 'move'; setGlow(c.obj, 0); } // (its foe is gone)
      c.tg = tg;
      // ---- a soul to fetch (following, nothing to fight) ----
      if (!tg && (order === 'follow' || order === 'back') && !c.fetch) {
        let bd = SOUL.fetch;
        for (const s of this.souls) {
          if (s.state !== 'ground' || s.claim) continue;
          const d = Math.hypot(s.x - c.x, s.z - c.z);
          if (d < bd && Math.hypot(s.x - P.x, s.z - P.z) < SOUL.fetchFromYou) { bd = d; c.fetch = s; }
        }
        if (c.fetch) c.fetch.claim = c;
      }
      if (c.fetch && (c.fetch.state !== 'ground' || tg)) { if (c.fetch.claim === c) c.fetch.claim = null; c.fetch = null; }
      // ---- where to go ----
      let gx, gz, near, fast = 1;
      if (tg) {
        const dx = c.x - tg.x, dz = c.z - tg.z, d = Math.hypot(dx, dz) || 1;
        if (D.shot) { const k = D.keep; gx = tg.x + (dx / d) * k; gz = tg.z + (dz / d) * k; near = 1.5; }
        else { // close in, each to its own side of the foe
          const a = Math.atan2(dx, dz) + Math.sin(i * 2.3) * 0.6, k = tg.def.r + D.r + D.reach * 0.6;
          gx = tg.x + Math.sin(a) * k; gz = tg.z + Math.cos(a) * k; near = 0.35;
        }
      } else if (c.fetch) { gx = c.fetch.x; gz = c.fetch.z; near = 0.2; }
      else if (order === 'hold') {
        const H = this.holdAt, a = (i / Math.max(1, this.friends.length)) * Math.PI * 2;
        gx = H.x + Math.sin(a) * 1.6; gz = H.z + Math.cos(a) * 1.6; near = 0.4;
      } else {
        const [a, r] = (order === 'back' ? BACK_SLOTS : SLOTS)[i % 6], ang = this.armyFace + Math.PI + a;
        gx = P.x + Math.sin(ang) * r; gz = P.z + Math.cos(ang) * r; near = 0.5;
        fast = order === 'back' ? 1.35 : 1;
      }
      const dx = gx - c.x, dz = gz - c.z, d = Math.hypot(dx, dz);
      // left behind: hurry (up to half as fast again)
      if (toP > 5 && order !== 'hold') fast = Math.max(fast, Math.min(1.6, 1 + (toP - 5) / 8));
      const busy = c.state === 'wind';
      let vx = 0, vz = 0;
      if (d > near && !busy) {
        const s = D.speed * fast * (c.slow > 0 ? 0.6 : 1) * (inWater(c.x, c.z) && !D.fly ? 0.65 : 1) * Math.min(1, d / 1.2 + 0.25);
        vx = (dx / d) * s; vz = (dz / d) * s;
      }
      // out of the wizard's way: not in front of you when you move, and never on top of you
      const px = c.x - P.x, pz = c.z - P.z, pd = Math.hypot(px, pz) || 0.01;
      if (sp > 0.5 && !tg) {
        const fx = P.vx / sp, fz = P.vz / sp, ahead = px * fx + pz * fz, side = px * fz - pz * fx;
        if (ahead > -0.5 && ahead < 3.5 && Math.abs(side) < 1.4) { const s = side >= 0 ? 1 : -1; vx += fz * s * 4; vz += -fx * s * 4; }
      }
      if (pd < PLAYER_ROOM + D.r) { vx += (px / pd) * 3; vz += (pz / pd) * 3; }
      c.x += vx * dt; c.z += vz * dt;
      // apart from each other
      for (const o of this.friends) if (o !== c) { const ox = c.x - o.x, oz = c.z - o.z, od = Math.hypot(ox, oz), min = c.d.r + o.d.r + 0.15; if (od < min && od > 0.01) { c.x += (ox / od) * (min - od) * 0.5; c.z += (oz / od) * (min - od) * 0.5; } }
      // turn to face the way it goes, or its foe
      if (tg) c.face = turnTo(c.face, Math.atan2(tg.x - c.x, tg.z - c.z), dt * 10);
      else if (Math.hypot(vx, vz) > 0.3) c.face = turnTo(c.face, Math.atan2(vx, vz), dt * 8);
      // ---- the fight ----
      if (D.heal) this.creatureHeal(c, dt);
      else if (tg) this.creatureFight(c, tg, dt, g);
      if (c.state === 'rest' && (c.st -= dt) <= 0) c.state = 'move';
      // left far behind (a ladder, a fall, a fog wall): it comes to you (not on hold)
      if (order !== 'hold' && toP > 30) this.creatureTo(c, P.x - Math.sin(this.armyFace) * 2, P.z - Math.cos(this.armyFace) * 2);
      // a soul it touches is yours
      for (const s of this.souls) if (s.state === 'ground' && Math.hypot(s.x - c.x, s.z - c.z) < SOUL.grab + D.r) this.takeSoul(s, c);
      this.world.collide(c, D.r);
      // the pose
      c.strike = Math.max(0, c.strike - dt * 2.5);
      const mv = Math.min(1, Math.hypot(vx, vz) / D.speed);
      c.move += (mv - c.move) * Math.min(1, dt * 8);
      const y = heightAt(c.x, c.z) + (D.hop ? Math.abs(Math.sin(c.t * 10)) * 0.12 * c.move : 0);
      c.obj.position.set(c.x, y, c.z);
      c.obj.rotation.y = c.face;
      const wind = c.state === 'wind' ? Math.min(1, 1 - c.st / (D.wind * c.windK)) : -1;
      if (c.state === 'wind') setGlow(c.obj, 0.3 + wind * 0.7, D.color);
      else setGlow(c.obj, c.flash > 0 ? 0.9 : 0, c.flash > 0 ? 0xffffff : D.color);
      c.obj.userData.anim?.({ t: c.t, move: c.move, wind, strike: c.strike });
    });
  },

  /** Move a creature to a spot at once (catching up, through a fog wall) with a puff where it leaves and arrives. */
  creatureTo(c, x, z) {
    this.fx.poof(c.x, heightAt(c.x, c.z) + 0.6, c.z, c.d.color, 8, 0.08, 2);
    c.x = x; c.z = z; c.tg = null; c.state = 'move';
    this.world.collide(c, c.d.r);
    for (let k = 0; k < 6 && outside(c.x, c.z) > -0.3; k++) { c.x += (this.player.x - c.x) * 0.4; c.z += (this.player.z - c.z) * 0.4; }
    this.fx.poof(c.x, heightAt(c.x, c.z) + 0.6, c.z, c.d.color, 8, 0.08, 2);
  },

  /** A fighter's or sturdy one's blow (a wind-up with a glow in its colour, then the blow), or a ranged one's shot. */
  creatureFight(c, tg, dt, gentle) {
    const D = c.d, d = Math.hypot(tg.x - c.x, tg.z - c.z), edge = d - (tg.def?.r || 0.5) - D.r;
    if (c.state === 'move' && c.cool <= 0) {
      const ok = D.shot ? d < D.range && d > 2 : edge < D.reach;
      if (ok) { c.state = 'wind'; c.windK = 1; c.st = D.wind; }
    } else if (c.state === 'wind') {
      c.st -= dt;
      if (c.st > 0) return;
      c.strike = 1; c.state = 'rest'; c.st = D.rest; c.cool = D.rest;
      if (!tg.alive) return;
      if (D.shot) {
        const S = D.shot, y = heightAt(c.x, c.z) + (D.fly ? 1.1 : 0.6), dx = tg.x - c.x, dz = tg.z - c.z, l = Math.hypot(dx, dz) || 1;
        this.shoot({ from: 'army', x: c.x + (dx / l) * 0.5, z: c.z + (dz / l) * 0.5, y, vx: (dx / l) * S.v, vz: (dz / l) * S.v, dmg: S.dmg, r: S.r, color: D.color, slow: S.slow || 0, life: (D.range + 3) / S.v, home: tg, poise: D.poise });
        sfx(S.slow ? 'bubble' : 'ember', c, 0.6);
      } else if (edge < D.reach + 0.6) {
        const l = d || 1;
        this.hurt(tg, D.dmg, { x: ((tg.x - c.x) / l) * 0.8, z: ((tg.z - c.z) / l) * 0.8 }, false, { poise: D.poise, creature: true });
        this.fx.poof(tg.x, heightAt(tg.x, tg.z) + 0.7, tg.z, D.color, 5, 0.07, 1.6);
        this.armyStats.blows++;
      }
    }
  },

  /** A helper: every few seconds a soft glow heals the hurt round it (creatures most, you a little). */
  creatureHeal(c, dt) {
    const H = c.d.heal, P = this.player;
    if ((c.healT -= dt) > 0) return;
    const hurt = this.friends.filter((o) => o.hp < o.max && Math.hypot(o.x - c.x, o.z - c.z) < H.r);
    const you = P.hp < P.maxHp && Math.hypot(P.x - c.x, P.z - c.z) < H.r && this.state === 'play';
    if (!hurt.length && !you) { c.healT = 0.5; return; }
    c.healT = H.every; c.strike = 1;
    for (const o of hurt) { o.hp = Math.min(o.max, o.hp + H.ally); this.fx.poof(o.x, heightAt(o.x, o.z) + 0.8, o.z, 0xb8ffb0, 5, 0.06, 1.2); }
    if (you) { P.hp = Math.min(P.maxHp, P.hp + H.you); this.armyStats.healed += H.you; }
    this.fx.ring(c.x, heightAt(c.x, c.z), c.z, H.r * 0.5, 0xb8ffb0, 0.5);
    sfx('soul', c, 0.5);
  },

  /** A blow, a shot or a burst on a creature. Gentle: softer, like on you. A small one is knocked out of its wind-up. */
  hurtFriend(c, dmg) {
    if (!c.alive) return;
    if (this.gentle) dmg = Math.round(dmg * GENTLE.dmg);
    c.hp -= dmg; c.flash = 0.12;
    if (c.hp > 0) voice(c.kind, c, 'hurt');
    this.armyStats.taken += dmg;
    if (!c.d.steady && c.state === 'wind') { c.state = 'rest'; c.st = 0.35; setGlow(c.obj, 0); }
    if (c.hp <= 0) this.creatureDown(c);
  },

  /** A creature falls: it puffs into sparkles and leaves its souls (its price) on the ground to pick up. given: it was
   * given up at an altar (it turns into light, no souls). */
  creatureDown(c, given = false) {
    c.alive = false;
    this.scene.remove(c.obj);
    this.friends = this.friends.filter((q) => q !== c);
    if (c.fetch?.claim === c) c.fetch.claim = null;
    const y = heightAt(c.x, c.z);
    if (given) return;
    this.fx.poof(c.x, y + 0.5, c.z, c.d.color, 14, 0.1, 2.5);
    sfx('poof', c); voice(c.kind, c, 'down');
    this.releaseSoul(c.x, c.z, costOf(c.kind).souls, true); // (its price back: not more with the Soul Ring)
    this.armyStats.fallen++;
    this.tipOnce('fallen', t('tip.fallen'));
    this.saveArmy();
  },

  // ---------- souls on the ground ----------

  /** n souls drop to the ground round (x, z): walk over them (or let a creature that follows you fetch them). */
  releaseSoul(x, z, n, raw = false) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, r = n > 1 ? 0.3 + Math.random() * Math.min(1.8, 0.25 * n) : 0;
      const p = { x: x + Math.sin(a) * r, z: z + Math.cos(a) * r };
      this.world.collide(p, 0.3);
      this.addSoul(p.x, p.z, heightAt(x, z) + 1).raw = raw;
    }
    if (n > 0) this.tipOnce('souls', t('tip.souls'));
  },

  addSoul(x, z, y = null) {
    const obj = makeSoul();
    const gy = heightAt(x, z);
    obj.position.set(x, y ?? gy + 0.55, z);
    this.scene.add(obj);
    const s = { obj, x, z, t: Math.random(), state: y === null ? 'ground' : 'drop', y0: y ?? gy + 0.55 };
    this.souls.push(s);
    return s;
  },

  /** A soul is yours: counted now, and it flies to you (by: the creature that picked it up). */
  takeSoul(s, by = null) {
    if (s.state === 'fly') return;
    s.state = 'fly'; s.t = 0;
    if (s.claim?.fetch === s) s.claim.fetch = null;
    if (s.raw) this.save.souls++; // (a fallen creature's price back)
    else this.gainSoul(); // (a beaten foe's: the Soul Ring gives more, counted here once)
    if (by) this.armyStats.fetched++;
    sfx('soul');
    const k = this.pickKind();
    if (this.save.souls >= costOf(k).souls && this.friends.length === 0) this.tipOnce('summon', t('tip.summon'));
  },

  updateSouls(dt) {
    const P = this.player;
    for (let i = this.souls.length - 1; i >= 0; i--) {
      const s = this.souls[i], o = s.obj.position;
      s.t += dt;
      if (s.state === 'drop') {
        // a puff up, then it settles to float just above the ground
        const k = Math.min(1, s.t / 0.6), gy = heightAt(s.x, s.z) + 0.55;
        o.y = s.y0 + Math.sin(k * Math.PI) * 0.6 + (gy - s.y0) * k;
        if (k >= 1) s.state = 'ground';
      } else if (s.state === 'ground') {
        o.y = heightAt(s.x, s.z) + 0.55 + Math.sin(s.t * 2.4) * 0.1;
        const d = Math.hypot(P.x - s.x, P.z - s.z);
        if (d < SOUL.pick) this.takeSoul(s);
        else if (d < SOUL.pull && this.state === 'play') { const v = Math.min(d, 3 * dt); s.x += ((P.x - s.x) / d) * v; s.z += ((P.z - s.z) / d) * v; o.x = s.x; o.z = s.z; }
      } else {
        const tx = P.x - o.x, ty = P.y + 1 - o.y, tz = P.z - o.z, d = Math.hypot(tx, ty, tz);
        const v = Math.min(d, (6 + s.t * 12) * dt);
        o.x += (tx / (d || 1)) * v; o.y += (ty / (d || 1)) * v; o.z += (tz / (d || 1)) * v;
        if (d < 0.5) { this.scene.remove(s.obj); this.souls.splice(i, 1); }
      }
    }
    // the souls left where you faded: walk into them to get them back
    const p = this.save.pile;
    if (p && Math.hypot(P.x - p.x, P.z - p.z) < 1.6) {
      this.save.souls += p.n;
      this.hud.toast(t('toast.gotSouls', { n: p.n }));
      sfx('soul');
      this.save.pile = null;
      this.drawPile();
      this.store();
    }
    if (this.pileObj) this.pileObj.rotation.y += dt;
  },

  /** The souls still on the ground, for the save. */
  looseSouls() { return this.souls.filter((s) => s.state !== 'fly').slice(0, 120).map((s) => [Math.round(s.x * 10) / 10, Math.round(s.z * 10) / 10, ...(s.raw ? [1] : [])]); },
  loadSouls() {
    for (const s of this.souls) this.scene.remove(s.obj);
    this.souls = [];
    for (const [x, z, raw] of this.save.loose || []) this.addSoul(x, z).raw = !!raw;
  },
};

const PLAYER_ROOM = 0.9;
