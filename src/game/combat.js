import * as THREE from 'three';
import { t } from '../core/i18n.js';
import { sfx, rumble } from '../core/audio.js';
import { toon } from '../core/palette.js';
import { Wizard } from '../core/bean.js';
import { heightAt, inWater, shrineSeat, STREAM, LIB } from './world.js';
import { SUMMON } from './army.js';
import { RANK } from './bosses.js';

// The wizard's own fight (phase 1a of the rework): a staff and two spells, paid for with stamina and magic.
//
// Stamina pays for everything: a staff blow, the roll, sprinting, and every blow you block (by its weight). It comes
// back fast after a short pause, slowly while you hold your guard. With none left you cannot attack or roll, and a
// blocked blow breaks your guard. Staff blows commit you: a wind-up, the blow, a recovery; only the late part of a
// recovery can be cut short by a roll (or a block). Light blows chain (three, the last a sweep); the heavy one can be
// held to charge and breaks poise and shields. A blow right after sprinting or rolling is a running or a roll attack.
// A light blow on a staggered foe in front is a riposte, on an unaware or turned foe from behind a backstab.
// Block (hold) covers the front; raised just before a gold (parryable) blow lands, it parries. Spells cost magic, which
// comes back when you rest, a little with every staff blow that lands, and slowly by itself; a cast can be knocked out
// of your hands. Hits make you flinch; big ones knock you down (you cannot be hit again while you get up).

/** Gentle mode (pause menu or title): softer blows, slower wind-ups, a longer parry window, one more flask, and no
 * souls lost on fading. */
export const GENTLE = { dmg: 0.6, wind: 1.5, flasks: 1 };
export const PLAYER = { hp: 100, speed: 5.4, sprint: 8.2, r: 0.4, roll: 0.42, rollSpeed: 10, rollInv: 0.32, flasks: 3, heal: 38 };
export const STAM = { max: 100, regen: 46, regenBlock: 14, wait: 0.55, roll: 22, sprint: 17 };
export const MAGIC = { max: 100, trickle: 1.2, perHit: 5, perCrit: 10 };
/** The guard: front arc (cos), the share of a blow it takes off, the parry window, how soon a new window can open. */
export const GUARD = { arc: 0.26, absorb: 0.85, parry: 0.22, parryGentle: 0.32, parryCd: 0.55, breakStun: 1.0 };
/** How a hit on the wizard lands: a flinch (most), a knockdown (big blows: 20 or more, or marked knock). */
/** A flask: the whole sip (s), and how long is left of it when it heals (a hit before then spills it). */
export const DRINK = { t: 1.05, after: 0.45 };
export const HURT = { flinch: 0.32, flinchInv: 0.6, knock: 20, down: 0.75, getUp: 0.45 };
/**
 * The staff moves: wind (wind-up), act (the blow), rec (recovery), in seconds; dmg and poise (what it takes off a foe's
 * poise); stam (cost); reach (from the wizard to the foe's edge) and arc (the cosine of the half angle in front);
 * lunge (metres forward over the wind-up and the blow); next (the light chain). The heavy blow charges up to charge
 * seconds more (held), growing to dmgMax and poiseMax.
 */
export const ATK = {
  l1: { wind: 0.2, act: 0.12, rec: 0.4, dmg: 10, poise: 12, stam: 14, reach: 2.0, arc: 0.35, lunge: 0.7, next: 'l2' },
  l2: { wind: 0.17, act: 0.12, rec: 0.42, dmg: 11, poise: 12, stam: 14, reach: 2.0, arc: 0.35, lunge: 0.6, next: 'l3' },
  l3: { wind: 0.28, act: 0.16, rec: 0.6, dmg: 15, poise: 18, stam: 18, reach: 2.2, arc: -0.2, lunge: 0.5, next: 'l1' },
  heavy: { wind: 0.5, act: 0.16, rec: 0.62, dmg: 22, poise: 32, stam: 26, reach: 2.25, arc: 0.4, lunge: 0.6, charge: 0.7, dmgMax: 34, poiseMax: 50, heavy: true },
  run: { wind: 0.16, act: 0.16, rec: 0.5, dmg: 14, poise: 18, stam: 18, reach: 2.2, arc: 0.45, lunge: 2.0 },
  roll: { wind: 0.12, act: 0.12, rec: 0.45, dmg: 12, poise: 14, stam: 14, reach: 2.1, arc: 0.3, lunge: 1.0 },
  riposte: { wind: 0.26, act: 0.1, rec: 0.5, dmg: 45, poise: 99, stam: 0, reach: 2.6, arc: 0, lunge: 0.3, crit: true },
  backstab: { wind: 0.26, act: 0.1, rec: 0.5, dmg: 50, poise: 99, stam: 0, reach: 2.4, arc: 0, lunge: 0.4, crit: true },
};
const BUFFER = 0.35; // a press waits this long for its turn
const CHAIN_AT = 0.2; // the next light blow can start this far into a recovery
const CANCEL_AT = 0.5; // a roll or a block can cut a recovery this far in
const AFTER = 0.3; // a blow this soon after a roll or a sprint is a roll or running attack
const SPRINT_HOLD = 0.25; // the roll button held this long (moving) is a sprint; released sooner, a roll

export function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
export function turnTo(a, b, k) { return a + angDiff(b, a) * Math.min(1, k); }

export const CombatMixin = {
  makePlayer() {
    const model = new Wizard(this.color);
    return { model, x: 0, z: 0, y: 0, face: Math.PI, vx: 0, vz: 0, hp: PLAYER.hp, maxHp: PLAYER.hp, mana: MAGIC.max, stam: STAM.max, stamWait: 0, flasks: this.maxFlasks,
      roll: 0, rollDir: { x: 0, z: 1 }, inv: 0, stun: 0, reel: null, down: 0, getUp: 0, cd: [0, 0], cast: null, drink: 0, lock: null, speed: 0, manaToast: 0, rest: null,
      atk: null, buf: null, chainT: 0, lastLight: null, block: false, parryT: 0, parryCd: 0, sprint: false, dodgeT: 0, sprinted: false, afterRoll: 0, afterSprint: 0 };
  },

  updatePlayer(dt) {
    const P = this.player, I = this.input;
    // camera turn (mouse / right stick), except while locked on (the lock steers it, a flick switches)
    if (!P.lock) this.camYaw -= I.look.x;
    this.camPitch = Math.min(0.95, Math.max(0.12, this.camPitch + I.look.y));
    const { f, r } = this.camBasis();
    const mx = r.x * I.move.x + f.x * I.move.y, mz = r.z * I.move.x + f.z * I.move.y;
    const ml = Math.hypot(mx, mz);
    P.stun = Math.max(0, P.stun - dt);
    P.inv = Math.max(0, P.inv - dt);
    P.cd = P.cd.map((c) => Math.max(0, c - dt));
    P.parryT -= dt; P.parryCd -= dt; P.afterRoll -= dt; P.afterSprint -= dt; P.chainT -= dt;
    const ST = this.stats; // (levelling and gear: stats.js)
    P.mana = Math.min(ST.maxMana ?? MAGIC.max, P.mana + this.manaRegen(MAGIC.trickle) * dt); // magic only trickles back by itself (faster with each well you hold, and the stats' refill)
    this.mossMends(dt);
    P.stamWait -= dt;
    if (P.stamWait <= 0 && !P.sprint) P.stam = Math.min(ST.maxStam ?? STAM.max, P.stam + (P.block ? STAM.regenBlock : STAM.regen) * (ST.stamRegenMul ?? 1) * dt);
    P.manaToast -= dt;
    if (P.buf && (P.buf.t -= dt) <= 0) P.buf = null;
    // the lock: lost when the foe is beaten (the next one close by is taken), too far, or the rival yields
    if (P.lock && (!P.lock.alive || Math.hypot(P.lock.x - P.x, P.lock.z - P.z) > 24 || (P.lock.boss && P.lock.state !== 'duel'))) {
      const was = P.lock; P.lock = null;
      if (!was.alive) this.toggleLock(12);
    }
    if (I.pressed('lock')) this.toggleLock();
    else if (P.lock && I.flick) this.switchLock(I.flick);
    // presses wait a moment for their turn (a blow pressed during a recovery comes right after it)
    if (I.pressed('light')) P.buf = { what: 'light', t: BUFFER };
    if (I.pressed('heavy')) P.buf = { what: 'heavy', t: BUFFER };
    // the roll button: a tap rolls (on letting go), holding it while moving sprints
    if (I.held('dodge')) P.dodgeT += dt;
    if (I.released('dodge')) { if (P.dodgeT < SPRINT_HOLD && !P.sprinted) P.buf = { what: 'roll', t: BUFFER }; P.sprinted = false; }
    if (!I.held('dodge')) P.dodgeT = 0;
    P.sprint = false;
    const M = P.model;
    if (P.down > 0) {
      // knocked down: on the ground a moment, then getting up (you cannot be hit meanwhile)
      P.down -= dt;
      if (P.down <= 0) P.getUp = HURT.getUp;
    } else if (P.roll > 0) {
      // a roll: quick, through attacks (the start of it), costs stamina
      P.roll -= dt;
      if (P.roll <= 0) { this.fx.poof(P.x, P.y + 0.1, P.z, 0xb8a88a, 7, 0.1, 1.6); P.afterRoll = AFTER; if (this.stats.thump) this.rollThump(this.stats.thump); } // landing: a puff of dust
      const k = P.roll / PLAYER.roll, wade = (inWater(P.x, P.z) ? 0.8 : 1) * (this.stickyAt?.(P.x, P.z, true) ?? 1); // (the third rival's amber: a short roll)
      P.x += P.rollDir.x * PLAYER.rollSpeed * (0.4 + k) * wade * dt;
      P.z += P.rollDir.z * PLAYER.rollSpeed * (0.4 + k) * wade * dt;
    } else if (P.rest) {
      // resting by the fire: sit down at the seat facing it; moving (or any button) gets you up again
      P.rest.t += dt;
      const seat = shrineSeat(P.rest.s), k = Math.min(1, dt * 5);
      P.x += (seat.x - P.x) * k; P.z += (seat.z - P.z) * k; P.vx = P.vz = 0;
      P.face = turnTo(P.face, seat.face, dt * 8);
      this.camYaw = turnTo(this.camYaw, seat.face + Math.PI + 0.75, dt * 1.5); // round to the side: you, and the fire
      const act = ['dodge', 'light', 'heavy', 'block', 'cast1', 'cast2', 'summon', 'flask', 'lock'].some((b) => I.pressed(b));
      P.buf = null;
      if (P.rest.t > 0.3 && I.pressed('use') && this.shrineMenu) this.shrineMenu(); // (by the fire: grow stronger, change gear)
      else if (P.rest.t > 0.6 && (ml > 0.3 || act || I.pressed('use'))) this.standUp();
    } else if (P.getUp > 0) {
      P.getUp -= dt; // getting up off the ground: a moment before you move
    } else if (P.stun > 0) {
      // a flinch, a broken guard, a blow bounced off a shield: pushed back a little, no control
      if (P.reel) { P.x += P.reel.x * dt; P.z += P.reel.z * dt; P.reel.x *= 0.85; P.reel.z *= 0.85; }
    } else {
      // a ritual (a well, an altar): kneeling; moving or doing anything else stops it (a raised guard only pauses it)
      if (P.ritual && (ml > 0.3 || ['light', 'heavy', 'dodge', 'cast1', 'cast2', 'flask', 'summon', 'lock'].some((b) => I.pressed(b)))) this.stopRitual(I.pressed('summon') && P.ritual.kind === 'altar' && !this.altarCreature(P.ritual.site) ? 'call' : 'moved');
      // the guard: held up (not during a blow, except its late recovery); raising it opens the parry window
      const wantBlock = I.held('block') && !P.drink && !P.cast && (!P.atk || this.atkLate(P.atk, CANCEL_AT));
      if (wantBlock && !P.block) {
        P.atk = null; P.block = true;
        if (P.parryCd <= 0) { P.parryT = (this.gentle ? GUARD.parryGentle : GUARD.parry) + (this.stats.parryWin ?? 0); P.parryCd = GUARD.parryCd; }
      }
      if (!wantBlock) P.block = false;
      // sprinting: the roll button held while moving
      if (I.held('dodge') && P.dodgeT >= SPRINT_HOLD && ml > 0.3 && P.stam > 0 && !P.block && !P.atk && !P.cast && !P.drink) {
        P.sprint = true; P.sprinted = true; P.stam = Math.max(0, P.stam - STAM.sprint * dt); P.stamWait = 0.35; P.afterSprint = AFTER;
      }
      this.runBuffer(ml > 0.1 ? { x: mx / ml, z: mz / ml } : null);
      // spells, the flask, a shrine (a well, an altar)
      const near = this.nearUse();
      if (I.pressed('use') && near) near.act();
      else if (!P.atk && !P.cast && !P.drink && !P.block && !P.channel && !P.ritual) {
        if (I.pressed('cast1')) this.cast(0);
        else if (I.pressed('cast2')) this.cast(1);
        else if (I.pressed('flask')) this.drinkFlask();
      }
      let sp = P.sprint ? PLAYER.speed * PLAYER.sprint / PLAYER.speed : PLAYER.speed;
      if (P.block) sp *= 0.55;
      if (P.cast) sp *= 0.3;
      if (P.drink) sp *= 0.45;
      if (P.channel) sp *= SUMMON.slow; // calling a creature
      if (P.ritual) sp = 0;
      if (P.atk) sp = 0; // a blow moves you by its own lunge
      if (inWater(P.x, P.z)) sp *= 0.62; // wading is slow
      sp *= this.stickyAt?.(P.x, P.z) ?? 1; // (so is walking in the third rival's amber)
      P.vx = mx * sp; P.vz = mz * sp;
      P.x += P.vx * dt; P.z += P.vz * dt;
      // facing: the lock (strafing round it), else the way you walk
      if (!P.atk) {
        if (P.lock && !P.sprint) P.face = turnTo(P.face, Math.atan2(P.lock.x - P.x, P.lock.z - P.z), dt * 14);
        else if (ml > 0.1) P.face = turnTo(P.face, Math.atan2(mx, mz), dt * 12);
      }
    }
    if (P.atk) this.updateAttack(dt);
    if (P.cast) this.updateCast(dt);
    // the summon button: a tap picks the kind, holding it calls one (only when free to)
    this.summonInput(dt, !P.atk && !P.cast && !P.drink && !P.block && P.stun <= 0 && P.down <= 0 && P.getUp <= 0 && !(P.roll > 0) && !P.rest && !P.ritual);
    if (P.drink) {
      // the flask heals a little past halfway through the sip (a blow after that does not spill it); then the arm comes down
      P.drink -= dt;
      if (!P.drunk && P.drink <= DRINK.after) { P.drunk = true; P.hp = Math.min(P.maxHp, P.hp + (this.stats.flaskHeal ?? PLAYER.heal)); this.fx.poof(P.x, P.y + 1, P.z, 0xffe08a, 12, 0.1, 2); sfx('soul'); }
      if (P.drink <= 0) P.drink = 0;
    }
    if (P.down > 0 || P.getUp > 0 || P.stun > 0 || P.roll > 0 || P.rest) { P.vx = 0; P.vz = 0; }
    if (P.stam <= 0 && !this.save.tips.stamina) this.tipOnce('stamina', t('tip.stamina'));
    this.world.collide(P, PLAYER.r);
    P.y = heightAt(P.x, P.z);
    // rolling, the ball is as long as you are tall: it rides over the ground just ahead and behind, not into a slope
    if (P.roll > 0) for (const o of [-0.55, 0.55]) P.y = Math.max(P.y, heightAt(P.x + P.rollDir.x * o, P.z + P.rollDir.z * o));
    if (Math.abs(P.z - STREAM.z) < STREAM.w) P.y = Math.max(P.y, -0.2);
    P.speed = P.roll > 0 || P.atk ? 0 : Math.hypot(P.vx, P.vz);
    M.group.position.set(P.x, P.y, P.z);
    M.group.rotation.y = P.face;
    // ripples round your legs as you wade
    this.rippleT = (this.rippleT || 0) - dt;
    if (P.speed > 0.5 && this.rippleT <= 0 && inWater(P.x, P.z)) { this.fx.ring(P.x, LIB.water - 0.05, P.z, 0.8, 0xbfe6f0, 0.55); this.rippleT = 0.3; }
    // the pose: a blow, the guard, a flinch or a fall, the flask at the face
    M.drinkT = P.drink;
    M.swing = P.atk ? this.swingPose(P.atk) : null;
    M.guard = P.block ? 1 : 0;
    M.downT = P.down > 0 ? 1 : P.getUp > 0 ? P.getUp / HURT.getUp : 0;
    M.reelT = P.stun > 0 && !P.down ? P.stun : 0;
    M.sprint = P.sprint;
    M.update(dt, P.speed);
    if (P.hp < 60 && P.flasks > 0) this.tipOnce('flask', t('tip.flask'));
  },

  /** The Digger's Ring: a roll ends with a thump that takes balance from what stands next to you. */
  rollThump(poise) {
    const P = this.player;
    this.fx.ring(P.x, P.y, P.z, 2.2, 0xd8b078, 0.3); this.fx.poof(P.x, P.y + 0.1, P.z, 0xa88a60, 8, 0.12, 2.4); sfx('boom', P, 0.4);
    for (const e of this.targets()) { const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz) || 1; if (d - e.def.r < 2) this.hurt(e, 2, { x: (dx / d) * 0.8, z: (dz / d) * 0.8 }, false, { poise }); }
  },

  /** The Moss Ring: unhurt for a while, health grows back by itself, up to half. */
  mossMends(dt) {
    const P = this.player;
    if (P.hp < (P.hpWas ?? P.hp)) P.unhurt = 0; else P.unhurt = (P.unhurt || 0) + dt;
    if (this.stats.mend && P.unhurt > 5 && P.hp > 0 && P.hp < P.maxHp * 0.5) P.hp = Math.min(P.maxHp * 0.5, P.hp + this.stats.mend * dt);
    P.hpWas = P.hp;
  },

  /** Is the blow in the late part of its recovery (k: how far in)? */
  atkLate(A, k) { const D = A.def; return A.t >= D.wind + D.act + D.rec * k; },

  /** A waiting press: a blow, a heavy blow, a roll, when the wizard is free for it. */
  runBuffer(dir) {
    const P = this.player, B = P.buf;
    if (!B || P.cast?.t < P.cast?.wind || P.drink) return;
    if (P.channel) { if (B.what === 'roll') this.stopChannel(); else return; } // (a roll breaks off a call; a blow waits)
    if (B.what === 'roll') {
      if (P.atk && !this.atkLate(P.atk, CANCEL_AT)) return;
      if (P.stam <= 0) { P.buf = null; return; }
      P.buf = null;
      this.doRoll(dir);
      return;
    }
    if (P.cast) return;
    if (P.atk && !this.atkLate(P.atk, CHAIN_AT)) return;
    if (P.stam <= 0) { P.buf = null; this.noStamina(); return; }
    P.buf = null;
    if (B.what === 'heavy') { this.startAttack('heavy'); return; }
    // a light blow: a riposte or a backstab if one is open, else a running or a roll attack, else the chain
    const crit = this.findCrit();
    if (crit) { this.startAttack(crit.kind, crit.e); return; }
    if (P.afterSprint > 0 || P.sprint) { this.startAttack('run'); return; }
    if (P.afterRoll > 0) { this.startAttack('roll'); return; }
    const prev = P.atk?.def.next && ['l1', 'l2', 'l3'].includes(P.atk.id) ? P.atk.id : P.chainT > 0 ? P.lastLight : null;
    this.startAttack(prev ? ATK[prev].next : 'l1');
  },

  noStamina() {
    const P = this.player;
    if ((P.staminaToast || 0) < this.time) { this.hud.toast(t('toast.noStamina'), 1.4); P.staminaToast = this.time + 2; }
  },

  doRoll(dir) {
    const P = this.player;
    const d = dir || { x: -Math.sin(P.face), z: -Math.cos(P.face) };
    P.atk = null; P.block = false; P.cast = null; P.sprint = false;
    P.rollDir = d; P.roll = PLAYER.roll; P.inv = Math.max(P.inv, PLAYER.rollInv);
    P.stam = Math.max(0, P.stam - STAM.roll); P.stamWait = 0.6;
    if (dir) P.face = Math.atan2(d.x, d.z);
    P.model.roll(PLAYER.roll, !dir); // no direction: a roll backwards, away from what is in front
    this.fx.poof(P.x, P.y + 0.1, P.z, 0xb8a88a, 6, 0.1, 1.4);
    sfx('dodge');
  },

  /** A riposte (a staggered foe or rival in front, close) or a backstab (an unaware or turned foe, from behind). */
  findCrit() {
    const P = this.player, fx = Math.sin(P.face), fz = Math.cos(P.face);
    let best = null, bd = Infinity;
    for (const e of this.targets(true)) {
      const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz), edge = d - e.def.r;
      if (e.ripost > 0 && edge < 1.9 && (P.lock === e || (dx * fx + dz * fz) / (d || 1) > 0.3)) { if (d < bd) { bd = d; best = { kind: 'riposte', e }; } continue; }
      if (e.boss || edge > (e.def.hides ? 1.9 : 1.3)) continue;
      // behind it: the wizard is in the foe's back half, and it is not attacking or reeling
      const efx = Math.sin(e.face), efz = Math.cos(e.face), behind = (-dx * efx + -dz * efz) / (d || 1) < -0.35;
      const unaware = e.state === 'idle' || e.state === 'home', turned = behind && ['chase', 'rest', 'idle', 'home'].includes(e.state) && !e.def.noBackstab;
      // (a Gobbletome found out before it bites: from any side)
      if (e.def.hides && unaware ? (dx * fx + dz * fz) / (d || 1) > 0.5 && d < bd : edge < 1.3 && behind && (unaware || turned) && d < bd) { bd = d; best = { kind: 'backstab', e }; }
    }
    return best;
  },

  startAttack(id, crit = null) {
    const P = this.player, D = this.atkDef ? this.atkDef(id) : ATK[id]; // (the staff worn changes its timing and cost)
    P.stam = Math.max(0, P.stam - D.stam); if (D.stam) P.stamWait = STAM.wait;
    // aim: the crit's target, the lock, else a foe close in front (a little help)
    const tg = crit || P.lock || this.softTarget(4.5, 0.6);
    if (tg) P.face = Math.atan2(tg.x - P.x, tg.z - P.z);
    P.atk = { id, def: D, t: 0, charge: 0, hits: new Set(), target: tg, crit };
    P.block = false; P.sprint = false;
    if (['l1', 'l2', 'l3'].includes(id)) { P.lastLight = id; P.chainT = D.wind + D.act + D.rec + 0.45; }
    if (crit) {
      // the foe is held for the blow; the wizard cannot be hit meanwhile
      crit.held = D.wind + D.act + 0.25; crit.ripost = 0;
      P.inv = Math.max(P.inv, D.wind + D.act + D.rec);
      if (id === 'backstab') { this.stats.backstabs++; }
      else this.stats.ripostes++;
      sfx('warn');
    }
  },

  /** The foe nearest in front within range (cos > cosMin), for aiming. */
  softTarget(range, cosMin) {
    const P = this.player, fx = Math.sin(P.face), fz = Math.cos(P.face);
    let best = null, bd = Infinity;
    for (const e of this.targets()) {
      const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz);
      if (d < range && (dx * fx + dz * fz) / (d || 1) > cosMin && d < bd) { bd = d; best = e; }
    }
    return best;
  },

  updateAttack(dt) {
    const P = this.player, A = P.atk, D = A.def, I = this.input;
    // the heavy blow holds at the top while the button is held (charging), up to its limit
    if (D.charge && A.t >= D.wind - 0.12 && A.t < D.wind && I.held('heavy') && A.charge < D.charge && !A.released) {
      A.charge += dt;
      if (A.charge >= D.charge && !A.full) { A.full = true; this.fx.poof(P.x + Math.sin(P.face) * 0.3, P.y + 2.1, P.z + Math.cos(P.face) * 0.3, 0xfff0a0, 8, 0.07, 1.5); sfx('select'); }
    } else { A.released = A.released || (D.charge && !I.held('heavy')); A.t += dt; }
    const tg = A.target, lungeT = D.wind + D.act;
    // the wind-up turns towards the target, and the blow carries the wizard forward (not into the foe)
    if (A.t < D.wind && tg && (tg.alive ?? true)) P.face = turnTo(P.face, Math.atan2(tg.x - P.x, tg.z - P.z), dt * 10);
    if (A.t < lungeT) {
      const close = tg && Math.hypot(tg.x - P.x, tg.z - P.z) < (tg.def?.r || 0.5) + 0.9;
      if (!close) { const v = (D.lunge / lungeT) * (inWater(P.x, P.z) ? 0.7 : 1); P.x += Math.sin(P.face) * v * dt; P.z += Math.cos(P.face) * v * dt; }
    }
    if (A.t >= D.wind && !A.swung) { A.swung = true; sfx(D.heavy || D.crit ? 'heavySwing' : 'swing'); }
    if (A.t >= D.wind && A.t < D.wind + D.act + dt) this.staffHits(A);
    if (A.t >= D.wind + D.act + D.rec) P.atk = null;
  },

  /** The pose the model takes for a blow: the move, its phase and how far in. */
  swingPose(A) {
    const D = A.def;
    if (A.t < D.wind) return { kind: A.id, phase: 'wind', k: A.t / D.wind, charge: D.charge ? A.charge / D.charge : 0 };
    if (A.t < D.wind + D.act) return { kind: A.id, phase: 'act', k: (A.t - D.wind) / D.act, charge: 0 };
    return { kind: A.id, phase: 'rec', k: Math.min(1, (A.t - D.wind - D.act) / D.rec), charge: 0 };
  },

  /** The staff connects: each foe in reach and in the arc is struck once per blow. */
  staffHits(A) {
    const P = this.player, D = A.def, fx = Math.sin(P.face), fz = Math.cos(P.face);
    const ck = D.charge ? Math.min(1, A.charge / D.charge) : 0;
    for (const e of A.crit ? [A.crit] : this.targets(true)) {
      if (A.hits.has(e) || !e.alive) continue;
      const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz) || 0.01;
      if (d - e.def.r > D.reach + (D.crit ? 0 : this.stats.reach ?? 0)) continue;
      if ((dx * fx + dz * fz) / d < D.arc && d > e.def.r + 0.35) continue;
      A.hits.add(e);
      const ST = this.stats, dmg = (D.dmgMax ? D.dmg + (D.dmgMax - D.dmg) * ck : D.dmg) * (ST.staffMul ?? 1), poise = (D.poiseMax ? D.poise + (D.poiseMax - D.poise) * ck : D.poise) * (ST.poiseMul ?? 1);
      const push = D.crit ? 0.6 : D.heavy ? 3 : 1.4;
      const res = this.hurt(e, Math.round(dmg), { x: (dx / d) * push, z: (dz / d) * push }, false, { poise, staff: true, heavy: !!D.heavy, charged: ck > 0.95, crit: !!D.crit });
      const hx = P.x + (dx / d) * Math.min(d, 1.4), hz = P.z + (dz / d) * Math.min(d, 1.4), hy = P.y + 1.1;
      if (res === 'pass') continue;
      if (res === 'deflect') {
        // off the shield: sparks, a clang, and the wizard's arms bounce back
        this.fx.poof(hx, hy, hz, 0xfff0c0, 10, 0.06, 3.5);
        sfx('block');
        P.atk = null; P.stun = 0.38; P.reel = { x: -(dx / d) * 2, z: -(dz / d) * 2 };
        this.hitStop = Math.max(this.hitStop, 0.05);
        if (!this.save.tips.shield && !e.beast) this.tipOnce('shield', t('tip.shield'));
        return;
      }
      if (A.hits.size === 1) P.mana = Math.min(ST.maxMana ?? MAGIC.max, P.mana + (D.crit ? ST.manaCrit ?? MAGIC.perCrit : ST.manaHit ?? MAGIC.perHit));
      this.fx.poof(hx, hy, hz, D.crit ? 0xffd24a : 0xfff4d8, D.crit ? 18 : D.heavy ? 12 : 7, D.crit ? 0.09 : 0.06, D.crit ? 4 : 3);
      this.hitStop = Math.max(this.hitStop, D.crit ? 0.14 : D.heavy ? 0.09 : 0.05);
      if (D.crit || D.heavy) this.shake = Math.max(this.shake, D.crit ? 0.22 : 0.14);
      sfx(D.crit ? 'crit' : D.heavy ? 'heavyHit' : 'hit', e);
      if (D.crit) rumble(0.8, 0.5, 160); else if (D.heavy) rumble(0.5, 0.3, 100);
    }
  },

  toggleLock(auto = 0) {
    const P = this.player;
    if (P.lock && !auto) { P.lock = null; return; }
    const { f } = this.camBasis(), fx = auto ? Math.sin(P.face) : f.x, fz = auto ? Math.cos(P.face) : f.z;
    let best = null, bs = Infinity;
    for (const e of this.targets()) {
      const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz);
      if (d > (auto || 20)) continue;
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * fx + dz * fz) / (d || 1))));
      const s = d + ang * 8;
      if (s < bs) { bs = s; best = e; }
    }
    P.lock = best;
    if (best && !auto) sfx('select');
  },

  /** Switch the lock to the next foe to the left (-1) or right (1) of the locked one, as seen from the camera. */
  switchLock(dir) {
    const P = this.player, { f, r } = this.camBasis();
    const ang = (e) => Math.atan2((e.x - P.x) * r.x + (e.z - P.z) * r.z, (e.x - P.x) * f.x + (e.z - P.z) * f.z);
    const cur = ang(P.lock);
    let best = null, bd = Infinity;
    for (const e of this.targets()) {
      if (e === P.lock || Math.hypot(e.x - P.x, e.z - P.z) > 20) continue;
      const da = (ang(e) - cur) * dir;
      if (da > 0.02 && da < bd) { bd = da; best = e; }
    }
    if (best) { P.lock = best; sfx('select'); }
  },

  /** Foes you can fight now (and a rival, while the duel is on). */
  targets(all = false) {
    const list = this.foes.filter((f) => f.alive && (all || !this.hiding(f))); // (nothing aims at a pile of books, but a blow that lands on it lands (all): Gobbletomes)
    if (this.straw && this.inPractice(9)) list.push(this.straw); // (the practice ring: practice.js)
    if (this.boss.state === 'duel') list.push(this.boss);
    if (this.quill.state === 'duel') list.push(this.quill);
    if (this.third?.state === 'duel') list.push(this.third);
    for (const B of [this.echo, this.keeper]) if (B?.state === 'duel' && !B.away) list.push(B); // (inside the Soulspire)
    list.push(...this.beastParts(all)); // (a great beast: the parts of it that can be reached now: beasts.js)
    return list;
  },

  /** Where a spell aims: the locked foe, else a foe close to straight ahead (a little help), else straight ahead. */
  aim() {
    const P = this.player;
    if (P.lock) return { x: P.lock.x - P.x, z: P.lock.z - P.z, target: P.lock };
    const best = this.softTarget(22, Math.cos(0.45)), fx = Math.sin(P.face), fz = Math.cos(P.face);
    return best ? { x: best.x - P.x, z: best.z - P.z, target: best } : { x: fx, z: fz, target: null };
  },

  /** Start a spell: a wind-up (you are slowed and can be knocked out of it), then it goes off, and the magic is spent. */
  cast(i) {
    const P = this.player, sp = this.god.spells[i];
    if (P.cast || P.cd[i] > 0) return;
    if (P.mana < sp.mana) { if (P.manaToast <= 0) { this.hud.toast(t('toast.noMana'), 1.8); P.manaToast = 2; this.tipOnce('magic', t('tip.magic')); } return; }
    const wind = sp.kind === 'bolt' ? 0.28 : sp.wind + 0.2;
    P.cast = { sp, i, t: 0, wind, rec: 0.3, fired: false };
    P.model.cast(wind + 0.12);
    const a = this.aim();
    P.face = Math.atan2(a.x, a.z);
  },

  updateCast(dt) {
    const P = this.player, C = P.cast, sp = C.sp;
    C.t += dt;
    if (!C.fired && C.t < C.wind) { const a = this.aim(); P.face = turnTo(P.face, Math.atan2(a.x, a.z), dt * 10); }
    if (!C.fired && C.t >= C.wind) {
      C.fired = true;
      if (P.mana < sp.mana) { P.cast = null; return; }
      P.mana -= sp.mana; P.cd[C.i] = sp.cd;
      if (this.lastSpell && this.lastSpell !== sp) this.lastSpell2 = this.lastSpell;
      this.lastSpell = sp; // (Quill reads it, and, met last, the one before it)
      if (sp.kind === 'bolt') {
        const a = this.aim(), l = Math.hypot(a.x, a.z) || 1;
        P.face = Math.atan2(a.x, a.z);
        this.shoot({ from: 'player', x: P.x + (a.x / l) * 0.7, z: P.z + (a.z / l) * 0.7, y: P.y + 1.1, vx: (a.x / l) * sp.speed, vz: (a.z / l) * sp.speed, dmg: Math.round(sp.dmg * (this.stats.spellMul ?? 1)), r: sp.r, color: sp.color, slow: sp.slow || 0, life: 1.3, home: a.target });
        sfx(sp.id === 'ember' ? 'ember' : 'bubble');
      } else this.release(sp);
      if (C.i === 0 && !this.save.tips.lock) setTimeout(() => this.tipOnce('lock', t('tip.lock')), 2500);
    }
    if (C.t >= C.wind + C.rec) P.cast = null;
  },

  /** Flame Ring / Tide Wave go off. */
  release(sp) {
    const P = this.player, dmg = Math.round(sp.dmg * (this.stats.spellMul ?? 1));
    if (sp.kind === 'ring') {
      this.fx.ring(P.x, P.y, P.z, sp.radius, sp.color, 0.4);
      sfx('ring');
      for (const e of this.targets(true)) {
        const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz);
        if (d < sp.radius + e.def.r) this.hurt(e, dmg, { x: dx / (d || 1) * sp.push, z: dz / (d || 1) * sp.push }, true);
      }
    } else {
      const a = this.aim(), yaw = Math.atan2(a.x, a.z);
      P.face = yaw;
      this.fx.wave(P.x, P.y, P.z, yaw, sp.radius, sp.cone, sp.color);
      sfx('wave');
      for (const e of this.targets(true)) {
        const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz);
        const da = Math.abs(angDiff(Math.atan2(dx, dz), yaw));
        if (d < sp.radius + e.def.r && da < sp.cone + 0.15) this.hurt(e, dmg, { x: dx / (d || 1) * sp.push, z: dz / (d || 1) * sp.push }, true);
      }
      // the wave also knocks the foes' seeds and the rivals' bolts away
      for (const s of this.shots) if (s.from !== 'player' && Math.hypot(s.x - P.x, s.z - P.z) < sp.radius) s.life = 0;
    }
  },

  drinkFlask() {
    const P = this.player;
    if (P.flasks <= 0) { this.hud.toast(t('toast.noFlask')); return; }
    if (P.hp >= P.maxHp) return;
    P.flasks--; P.drink = DRINK.t; P.drunk = false;
  },

  shoot(s) {
    const obj = new THREE.Mesh(new THREE.SphereGeometry(s.r, 10, 8), toon(s.color, { emissive: s.color }));
    obj.position.set(s.x, s.y, s.z);
    this.scene.add(obj);
    this.shots.push({ ...s, obj });
  },

  updateShots(dt) {
    const P = this.player, list = this.shots;
    for (let i = list.length - 1; i >= 0; i--) {
      if (this.shots !== list) return; // the duel ended mid-loop (the rival yielded and the bolts were cleared)
      const s = list[i];
      // the player's bolts curve gently towards their target
      if (s.home?.alive && (s.from === 'player' || s.from === 'army')) {
        const dx = s.home.x - s.x, dz = s.home.z - s.z, d = Math.hypot(dx, dz) || 1, sp = Math.hypot(s.vx, s.vz);
        s.vx += ((dx / d) * sp - s.vx) * Math.min(1, dt * 1.6); s.vz += ((dz / d) * sp - s.vz) * Math.min(1, dt * 1.6);
      }
      s.x += s.vx * dt; s.z += s.vz * dt; s.life -= dt;
      s.obj.position.set(s.x, s.y, s.z);
      let hit = false;
      if (s.from === 'player' || s.from === 'army') {
        // a rival sometimes sidesteps a bolt she or he sees coming (shoot when they are busy casting)
        for (const B of [this.boss, this.quill, this.third]) if (B && s.from === 'player' && B.state === 'duel' && B.mode === 'duel' && !s.seen && Math.hypot(B.x - s.x, B.z - s.z) < 5) {
          s.seen = true;
          if (Math.random() < 0.3 && B.dodge <= 0) { const k = Math.random() < 0.5 ? 1 : -1, l = Math.hypot(s.vx, s.vz) || 1; B.dodge = 0.28; B.dodgeV = { x: (-s.vz / l) * k * 10, z: (s.vx / l) * k * 10 }; }
        }
        for (const e of this.targets(true)) if (Math.hypot(e.x - s.x, e.z - s.z) < e.def.r + s.r + 0.2) {
          if (e.def.shield && !(e.guardOff > 0) && this.facesShot(e, s)) {
            // the shield: a spark and a clang, no harm
            this.fx.poof(s.x, s.y, s.z, 0xfff0c0, 8, 0.06, 3); sfx('block', s); hit = true; break;
          }
          this.hurt(e, s.dmg, { x: s.vx * 0.05, z: s.vz * 0.05 }, false, { poise: s.poise ?? 6, creature: s.from === 'army' });
          if (s.slow) e.slow = s.slow;
          hit = true; break;
        }
      } else {
        const hitsP = Math.hypot(P.x - s.x, P.z - s.z) < PLAYER.r + s.r + 0.15;
        // a seed, an ink bolt or a rival's bolt: blockable from the front, never parryable
        if (hitsP) { const res = this.hurtPlayer(s.dmg, { x: s.vx * 0.04, z: s.vz * 0.04 }, { from: { x: s.x - s.vx * 0.05, z: s.z - s.vz * 0.05, shot: s.from }, weight: s.dmg * 1.3 + 4, by: s.by }); hit = res !== 'miss'; }
        else for (const f of this.friends) if (Math.hypot(f.x - s.x, f.z - s.z) < f.def.r + s.r) { this.hurtFriend(f, s.dmg); hit = true; break; }
      }
      if (heightAt(s.x, s.z) > s.y) hit = true; // into a slope
      if (hit || s.life <= 0) {
        if (hit) this.fx.poof(s.x, s.y, s.z, s.color, 6, 0.08, 2);
        this.scene.remove(s.obj); s.obj.geometry.dispose();
        list.splice(i, 1);
      }
    }
  },

  /** Is the shot coming at the foe's front (where its shield is)? */
  facesShot(e, s) {
    const fx = Math.sin(e.face), fz = Math.cos(e.face), dx = s.x - s.vx * 0.05 - e.x, dz = s.z - s.vz * 0.05 - e.z, d = Math.hypot(dx, dz) || 1;
    return (dx * fx + dz * fz) / d > 0.35;
  },

  /**
   * A blow at the wizard. o: from (where it comes from, for the guard; else the push's direction; neither: it falls
   * from above and cannot be blocked), parry (a gold blow), weight (stamina to block it; else from the damage), knock
   * (a knockdown whatever the damage), unblockable. Returns 'miss' (rolling, getting up), 'parry', 'block', 'guard'
   * (the guard broke), or 'hit'.
   */
  hurtPlayer(dmg, push, o = {}) {
    const P = this.player;
    if (P.inv > 0 || this.state !== 'play') return 'miss';
    this.standUp(true);
    dmg = Math.round(dmg * (this.rivals?.().some((B) => B.state === 'duel') ? this.nightDmg() : 1) * (1 + RANK.dmg * (this.rivals?.().find((B) => B.state === 'duel')?.rank || 0))); // (a rival met later hits as hard for the health you have by then)
    if (this.gentle) dmg = Math.round(dmg * GENTLE.dmg);
    // what it was, and what you were doing (if it fells you, the fade says so: lessons.js)
    const last = { who: 'foe', kind: 'hit', ...o.by, swinging: !!P.atk && !P.atk.def.crit, stuck: (this.stickyAt?.(P.x, P.z) ?? 1) < 1 };
    // where it comes from, and is that in front of the guard?
    let sx = null, sz = null;
    if (o.from) { sx = o.from.x - P.x; sz = o.from.z - P.z; } else if (push && Math.hypot(push.x, push.z) > 0.01) { sx = -push.x; sz = -push.z; }
    const sl = Math.hypot(sx ?? 0, sz ?? 0) || 1;
    const front = sx !== null && !o.unblockable && (sx * Math.sin(P.face) + sz * Math.cos(P.face)) / sl > GUARD.arc;
    const canGuard = !P.atk && !P.cast && !P.drink && P.stun <= 0 && P.down <= 0 && P.roll <= 0;
    if (front && canGuard && o.parry && P.parryT > 0) {
      // a parry: the guard came up just in time; the attacker is thrown off balance (the caller staggers it)
      P.parryT = 0;
      this.stats.parries++;
      const hx = P.x + (sx / sl) * 0.8, hz = P.z + (sz / sl) * 0.8;
      this.fx.poof(hx, P.y + 1.2, hz, 0xffd24a, 22, 0.09, 4.5);
      this.fx.ring(hx, P.y + 0.6, hz, 1.4, 0xffd24a, 0.3);
      sfx('parry'); rumble(0.2, 1, 110);
      this.hitStop = Math.max(this.hitStop, 0.12); this.shake = Math.max(this.shake, 0.12);
      P.model.parried();
      if (!this.save.tips.riposte) this.tipOnce('riposte', t('tip.riposte'));
      return 'parry';
    }
    if (front && canGuard && P.block) {
      const cost = Math.round(o.weight ?? dmg * 1.4 + 4);
      const hx = P.x + (sx / sl) * 0.7, hz = P.z + (sz / sl) * 0.7;
      if (P.stam >= cost) {
        // blocked: most of it is taken off, and it costs stamina
        P.stam -= cost; P.stamWait = 0.6;
        const chip = Math.round(dmg * (1 - GUARD.absorb));
        P.hp -= chip; this.lastHit = { ...last, kind: 'guard' };
        this.stats.blocks++;
        this.fx.poof(hx, P.y + 1.1, hz, 0xfff0c0, 9, 0.06, 3);
        sfx('block'); rumble(0.15, 0.3, 60);
        this.hitStop = Math.max(this.hitStop, 0.05);
        P.x -= (sx / sl) * 0.25; P.z -= (sz / sl) * 0.25;
        P.model.blockHit();
        if (o.parry && !this.save.tips.parry) this.tipOnce('parry', t('tip.parry'));
        if (P.hp <= 0) this.fadeOut();
        return 'block';
      }
      // the guard breaks: no stamina left to hold it; half the blow gets through and the wizard staggers
      this.stopChannel(true); this.stopRitual('hit');
      P.stam = 0; P.stamWait = 0.9; P.block = false;
      P.hp -= Math.round(dmg * 0.5); this.lastHit = { ...last, kind: 'guard' };
      this.stats.guardBreaks++;
      this.hits = (this.hits || 0) + 1;
      P.stun = GUARD.breakStun; P.reel = { x: -(sx / sl) * 2.5, z: -(sz / sl) * 2.5 }; P.inv = 0.3;
      this.fx.poof(hx, P.y + 1.1, hz, 0xffa060, 14, 0.07, 3.5);
      sfx('guardBreak'); rumble(0.8, 0.6, 220);
      this.composer.grade.uniforms.hurt.value = 0.7;
      this.shake = Math.max(this.shake, 0.2); this.hitStop = Math.max(this.hitStop, 0.08);
      P.model.hurt();
      this.tipOnce('guardBreak', t('tip.guardBreak'));
      if (P.hp <= 0) this.fadeOut();
      return 'guard';
    }
    P.hp -= dmg; this.lastHit = last;
    this.hits = (this.hits || 0) + 1; // tests: how often the wizard was hit
    this.stopChannel(true); this.stopRitual('hit'); // a hit breaks a call and a ritual
    this.composer.grade.uniforms.hurt.value = 1;
    this.shake = Math.max(this.shake, 0.22 + dmg / 80);
    this.hitStop = Math.max(this.hitStop, 0.06);
    P.atk = null; P.cast = null; P.drink = 0; P.block = false; P.buf = null; P.sprint = false;
    if (push) { P.x += push.x; P.z += push.z; }
    if (dmg >= HURT.knock || o.knock) {
      // knocked down: safe while on the ground and getting up
      P.down = HURT.down; P.inv = HURT.down + HURT.getUp + 0.15; P.stun = 0; P.reel = null;
      this.knocks = (this.knocks || 0) + 1;
    } else {
      P.stun = HURT.flinch; P.inv = HURT.flinchInv;
      P.reel = push ? { x: push.x * 2, z: push.z * 2 } : null;
    }
    P.model.hurt();
    sfx('hurt'); rumble(Math.min(1, 0.35 + dmg / 50), 0.3, dmg >= HURT.knock || o.knock ? 240 : 150);
    if (P.hp <= 0) this.fadeOut();
    return 'hit';
  },

  /**
   * Damage a foe, a rival or a creature of yours. push: a shove; big: a burst spell (breaks a wind-up, knocks a shield aside).
   * o: poise (what it takes off poise; else from big or 4), staff (a staff blow), heavy, charged, crit.
   * Returns 'deflect' (a light staff blow off the Stonewarden's shield), or 'hit'.
   */
  hurt(e, dmg, push = null, big = false, o = {}) {
    if (!e.alive) return 'miss';
    if (e.friend) { this.hurtFriend(e, dmg); return 'hit'; }
    if (e.beast) return this.hurtBeast(e, dmg, push, big, o);
    const P = this.player;
    // the Stonewarden's shield (and Morrow's raised staff): light staff blows from the front bounce off; a heavy blow
    // breaks the guard (the shield is knocked aside, Morrow staggers)
    const guarded = e.def.shield ? !(e.guardOff > 0) : e.boss && (e.mode === 'guard' || e.shell > 0); // (shell: Tansy's amber, all round her)
    if (guarded && o.staff && !o.crit) {
      const fx = Math.sin(e.face), fz = Math.cos(e.face), dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz) || 1;
      if (e.shell > 0 || (dx * fx + dz * fz) / d > 0.3) {
        if (!o.heavy) { if (!e.boss) this.foeAware(e); return 'deflect'; }
        dmg = Math.round(dmg * 0.6);
        if (e.boss) { e.hp -= dmg; e.flash = 0.12; this.rivalGuardBreak(e); return 'hit'; }
        e.guardOff = 3.5;
        sfx('guardBreak', e);
      }
    }
    if (big && e.def.shield) e.guardOff = 3; // the burst knocks the shield aside (the warden's pose shows it)
    if (e.armor) { dmg = e.armor(dmg, o); if (dmg <= 0) return 'miss'; } // (an echo, the keeper: spire.js, keeper.js)
    e.hp -= dmg;
    e.flash = 0.12;
    if (push) { e.push.x += push.x; e.push.z += push.z; }
    if (!o.staff) sfx('hit', e, o.creature ? 0.5 : 1);
    if (big) { this.hitStop = Math.max(this.hitStop, 0.07); this.shake = Math.max(this.shake, 0.18); }
    const poise = o.poise ?? (big ? 30 : 4);
    if (e.boss) {
      e.recent += o.crit ? 0 : o.staff ? dmg * 0.6 : o.creature ? dmg * 0.3 : dmg; // (pressed hard, a rival blinks away; ripostes do not count)
      if (e.hp <= 0) { (e.onYield ? e.onYield() : e === this.third ? this.thirdYields() : e === this.quill ? this.quillYields() : this.bossYields()); return 'hit'; }
      this.rivalHurt(e, poise, !!o.staff, !!o.heavy);
      return 'hit';
    }
    this.foeHurt(e, poise, big, o);
    if (e.hp <= 0) this.foeDown(e);
    return 'hit';
  },
};
