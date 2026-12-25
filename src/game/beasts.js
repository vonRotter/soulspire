import * as THREE from 'three';
import { t } from '../core/i18n.js';
import { sfx, rumble, step as footstep } from '../core/audio.js';
import { heightAt } from './terrain.js';
import { PLAYER, turnTo, angDiff } from './combat.js';
import { setGlow } from './models.js';
import { inWarn } from './fx.js';
import { makeMossback, makeWader, makeDigger, SHELL } from './beastmodels.js';
import './strings-beasts.js';

// The great beasts: one in each region, asleep in the middle of its emptiest ground. They bother nobody. A blow wakes
// one, and then it is the biggest fight outside the rivals' rings, with an idea of its own:
//   the Mossback (the ruins)   a hill that turns out to be a tortoise. The shell takes nothing. Each leg has a balance of
//                              its own; two legs off balance at the same time, and it rolls onto its back: open to all.
//                              Alone you run from leg to leg; with creatures you take one and they take another.
//   the Wader (the library)    a heron taller than a house. The staff reaches only its legs, which hardly feel it. Its
//                              beak stabs where you stand: roll, and it sticks in the ground, head and all. Now and then
//                              it flies up, and all you see is its shadow coming.
//   the Old Digger (terraces)  a blind mole who hunts by sound. What moves, he finds from below. When everyone is quite
//                              still (or walks with the guard up) he comes up to listen, and hears nothing coming.
// A beast is not killed: at the end it nods, gives you something, and goes back to sleep among flowers, for good. Run
// far away and it goes back to bed, whole again; so it does when you rest or fade.
//
// A beast has parts (a leg, the head, the belly), and those are what you lock on to and strike, and what your creatures
// go for: this.targets() lists the ones that can be reached now.

export const BEASTS = {
  mossback: { region: 'ruins', home: { x: -37, z: -157.5, face: -2.1 }, hp: 620, leash: 10, make: makeMossback, gear: 'moss', souls: 12, solid: { r: 2.75, h: 4 }, cam: 3.4, scale: 1.3 },
  wader: { region: 'library', home: { x: -228, z: -35, face: 0.5 }, hp: 560, leash: 12, make: makeWader, gear: 'beak', souls: 12, solid: { r: 0.6, h: 2.4 }, cam: 4.4 },
  digger: { region: 'terraces', home: { x: 82, z: 19, face: 2.4 }, hp: 640, leash: 13, make: makeDigger, gear: 'thump', souls: 12, solid: { r: 1.25, h: 2.6 }, cam: 1.8 },
};
/** How far from its bed you may be before it loses interest, how long that takes; more health for each creature with you. */
const LOSE = 27, LOSE_T = 2.5, HP_PER = 0.05;
/** The Mossback: a leg's balance, how long it stays buckled, how long it lies on its back. */
export const MOSS = { leg: 62, down: 13, downGentle: 18, down2: 10.5, open: 7.5, openGentle: 9.5, turn: 0.6, speed: 1.15, legHurt: 0.2,
  stomp: { wind: 1.05, r: 2.2, dmg: 26, army: 20 }, sit: { wind: 1.5, r: 5.4, dmg: 32, army: 24 }, rise: { wind: 1.25, r: 5.2, dmg: 26, army: 18 },
  bite: { wind: 0.9, dmg: 24, weight: 40, reach: 7.4 }, rocks: { n: 5, r: 1.5, wind: 1.15, dmg: 18, army: 12, every: 13 } };
/** The Wader: the stab (aim, then the circle), how long the beak is stuck, the kick, the wings, the flight. */
export const WADE = { speed: 3.3, legHurt: 0.22, bal: 105, near: 2.9, far: 8.2, stuck: 2.7, stuckGentle: 3.6, reel: 4.6,
  stab: { aim: 0.55, again: 0.26, wind: 0.62, r: 1.35, dmg: 27, army: 24 }, kick: { wind: 0.8, dmg: 20, weight: 34, reach: 3.5 }, wings: { wind: 1.0, r: 4.0, dmg: 17, army: 8, push: 4 },
  fly: { every: 19, rise: 0.9, hunt: 2.8, speed: 5.0, wind: 1.05, r: 3.1, dmg: 30, army: 24, high: 8 } };
/** The Old Digger: how fast he digs, how long silence lasts before he comes up, how long he listens; up and angry. */
export const DIG = { speed: 4.3, speed2: 5.4, still: 1.4, listen: [5.2, 4.4, 3.8], startle: [0.2, 0.13], gentle: 1.35, bal: 115, reel: 4.6, angry: 5.4, hurt: 0.5,
  burst: { wind: 0.85, r: 2.3, dmg: 27, army: 22 }, swipe: { wind: 0.82, dmg: 22, weight: 34, reach: 3.5 }, slam: { wind: 1.1, r: 3.7, dmg: 28, army: 20 }, clods: { wind: 0.75, dmg: 14, v: 11 } };
const GOLD = 0xffc93c, RED = 0xff5040;
const clamp01 = (k) => Math.max(0, Math.min(1, k)), ease = (a, b, k) => a + (b - a) * Math.min(1, k);

export const BeastMixin = {
  makeBeasts() {
    this.beasts = Object.entries(BEASTS).map(([id, D]) => {
      const obj = D.make(); obj.scale.setScalar(D.scale || 1); const B = { id, d: D, obj, x: D.home.x, z: D.home.z, face: D.home.face, state: 'sleep', t: 0, warns: [], parts: [], pose: {} };
      const part = (id, r, markY) => { const p = { beast: B, part: id, alive: false, x: B.x, z: B.z, face: 0, state: 'part', hp: 1, max: 1, push: { x: 0, z: 0 }, def: { r, noBackstab: true }, markY, bal: 1, max2: 1, ripost: 0, flash: 0 }; B.parts.push(p); return (B[id] = p); };
      if (id === 'mossback') { B.legs = [0, 1, 2, 3].map((i) => Object.assign(part(`leg${i}`, 0.7, 1.9), { i, bal: MOSS.leg, down: 0, k: 0, flash: 0 })); part('head', 0.9, 1.9); part('belly', 2.7, 3.2); part('shell', 2.7, 3.8); }
      else if (id === 'wader') { part('stilts', 0.75, 2.6); part('head', 0.65, 1.4); B.shadow = new THREE.Mesh(new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x0a0c14, transparent: true, opacity: 0, depthWrite: false })); this.scene.add(B.shadow); }
      else part('mole', 1.2, 2.9);
      B.bed = { beast: B, part: 'bed', alive: true, x: B.x, z: B.z, face: 0, state: 'part', hp: 1, max: 1, push: { x: 0, z: 0 }, def: { r: id === 'mossback' ? 3 : id === 'wader' ? 0.8 : 1.5, noBackstab: true }, ripost: 0 };
      this.scene.add(obj);
      return B;
    });
    this.resetBeasts();
  },

  /** All of them back in bed and whole (a rest, coming back after fading). Those at peace stay so. */
  resetBeasts() { for (const B of this.beasts || []) this.beastToBed(B); },
  beastToBed(B) {
    const H = B.d.home;
    this.dropWarns(B);
    Object.assign(B, { x: H.x, z: H.z, face: H.face, state: 'sleep', done: !!this.save.beasts?.[B.id], t: 0, lost: 0, relock: false, act: null, open: 0, cool: 1, bal: 0, stuck: 0, reel: 0, hp: B.d.hp, max: B.d.hp, fly: null, mode: null, told: {}, ear: null, earT: 0 });
    for (const p of B.parts) { p.alive = false; p.ripost = 0; }
    if (B.legs) for (const l of B.legs) { l.bal = MOSS.leg; l.down = 0; l.k = 0; }
    B.bed.x = H.x; B.bed.z = H.z;
    if (B.shadow) B.shadow.material.opacity = 0;
    B.pose = B.id === 'mossback' ? { sleep: 1, y: 1, flip: 0, bite: 0, low: 0, move: 0, reel: 0, jaw: 0, look: 0 } : B.id === 'wader' ? { tuck: 1, blink: 1, tip: { x: 0.25, y: 3.3, z: 2.0 }, pitch: 1.05, low: 0, wing: 0, up: 0, kneel: 0, kick: 0, move: 0, jaw: 0, flap: 0 } : { up: 0, snout: 1, ridge: 1.6, arm: [0, 0], swipe: 0, sit: 0, listen: 0, slam: 0, lean: 0 };
    setGlow(B.obj, 0);
  },

  /** The beast you fight now, or null. */
  beastNow() { return this.beasts?.find((B) => B.state === 'fight') || null; },

  /** The parts that can be struck now (all: also a sleeping one's back, and the shell). */
  beastParts(all) {
    const out = [];
    for (const B of this.beasts || []) {
      if (B.state === 'fight') { for (const p of B.parts) if (p.alive && (all || p.part !== 'shell')) out.push(p); } // (the shell last: a blow that finds a leg does not bounce)
      else if (all && B.state === 'sleep') out.push(B.bed);
    }
    return out;
  },

  // ---------- waking, losing interest, peace ----------

  wakeBeast(B) {
    const P = this.player, n = this.friends.length;
    B.state = 'wake'; B.t = 1.9; B.max = Math.round(B.d.hp * (1 + HP_PER * Math.min(6, n)) * this.nightHp()); B.hp = B.max;
    sfx('beast', B); this.shake = Math.max(this.shake, 0.6); rumble(0.6, 0.4, 500);
    const y = heightAt(B.x, B.z);
    for (let i = 0; i < 6; i++) { const a = i * 1.05; this.fx.poof(B.x + Math.sin(a) * 2, y + 0.3, B.z + Math.cos(a) * 2, 0x9a8a68, 8, 0.16, 2.2); }
    if (!P.lock) this.tipOnce('beast', t('tip.beast'));
  },
  beastFights(B) {
    B.state = 'fight'; B.cool = 0.9; B.lost = 0; B.flyT = 6; B.rockT = 6; B.listens = 0;
    this.hud.banner(t(`beast.${B.id}`).toUpperCase(), 'kindled', 2.4);
    if (B.legs) { for (const l of B.legs) l.alive = true; B.shell.alive = true; }
    if (B.id === 'wader') { B.stilts.alive = true; B.bal = WADE.bal; }
    if (B.id === 'digger') { B.mode = 'under'; B.stillT = 0; B.bal = DIG.bal; B.digT = 0; }
    this.tipOnce(B.id, t(`tip.${B.id}`));
  },
  beastLoses(B) {
    this.hud.setBoss(null); this.hud.toast(t('toast.beastGone', { name: t(`beast.${B.id}`) }), 3.5);
    this.dropWarns(B); setGlow(B.obj, 0);
    for (const p of B.parts) p.alive = false;
    if (this.player.lock?.beast === B) this.player.lock = null;
    B.state = 'home'; B.t = 9; B.act = null; B.open = 0; B.stuck = 0; B.reel = 0;
  },
  /** Its health is gone: it gives in. Nobody dies here. */
  beastYields(B) {
    this.hud.setBoss(null); this.dropWarns(B); setGlow(B.obj, 0);
    for (const p of B.parts) { p.alive = false; p.ripost = 0; }
    if (B.shadow) B.shadow.material.opacity = 0;
    if (this.player.lock?.beast === B) this.player.lock = null;
    B.state = 'yield'; B.t = 4.2; B.act = null; B.given = false;
    (this.save.beasts ??= {})[B.id] = true;
    sfx('stagger', B); this.shake = Math.max(this.shake, 0.35);
    this.store();
  },
  beastGives(B) {
    const P = this.player, y = heightAt(B.x, B.z), dx = P.x - B.x, dz = P.z - B.z, d = Math.hypot(dx, dz) || 1, r = (B.d.solid.r || 1) + 1.6;
    B.given = true; B.done = true;
    this.hud.banner(t('banner.beast'), 'kindled', 3.2); sfx('shrine');
    for (let i = 0; i < 5; i++) this.fx.poof(B.x + Math.sin(i * 1.3) * 1.6, y + 1 + i * 0.3, B.z + Math.cos(i * 1.3) * 1.6, [0xffb0c8, 0xfff0c0, 0xb8a0f0][i % 3], 12, 0.11, 2.6);
    this.releaseSoul(B.x + (dx / d) * r, B.z + (dz / d) * r, B.d.souls + (this.save.gear?.includes(B.d.gear) ? 20 : 0)); // (on a later night its gift is yours already: more souls)
    this.giveGear(B.d.gear, t(`beast.${B.id}`));
    this.hud.tip(t(`yield.${B.id}`), 7);
    this.store();
  },

  // ---------- a blow on a beast ----------

  /** A blow, a bolt or a burst on a part of a beast (from hurt()). 'deflect': it bounced off; 'pass': it does not count. */
  hurtBeast(e, dmg, push, big, o) {
    const B = e.beast;
    if (e.part === 'bed') {
      if (o.creature || B.state !== 'sleep') return 'pass';
      if (B.done) { this.fx.poof(B.x, heightAt(B.x, B.z) + 1.5, B.z, 0xffb0c8, 6, 0.09, 1.5); return 'pass'; } // (it sleeps well; only the flowers nod)
      this.wakeBeast(B); return 'hit';
    }
    if (B.state !== 'fight') return 'pass';
    const poise = (o.poise ?? (big ? 30 : 4));
    if (e.part === 'shell') {
      if (B.hitAt === this.time || !o.staff) return 'pass'; // (the same blow found a leg)
      if (!B.told.shell || this.time - B.told.shell > 9) { B.told.shell = this.time; this.hud.toast(t('toast.shell'), 2.5); }
      return 'deflect';
    }
    B.hitAt = this.time;
    let k = 1;
    if (B.id === 'mossback') {
      if (e.part === 'belly') k = o.creature ? 0.6 : 1;
      else if (e.part === 'head') k = o.creature ? 0.5 : 0.8;
      else { k = MOSS.legHurt; e.bal -= poise * (o.creature ? 1.25 : 1); e.flash = 0.14; e.wait = 3; if (e.bal <= 0) this.legBuckles(B, e); }
    } else if (B.id === 'wader') {
      if (e.part === 'stilts') { k = WADE.legHurt; if (o.staff && !B.told.legs && (B.told.n = (B.told.n || 0) + 1) > 4) { B.told.legs = true; this.hud.toast(t('toast.legs'), 3); } }
      else { k = B.reel > 0 ? (o.creature ? 0.7 : 1.2) : o.creature ? 0.55 : 1; if (!(B.reel > 0)) { B.bal -= poise; if (B.bal <= 0) this.beastReels(B, WADE.reel); } }
    } else {
      k = B.reel > 0 ? (o.creature ? 0.7 : 1.2) : B.mode === 'listen' ? (o.creature ? 0.6 : 1) : o.creature ? 0.35 : DIG.hurt;
      if (!(B.reel > 0)) { B.bal -= poise * (B.mode === 'listen' ? 0.35 : 1); if (B.bal <= 0) this.beastReels(B, DIG.reel); }
    }
    const took = Math.max(1, Math.round(dmg * k)); B.hp -= took; B.flash = 0.1;
    if (B.mode === 'listen' && (B.heard += took) > B.max * DIG.startle[B.phase - 1] * (this.gentle ? 1.5 : 1) && B.hp > 0) this.digStartles(B);
    if (!o.staff) sfx('hit', e, o.creature ? 0.5 : 1);
    if (big) { this.hitStop = Math.max(this.hitStop, 0.07); this.shake = Math.max(this.shake, 0.18); }
    if (B.hp <= 0) this.beastYields(B);
    return 'hit';
  },

  legBuckles(B, l) {
    l.alive = false; l.bal = 0; l.down = this.gentle ? MOSS.downGentle : B.hp < B.max * 0.5 ? MOSS.down2 : MOSS.down;
    sfx('stagger', l); sfx('boom', l); this.shake = Math.max(this.shake, 0.25);
    this.fx.poof(l.x, heightAt(l.x, l.z) + 0.5, l.z, 0xd8c8a0, 16, 0.13, 3); this.fx.ring(l.x, heightAt(l.x, l.z), l.z, 1.6, GOLD, 0.45);
    if (B.legs.filter((q) => q.down > 0).length >= 2 && !(B.open > 0)) this.mossFlips(B);
  },
  mossFlips(B) {
    this.dropWarns(B); setGlow(B.obj, 0);
    B.act = null; B.open = this.gentle ? MOSS.openGentle : MOSS.open; B.flips = (B.flips || 0) + 1; B.landed = false;
    for (const l of B.legs) l.alive = false; B.shell.alive = false; B.head.alive = false; B.low = 0;
    B.belly.alive = true; B.belly.ripost = B.open;
    if (this.player.lock?.beast === B) this.player.lock = B.belly;
    sfx('beast', B); this.tipOnce('mossflip', t('tip.mossflip'));
  },
  /** Off balance: the Wader's or the Digger's head is down, open to everyone, and to one great blow of yours. */
  beastReels(B, s) {
    this.dropWarns(B); setGlow(B.obj, 0);
    const p = B.id === 'wader' ? B.head : B.mole;
    this.beastLock(B, p);
    B.reel = s * (this.gentle ? 1.25 : 1); B.act = null; B.stuck = 0; B.bal = 0; p.alive = true; p.ripost = B.reel;
    if (B.id === 'digger') B.mode = 'reel'; else { B.bow = null; B.at = { ...this.beastAt(B, 0, 2.9) }; }
    sfx('stagger', B); sfx('boom', B); this.shake = Math.max(this.shake, 0.3);
    this.fx.poof(p.x, heightAt(p.x, p.z) + 1, p.z, 0xfff0a0, 16, 0.1, 2.6);
  },

  /** The lock follows the part that matters: from the Wader's legs to its head when the beak sticks, and back; and back on after a flight or a dive. */
  beastLock(B, part) { const P = this.player; if (P.lock?.beast === B || (B.relock && !P.lock)) P.lock = part; B.relock = false; },
  beastUnlock(B) { if (this.player.lock?.beast === B) { this.player.lock = null; B.relock = true; } },

  // ---------- shared: circles, golden blows, places ----------

  /** A point in the beast's own frame (x to its left, z ahead) out in the world. */
  beastAt(B, lx, lz) { const s = Math.sin(B.face), c = Math.cos(B.face); return { x: B.x + lx * c + lz * s, z: B.z - lx * s + lz * c }; },
  beastSees(B, q) { const dx = q.x - B.x, dz = q.z - B.z, s = Math.sin(B.face), c = Math.cos(B.face); return { x: dx * c - dz * s, z: dx * s + dz * c, d: Math.hypot(dx, dz), a: angDiff(Math.atan2(dx, dz), B.face) }; },
  dropWarns(B) { for (const w of B.warns) { w.t = w.life; w.done = null; } B.warns = []; },
  beastDmg(n) { return Math.round(n * this.nightDmg() * (1 + 0.06 * this.rivalRank())); },

  /** A red circle that fills and bursts. A: { wind, r, dmg, army, push }; then(): what follows. */
  beastBurst(B, x, z, A, { wind = A.wind, kind = 'circle', then = null, quiet = false } = {}) {
    const y = heightAt(x, z), w = this.fx.warn(x, y, z, A.r, wind * this.windK, () => {
      B.warns = B.warns.filter((q) => q !== w);
      if (this.state !== 'play' || B.state !== 'fight') return;
      const P = this.player;
      this.fx.ring(x, y, z, A.r, 0xff8060, 0.35); this.fx.poof(x, y + 0.2, z, 0xb8a080, 12, 0.14, 2.8);
      if (!quiet) { sfx('boom', { x, z }); this.shake = Math.max(this.shake, 0.3); }
      if (inWarn(w.warn, P.x, P.z, PLAYER.r * 0.6)) { const dx = P.x - x, dz = P.z - z, d = Math.hypot(dx, dz) || 1, k = A.push || 1.6; this.hurtPlayer(this.beastDmg(A.dmg), { x: (dx / d) * k, z: (dz / d) * k }, { unblockable: true, knock: A.dmg >= 24, by: { who: B.id, kind } }); }
      for (const c of [...this.friends]) if (inWarn(w.warn, c.x, c.z, c.def.r * 0.5)) this.hurtFriend(c, A.army);
      then?.();
    });
    B.warns.push(w);
    return w;
  },

  /** A golden blow in front, from (ox, oz) out to reach: 'parry' if it was parried. */
  beastBlow(B, A, reach, half) {
    const P = this.player, s = this.beastSees(B, P), fx = Math.sin(B.face), fz = Math.cos(B.face);
    for (const c of [...this.friends]) { const q = this.beastSees(B, c); if (q.d < reach && q.z > 0 && Math.abs(q.a) < half) this.hurtFriend(c, Math.round(A.dmg * 0.6)); }
    if (s.d > reach + PLAYER.r || Math.abs(s.a) > half) return 'miss';
    return this.hurtPlayer(this.beastDmg(A.dmg), { x: fx * 1.6, z: fz * 1.6 }, { from: B, parry: true, weight: A.weight, by: { who: B.id, kind: 'gold', held: false } });
  },
  /** The tell of a golden blow: it glows, and flashes a moment before it lands. */
  goldTell(B, a, at) {
    const k = clamp01(1 - a.t / a.dur);
    if (a.t <= 0.26 && !a.cue) { a.cue = true; this.fx.poof(at.x, at.y, at.z, 0xffe9a0, 10, 0.1, 1.4); sfx('glint', at); }
    setGlow(B.obj, a.t <= 0.26 ? 1.4 : k, GOLD);
  },
  redTell(B, a) { setGlow(B.obj, 0.2 + 0.8 * clamp01(1 - a.t / a.dur), RED); },

  /** Whom to go for: you most of the time, else a creature within reach. */
  beastVictim(B, far, share = 0.7) {
    const P = this.player, near = this.friends.filter((c) => Math.hypot(c.x - B.x, c.z - B.z) < far);
    if (near.length && (Math.random() > share || Math.hypot(P.x - B.x, P.z - B.z) > far)) return near[Math.floor(Math.random() * near.length)];
    return P;
  },
  beastCrowd(B, r) { return this.friends.filter((c) => Math.hypot(c.x - B.x, c.z - B.z) < r).length + (Math.hypot(this.player.x - B.x, this.player.z - B.z) < r ? 1 : 0); },
  /** Keep it on its ground: the walkable space, and not far from its bed. */
  beastHolds(B, r) {
    this.world.collide(B, r);
    const H = B.d.home, dx = B.x - H.x, dz = B.z - H.z, d = Math.hypot(dx, dz);
    if (d > B.d.leash) { B.x = H.x + (dx / d) * B.d.leash; B.z = H.z + (dz / d) * B.d.leash; }
  },

  // ---------- each frame ----------

  updateBeasts(dt) {
    const P = this.player;
    for (const B of this.beasts) {
      const d = Math.hypot(P.x - B.x, P.z - B.z);
      B.obj.visible = d < 110;
      if (!B.obj.visible && B.state === 'sleep') continue;
      B.pose.t = (B.pose.t || 0) + dt; B.flash = (B.flash || 0) - dt;
      if (B.state === 'sleep') this.beastSleeps(B, dt, d);
      else if (B.state === 'wake') this.beastWakes(B, dt);
      else if (B.state === 'home') this.beastGoesHome(B, dt);
      else if (B.state === 'yield') this.beastNods(B, dt);
      else {
        if (Math.hypot(P.x - B.d.home.x, P.z - B.d.home.z) > LOSE) { if ((B.lost += dt) > LOSE_T) this.beastLoses(B); } else B.lost = 0;
        if (B.state === 'fight') {
          B.cool -= dt; B.phase = B.hp > B.max * 0.5 ? 1 : 2;
          if (B.id === 'mossback') this.mossTurn(B, dt); else if (B.id === 'wader') this.waderTurn(B, dt); else this.diggerTurn(B, dt);
        }
        if (B.state === 'fight') this.hud.setBoss(t(`beast.${B.id}`), B.hp / B.max, this.beastBalance(B));
      }
      this.beastSolid(B);
      this.drawBeast(B);
    }
    this.camFar = ease(this.camFar || 0, this.beastNow()?.d.cam || 0, dt * 1.6);
  },
  /** (behind menus and dialogs they only breathe) */
  beastsIdle(dt) { for (const B of this.beasts || []) if (B.obj.visible) { B.pose.t = (B.pose.t || 0) + dt; this.drawBeast(B); } },

  drawBeast(B) {
    const p = B.pose;
    p.done = B.done;
    B.obj.position.set(B.x, heightAt(B.x, B.z), B.z); B.obj.rotation.y = B.face;
    if (B.legs) p.down = B.legs.map((l) => l.k);
    B.obj.userData.anim(p);
    if (B.flash > 0) for (const m of B.obj.userData.glow) { m.emissive.setHex(0xffe8d0); m.emissiveIntensity = 0.1; } // (faint: a whole white giant would blind)
    else if (!B.act && B.state !== 'sleep') setGlow(B.obj, 0);
    if (B.legs) B.legs.forEach((l, i) => { const m = B.obj.userData.legGlow[i], a = B.act; if (l.flash > 0) { m.emissive.setHex(0xffe8d0); m.emissiveIntensity = 0.3; } else if (a?.id === 'stomp' && a.leg === l) { m.emissive.setHex(RED); m.emissiveIntensity = 0.9 * clamp01(1 - a.t / a.dur); } else { m.emissive.setHex(GOLD); m.emissiveIntensity = l.down > 0 ? 0.35 + 0.2 * Math.sin(this.time * 6) : l.alive ? 0.3 * (1 - l.bal / MOSS.leg) : 0; } });
  },

  /** Nobody walks through it. */
  beastSolid(B) {
    const S = B.d.solid, out = [];
    if (B.id === 'mossback') { out.push([B.x, B.z, S.r]); if (B.state !== 'sleep' && !(B.open > 0)) for (const l of B.legs) out.push([l.x, l.z, 0.62]); }
    else if (B.id === 'wader') { if (!B.fly) out.push([B.x, B.z, S.r]); }
    else if (B.state !== 'fight' || !['under', 'burst'].includes(B.mode)) out.push([B.x, B.z, S.r]);
    B.solid = !B.fly && out.length ? S : null;
    for (const [x, z, r] of out) for (const q of [this.player, ...this.friends]) {
      const qr = q === this.player ? PLAYER.r : q.def.r * 0.8, dx = q.x - x, dz = q.z - z, d = Math.hypot(dx, dz), min = r + qr;
      if (d < min && d > 1e-3) { q.x = x + (dx / d) * min; q.z = z + (dz / d) * min; }
    }
  },

  beastSleeps(B, dt, d) {
    if (d > 26) return;
    if ((B.snore = (B.snore ?? 1) - dt) > 0) return;
    B.snore = 3.6; sfx('snore', B);
    const h = this.beastAt(B, 0, B.id === 'digger' ? 0.3 : B.id === 'wader' ? 1.6 : 3.6), y = heightAt(h.x, h.z) + (B.id === 'wader' ? 2.6 : B.id === 'digger' ? 1.4 : 0.5);
    this.fx.poof(h.x, y, h.z, 0xe8f0ff, 3, 0.09, 0.7);
  },

  beastWakes(B, dt) {
    B.t -= dt; const k = clamp01(1 - B.t / 1.9), p = B.pose, P = this.player;
    this.shake = Math.max(this.shake, 0.12);
    B.face = turnTo(B.face, Math.atan2(P.x - B.x, P.z - B.z), dt * (B.id === 'mossback' ? 0.8 : 3));
    if (B.id === 'mossback') { p.sleep = clamp01(1 - k * 1.3); p.jaw = Math.sin(k * Math.PI); if (B.legs) this.placeLegs(B); }
    else if (B.id === 'wader') { p.tuck = 1 - k; p.blink = 1 - k * 2; p.wing = Math.sin(k * Math.PI); p.flap = (p.flap || 0) + dt * 14; p.jaw = k > 0.5 ? 1 : 0; this.aimHead(B, { x: 0, y: 5.3, z: 2.6 }, 0, 0, dt * 5); }
    else { p.snout = clamp01(1 - k * 2.5); p.ridge = ease(p.ridge, 1, dt * 3); }
    if (B.t <= 0) this.beastFights(B);
  },

  beastGoesHome(B, dt) {
    const H = B.d.home, dx = H.x - B.x, dz = H.z - B.z, d = Math.hypot(dx, dz), sp = B.id === 'mossback' ? 2 : 4, p = B.pose;
    B.t -= dt;
    if (d > 0.4 && B.t > 0) {
      B.face = turnTo(B.face, Math.atan2(dx, dz), dt * 3); B.x += (dx / d) * Math.min(d, sp * dt); B.z += (dz / d) * Math.min(d, sp * dt);
      p.move = 1; p.flip = ease(p.flip || 0, 0, dt * 4); p.y = 1; p.up = ease(p.up || 0, 0, dt * 5); p.wing = ease(p.wing || 0, 0, dt * 4); p.lift = null; p.low = 0;
      if (B.id === 'wader') { this.aimHead(B, { x: 0, y: 5.1, z: 2.9 }, 0.1, 0, dt * 4); p.kneel = 0; } if (B.id === 'digger') p.ridge = 1;
      if (B.legs) { for (const l of B.legs) l.k = ease(l.k, 0, dt * 3); this.placeLegs(B); }
      return;
    }
    this.fx.poof(H.x, heightAt(H.x, H.z) + 0.6, H.z, 0x9a8a68, 16, 0.16, 2.2);
    this.beastToBed(B);
  },

  /** It gives in: a nod, a gift, and back to sleep where it is. */
  beastNods(B, dt) {
    B.t -= dt; const p = B.pose, k = clamp01(1 - B.t / 4.2);
    B.face = turnTo(B.face, Math.atan2(this.player.x - B.x, this.player.z - B.z), dt * 1.2);
    if (B.id === 'mossback') { p.flip = ease(p.flip, 0, dt * 3); p.y = ease(p.y, 1, dt * 3); p.bite = 0; p.lift = null; p.reel = 0; for (const l of B.legs) l.k = ease(l.k, 0, dt * 2); this.placeLegs(B); p.low = k < 0.75 ? Math.sin(clamp01((k - 0.25) / 0.5) * Math.PI) : 0; p.sleep = clamp01((k - 0.78) / 0.22); p.move = 0; p.blink = k > 0.7 ? 1 : 0; }
    else if (B.id === 'wader') { B.fly = null; p.up = ease(p.up, 0, dt * 4); p.kneel = ease(p.kneel, 0, dt * 3); p.wing = k < 0.3 ? 1 - k * 3 : 0; p.kick = 0; p.move = 0; p.jaw = 0; const nod = k > 0.3 && k < 0.7; this.aimHead(B, k > 0.75 ? { x: 0.25, y: 3.3, z: 2.0 } : nod ? { x: 0, y: 2.2, z: 3.4 } : { x: 0, y: 5.1, z: 2.9 }, k > 0.75 ? 1.05 : nod ? 0.9 : 0.1, nod ? 0.5 : 0, dt * 4); p.tuck = clamp01((k - 0.8) / 0.2); p.blink = p.tuck; }
    else { p.ridge = k > 0.8 ? 1.6 * ((k - 0.8) / 0.2) : 0; p.up = k < 0.7 ? ease(p.up, 1, dt * 5) : ease(p.up, 0, dt * 6); p.sit = 0; p.listen = 0; p.slam = 0; p.lean = k > 0.25 && k < 0.65 ? 1 : 0; p.arm = [0, k > 0.25 && k < 0.65 ? 0.5 + 0.2 * Math.sin(this.time * 9) : 0]; p.swipe = 0; if (k > 0.8) { p.up = 0; p.snout = 1; } }
    if (k > 0.45 && !B.given) this.beastGives(B);
    if (B.t <= 0) { const { x, z, face } = B; this.beastToBed(B); Object.assign(B, { x, z, face, done: true }); B.bed.x = x; B.bed.z = z; } // (tomorrow it is back in its own bed)
  },

  beastBalance(B) {
    if (B.id === 'mossback') { if (B.open > 0) return 0; const l = this.player.lock?.beast === B && B.legs.includes(this.player.lock) ? this.player.lock : B.legs.reduce((a, b) => (b.alive && b.bal < a.bal ? b : a), B.legs.find((q) => q.alive) || B.legs[0]); return l.bal / MOSS.leg; }
    if (B.reel > 0) return 0;
    return clamp01(B.bal / (B.id === 'wader' ? WADE.bal : DIG.bal));
  },

  // ---------- the Mossback ----------

  placeLegs(B) { for (const l of B.legs) Object.assign(l, this.beastAt(B, (l.i % 2 ? 1 : -1) * SHELL.legX * 1.12 * B.d.scale, (l.i < 2 ? 1 : -1) * SHELL.legZ * 1.1 * B.d.scale)); },

  mossTurn(B, dt) {
    const P = this.player, p = B.pose, a = B.act, see = this.beastSees(B, P), g = this.gentle;
    this.placeLegs(B);
    Object.assign(B.shell, { x: B.x, z: B.z }); Object.assign(B.belly, { x: B.x, z: B.z }); Object.assign(B.head, this.beastAt(B, 0, 5.4));
    for (const l of B.legs) {
      l.flash -= dt; l.k = ease(l.k, l.down > 0 && !(B.open > 0) ? 1 : 0, dt * 7);
      if (l.down > 0) { l.down -= dt; if (l.down <= 0 && !(B.open > 0)) { l.down = 0; l.bal = MOSS.leg; l.alive = true; sfx('notice', l); } }
      else if ((l.wait = (l.wait || 0) - dt) <= 0) l.bal = Math.min(MOSS.leg, l.bal + 7 * dt);
    }
    // on its back: open to everyone; then it rocks, and rolls over with a bang
    if (B.open > 0) {
      B.open -= dt; p.move = 0; p.lift = null; p.bite = 0; p.low = 0; p.jaw = 0.5 + 0.5 * Math.sin(this.time * 5);
      p.flip = ease(p.flip, 1, dt * 5); p.y = 1;
      if (!B.landed && p.flip > 0.93) { B.landed = true; sfx('boom', B); this.shake = Math.max(this.shake, 0.55); rumble(0.9, 0.5, 260); for (let i = 0; i < 7; i++) this.fx.poof(B.x + Math.sin(i * 0.9) * 2.4, heightAt(B.x, B.z) + 0.2, B.z + Math.cos(i * 0.9) * 2.4, 0xb8a080, 8, 0.17, 2.6); }
      if (B.open < MOSS.rise.wind * this.windK && !B.rising) { B.rising = true; this.beastBurst(B, B.x, B.z, MOSS.rise, { kind: 'around' }); sfx('red', B); }
      p.reel = B.rising ? 1 : 0;
      if (B.open <= 0) {
        B.rising = false; B.belly.alive = false; B.belly.ripost = 0; B.shell.alive = true; B.cool = 1.4; p.reel = 0;
        for (const l of B.legs) { l.down = 0; l.bal = MOSS.leg; l.alive = true; }
        if (P.lock === B.belly) P.lock = B.legs.reduce((m, l) => (Math.hypot(l.x - P.x, l.z - P.z) < Math.hypot(m.x - P.x, m.z - P.z) ? l : m));
      }
      return;
    }
    p.flip = ease(p.flip, 0, dt * 6); p.sleep = 0; p.blink = 0; p.look = ease(p.look, Math.max(-0.7, Math.min(0.7, see.a)), dt * 3);
    if ((B.low = (B.low || 0) - dt) > 0) { p.low = ease(p.low, 1, dt * 9); p.move = 0; p.bite = ease(p.bite, 0.4, dt * 8); if (B.low - dt <= 0) B.head.alive = false; return; } // (a parried bite: its chin on the ground)
    B.head.alive = false; p.low = ease(p.low, 0, dt * 6);
    B.rockT -= dt;
    if (a) {
      a.t -= dt; const k = clamp01(1 - a.t / a.dur); p.move = ease(p.move, 0, dt * 8);
      if (a.id === 'stomp') { p.lift = { i: a.leg.i, k: a.t > 0.12 ? Math.min(1, k * 1.6) : Math.max(0, a.t / 0.12) }; }
      else if (a.id === 'sit') { this.redTell(B, a); p.y = a.t > 0.14 ? 1 + 0.22 * Math.min(1, k * 1.4) : ease(p.y, 0.1, dt * 22); }
      else if (a.id === 'rocks') { this.redTell(B, a); p.reel = 6 * Math.sin(k * Math.PI); }
      else if (a.id === 'bite') {
        const h = this.beastAt(B, 0, 4.7); this.goldTell(B, a, { ...h, y: heightAt(h.x, h.z) + 2.4 });
        p.bite = a.t > 0.08 ? -Math.min(1, k * 1.5) : 1; p.jaw = k; if (a.t > 0.25) B.face = turnTo(B.face, Math.atan2(P.x - B.x, P.z - B.z), dt * 1.1);
      }
      if (a.t <= 0) this.mossActs(B, a);
      return;
    }
    p.lift = null; p.bite = ease(p.bite, 0, dt * 7); p.y = ease(p.y, 1, dt * (B.cool > 0.6 && p.y < 0.6 ? 1.2 : 5)); p.jaw = ease(p.jaw, 0, dt * 5); p.reel = 0;
    // it turns towards you, slowly, and walks (with a leg buckled it only turns)
    const lame = B.legs.some((l) => l.down > 0), far = see.d > 4.8, turn = MOSS.turn * (B.phase === 2 ? 1.35 : 1) * (lame ? 0.6 : 1);
    B.face += Math.max(-turn * dt, Math.min(turn * dt, see.a));
    const go = far && !lame && Math.abs(see.a) < 1 ? MOSS.speed * (B.phase === 2 ? 1.3 : 1) * (g ? 0.85 : 1) : 0;
    B.x += Math.sin(B.face) * go * dt; B.z += Math.cos(B.face) * go * dt; this.beastHolds(B, 2);
    p.move = ease(p.move, go || Math.abs(see.a) > 0.15 ? 1 : 0, dt * 4);
    if (p.move > 0.4 && (B.stepT = (B.stepT || 0) - dt) <= 0) { B.stepT = 0.92; footstep('heavy', B, 1); this.shake = Math.max(this.shake, 0.05); }
    if (B.cool > 0) return;
    const crowd = this.beastCrowd(B, 4.9), v = this.beastVictim(B, 5.6, 0.6), q = this.beastSees(B, v), legs = B.legs.filter((l) => !(l.down > 0)), near = legs.reduce((m, l) => (Math.hypot(l.x - v.x, l.z - v.z) < Math.hypot(m.x - v.x, m.z - v.z) ? l : m), legs[0]);
    const can = [];
    if (near && Math.hypot(near.x - v.x, near.z - v.z) < 2.5) can.push('stomp', 'stomp');
    if (crowd && B.last !== 'sit' && (crowd >= 3 || see.d < 4.2)) can.push('sit');
    if (q.z > 0 && Math.abs(see.a) < 0.62 && see.d < MOSS.bite.reach && see.d > 3.4) can.push('bite', 'bite');
    if (B.phase === 2 && B.rockT <= 0) { can.length = 0; can.push('rocks'); }
    if (!can.length) { B.cool = 0.25; return; }
    const id = can[Math.floor(Math.random() * can.length)]; B.last = id;
    B.act = { id, dur: MOSS[id].wind * this.windK, t: MOSS[id].wind * this.windK, leg: near };
    if (id === 'stomp') { sfx('red', near); this.beastBurst(B, near.x, near.z, MOSS.stomp); }
    else if (id === 'sit') { sfx('red', B); this.beastBurst(B, B.x, B.z, MOSS.sit, { kind: 'around' }); }
    else if (id === 'rocks') { B.rockT = MOSS.rocks.every; sfx('floor', B); this.mossRocks(B); }
    else sfx('gold', B);
  },
  mossActs(B, a) {
    setGlow(B.obj, 0); B.act = null;
    const w = B.phase === 2 ? 0.75 : 1;
    if (a.id === 'bite') {
      const P = this.player, h = this.beastAt(B, 0, 4.2); sfx('heavySwing', h);
      const res = this.beastBlow(B, MOSS.bite, MOSS.bite.reach, 0.42);
      B.cool = 1.3 * w;
      if (res === 'parry') { // (thrown back: the front leg on your side gives way under it, and its chin is on the ground)
        const s = this.beastSees(B, P), l = B.legs[s.x > 0 ? 1 : 0].alive ? B.legs[s.x > 0 ? 1 : 0] : B.legs[s.x > 0 ? 0 : 1];
        B.low = 2.4; B.head.alive = true; Object.assign(B.head, this.beastAt(B, 0, 5.4));
        if (l.alive) { l.bal -= MOSS.leg * 0.75; l.flash = 0.3; l.wait = 4; if (l.bal <= 0) this.legBuckles(B, l); }
      }
      return;
    }
    B.cool = (a.id === 'sit' ? 2.0 : a.id === 'rocks' ? 1.2 : 1.25) * w;
    if (a.id === 'stomp' && B.phase === 2 && !a.again && Math.random() < 0.55) { // (a second foot, on the other side)
      const o = B.legs.filter((l) => l !== a.leg && !(l.down > 0)); const l = o[Math.floor(Math.random() * o.length)];
      if (l) { const dur = MOSS.stomp.wind * 0.72 * this.windK; B.act = { id: 'stomp', dur, t: dur, leg: l, again: true }; this.beastBurst(B, l.x, l.z, MOSS.stomp, { wind: MOSS.stomp.wind * 0.72 }); sfx('red', l); }
    }
  },
  /** It shakes itself, and stones roll off its back: circles round it, one where you are. */
  mossRocks(B) {
    const P = this.player, A = MOSS.rocks, spots = [{ x: P.x + P.vx * 0.3, z: P.z + P.vz * 0.3 }];
    for (let i = 1; i < A.n; i++) { const an = B.face + (i / A.n) * 6.28 + Math.random() * 0.8, r = 4.4 + Math.random() * 3.2; spots.push({ x: B.x + Math.sin(an) * r, z: B.z + Math.cos(an) * r }); }
    spots.forEach((s, i) => { const wind = A.wind + i * 0.16; this.throwRock(B, s, wind * this.windK); this.beastBurst(B, s.x, s.z, A, { wind }); });
  },
  throwRock(B, to, dur) {
    const m = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 0), this.rockMat ??= new THREE.MeshStandardMaterial({ color: 0x7a7380, flatShading: true, roughness: 0.95 })); m.castShadow = true; this.rockMat.userData.shared = true;
    const y0 = heightAt(B.x, B.z) + 3, y1 = heightAt(to.x, to.z) + 0.3, x0 = B.x, z0 = B.z;
    this.fx.add(m, dur, (e) => { const k = e.t / e.life; m.position.set(x0 + (to.x - x0) * k, y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * 5, z0 + (to.z - z0) * k); m.rotation.set(k * 7, k * 5, 0); }).geo = m.geometry;
  },

  // ---------- the Wader ----------

  /** Ease the beak's tip (its own frame), the head's pitch and how far the neck comes over. */
  aimHead(B, tip, pitch, low, k) { const p = B.pose, q = p.tip; q.x = ease(q.x, tip.x, k); q.y = ease(q.y, tip.y, k); q.z = ease(q.z, tip.z, k); p.pitch = ease(p.pitch, pitch, k); p.low = ease(p.low, low, k); },
  headDown(B, at, dt, k = 24) {
    const l = this.beastSees(B, at), dy = heightAt(at.x, at.z) - heightAt(B.x, B.z);
    this.aimHead(B, { x: l.x, y: dy - 0.25, z: Math.max(1.2, l.z) }, 1.12, 1, dt * k);
    const d = Math.max(0.1, l.d), n = Math.min(0.8, d * 0.4); Object.assign(B.head, { x: at.x - ((at.x - B.x) / d) * n, z: at.z - ((at.z - B.z) / d) * n });
  },

  waderTurn(B, dt) {
    const P = this.player, p = B.pose, a = B.act, see = this.beastSees(B, P), up = { x: 0, y: 5.1, z: 2.9 };
    Object.assign(B.stilts, { x: B.x, z: B.z }); p.blink = 0; p.tuck = 0;
    if (!(B.reel > 0)) p.kneel = ease(p.kneel, 0, dt * 4);
    if (B.fly) { this.waderFlies(B, dt); return; }
    p.wing = ease(p.wing, a?.id === 'wings' ? 1 : 0, dt * 7);
    if (B.reel > 0) {
      B.reel -= dt; p.kneel = ease(p.kneel, 1, dt * 5); p.move = 0; p.jaw = 0.6; this.headDown(B, B.at, dt, 9);
      if (B.reel <= 0) { B.head.alive = false; B.head.ripost = 0; B.bal = WADE.bal; B.cool = 0.9; this.beastLock(B, B.stilts); }
      return;
    }
    if (B.stuck > 0) {
      // the beak in the ground: it pulls and pulls
      B.stuck -= dt; p.move = 0; this.headDown(B, B.at, dt); p.tip.y += Math.sin(this.time * 17) * 0.05 * (B.stuck < 0.9 ? 2 : 1); p.jaw = 0;
      if (B.stuck <= 0) { B.head.alive = false; this.beastLock(B, B.stilts); B.cool = B.phase === 2 ? 0.7 : 1.0; sfx('swing', B); this.fx.poof(B.at.x, heightAt(B.at.x, B.at.z) + 0.3, B.at.z, 0x8a7450, 10, 0.12, 2.4); }
      return;
    }
    B.bal = Math.min(WADE.bal, B.bal + 5 * dt); B.flyT -= dt;
    if (a) {
      a.t -= dt; const k = clamp01(1 - a.t / a.dur); p.move = ease(p.move, 0, dt * 9);
      if (a.id === 'aim') { // drawing back, looking down at you along its beak
        const q = this.beastSees(B, a.who); B.face = turnTo(B.face, Math.atan2(a.who.x - B.x, a.who.z - B.z), dt * 7);
        this.aimHead(B, { x: Math.max(-1, Math.min(1, q.x * 0.2)), y: 5.0, z: 1.7 }, 0.85, 0.25, dt * 8); this.redTell(B, a); p.jaw = 0;
        if (a.t <= 0) this.waderStabs(B, a);
      } else if (a.id === 'stab') {
        if (a.t < 0.13) this.headDown(B, B.at, dt, 30); else this.aimHead(B, { x: 0, y: 5.5, z: 1.5 }, 1.0, 0.3, dt * 6);
      } else if (a.id === 'kick') {
        this.goldTell(B, a, { ...this.beastAt(B, 0.3, 1.2), y: heightAt(B.x, B.z) + 2 }); p.kick = a.t > 0.08 ? -0 + 0.35 * k : 1; if (a.t > 0.25) B.face = turnTo(B.face, Math.atan2(P.x - B.x, P.z - B.z), dt * 5);
        this.aimHead(B, up, 0.3, 0, dt * 5);
        if (a.t <= 0) {
          setGlow(B.obj, 0); B.act = null; B.cool = 1.0; sfx('heavySwing', B); this.fx.ring(this.beastAt(B, 0, 2).x, heightAt(B.x, B.z), this.beastAt(B, 0, 2).z, 2, GOLD, 0.25);
          if (this.beastBlow(B, WADE.kick, WADE.kick.reach, 1.0) === 'parry') { B.bal -= WADE.bal * 0.5; if (B.bal <= 0) { this.beastReels(B, WADE.reel); return; } B.at = this.beastAt(B, 0, 2.9); B.stuck = 2.2; B.head.alive = true; this.beastLock(B, B.head); sfx('stagger', B); } // (it stumbles, and its head comes down)
        }
      } else if (a.id === 'wings') { p.flap = (p.flap || 0) + dt * (4 + 16 * k); this.redTell(B, a); this.aimHead(B, { x: 0, y: 5.6, z: 2.4 }, -0.2, 0, dt * 5); p.jaw = 1; if (a.t <= 0) { B.act = null; B.cool = 1.1; setGlow(B.obj, 0); sfx('charge', B); this.fx.wave(B.x, heightAt(B.x, B.z), B.z, B.face, 5, 1.5, 0xd8e4f0); } }
      return;
    }
    p.kick = ease(p.kick, 0, dt * 7); p.jaw = ease(p.jaw, 0, dt * 6);
    this.aimHead(B, { x: Math.max(-1.6, Math.min(1.6, see.x * 0.25)), y: 5.1 + Math.sin(this.time * 3) * 0.1, z: 2.8 }, 0.35, 0, dt * 4);
    // striding: it likes you a few steps off, where the beak reaches
    const want = see.d > 6.5 ? 1 : see.d < 3.6 ? -0.6 : 0, side = Math.sin(this.time * 0.4) > 0 ? 0.45 : -0.45, sp = WADE.speed * (B.phase === 2 ? 1.2 : 1), dx = (P.x - B.x) / (see.d || 1), dz = (P.z - B.z) / (see.d || 1);
    B.x += (dx * want - dz * side) * sp * dt; B.z += (dz * want + dx * side) * sp * dt; this.beastHolds(B, 0.8);
    B.face = turnTo(B.face, Math.atan2(P.x - B.x, P.z - B.z), dt * 3); p.move = ease(p.move, 0.55 + Math.abs(want) * 0.45, dt * 5);
    if ((B.stepT = (B.stepT || 0) - dt) <= 0) { B.stepT = 0.75; footstep('heavy', B, 0.5); }
    if (B.cool > 0) return;
    if (B.hp < B.max * 0.72 && B.flyT <= 0) { this.waderRises(B); return; }
    const crowd = this.beastCrowd(B, 3.4);
    if ((see.d < WADE.near && Math.random() < 0.6) || crowd >= 3) {
      const id = crowd >= 3 || Math.abs(see.a) > 1.1 || (B.last === 'kick' && Math.random() < 0.6) ? 'wings' : 'kick', A = WADE[id]; B.last = id; B.act = { id, dur: A.wind * this.windK, t: A.wind * this.windK };
      sfx(id === 'kick' ? 'gold' : 'red', B); if (id === 'wings') this.beastBurst(B, B.x, B.z, A, { kind: 'around', quiet: true });
      return;
    }
    const who = this.beastVictim(B, WADE.far, 0.72), dist = Math.hypot(who.x - B.x, who.z - B.z);
    if (dist < WADE.far) { const w = WADE.stab.aim * this.windK; B.act = { id: 'aim', dur: w, t: w, who, n: B.hp < B.max * 0.36 ? 3 : B.hp < B.max * 0.7 ? 2 : 1 }; sfx('red', B); }
  },
  /** The beak comes down where you are going to be. The last of a row sticks. */
  waderStabs(B, a) {
    const A = WADE.stab, q = a.who.alive === false ? this.player : a.who, v = q === this.player ? q : { vx: 0, vz: 0 }, lead = 0.22;
    let x = q.x + v.vx * lead, z = q.z + v.vz * lead; const d = Math.hypot(x - B.x, z - B.z) || 1, r = Math.max(2.3, Math.min(WADE.far, d)); x = B.x + ((x - B.x) / d) * r; z = B.z + ((z - B.z) / d) * r;
    B.at = { x, z }; const w = A.wind * this.windK; B.act = { id: 'stab', dur: w, t: w };
    this.beastBurst(B, x, z, A, { then: () => {
      setGlow(B.obj, 0); if (B.state !== 'fight' || B.reel > 0) return;
      this.fx.poof(x, heightAt(x, z) + 0.2, z, 0x6a5638, 10, 0.12, 2.6);
      if (a.n > 1) { const w2 = A.again * this.windK; B.act = { id: 'aim', dur: w2, t: w2, who: a.who.alive === false ? this.player : a.who, n: a.n - 1 }; return; }
      B.act = null; B.stuck = this.gentle ? WADE.stuckGentle : WADE.stuck; B.head.alive = true; this.headDown(B, B.at, 1); this.beastLock(B, B.head);
    } });
  },
  waderRises(B) { const F = WADE.fly; B.fly = { s: 'rise', t: F.rise, y: 0 }; B.stilts.alive = false; B.act = null; setGlow(B.obj, 0); sfx('charge', B); this.fx.wave(B.x, heightAt(B.x, B.z), B.z, B.face, 5, 3, 0xd8e4f0); this.beastUnlock(B); this.tipOnce('waderfly', t('tip.waderfly')); },
  /** In the air: up, over you as a shadow, and down with both feet. */
  waderFlies(B, dt) {
    const f = B.fly, F = WADE.fly, p = B.pose, P = this.player, sh = B.shadow;
    f.t -= dt; p.wing = ease(p.wing, 1, dt * 8); p.flap = (p.flap || 0) + dt * (f.s === 'dive' ? 3 : 10); p.move = 0; p.kick = 0;
    this.aimHead(B, { x: 0, y: f.y + (f.s === 'dive' ? 2.6 : 4.2), z: 3.9 }, f.s === 'dive' ? 0.7 : 0.35, 0, dt * 9);
    if (f.s === 'rise') { f.y = F.high * (1 - f.t / F.rise) ** 1.3; if (f.t <= 0) { f.s = 'hunt'; f.t = F.hunt; f.y = F.high; } }
    else if (f.s === 'hunt') {
      const dx = P.x - B.x, dz = P.z - B.z, d = Math.hypot(dx, dz) || 1, v = Math.min(F.speed * (this.gentle ? 0.8 : 1), d * 3); B.x += (dx / d) * v * dt; B.z += (dz / d) * v * dt; this.beastHolds(B, 1);
      if (d > 0.6) B.face = turnTo(B.face, Math.atan2(dx, dz), dt * 4); if ((f.beat = (f.beat || 0) - dt) <= 0) { f.beat = 0.62; sfx('swing', B, 0.7); }
      if (f.t <= 0 || (d < 0.9 && f.t < F.hunt - 1.2)) { f.s = 'dive'; f.t = f.dur = F.wind * this.windK; sfx('red', B); this.beastBurst(B, B.x, B.z, F, { then: () => {
        if (B.state !== 'fight') return;
        B.fly = null; p.up = 0; B.stilts.alive = true; B.flyT = F.every * (B.phase === 2 ? 0.8 : 1); B.cool = 0.8; this.shake = Math.max(this.shake, 0.5);
        B.at = this.beastAt(B, 0, 3); B.stuck = 1.9; B.head.alive = true; this.beastLock(B, B.head); // (it lands so hard that its head comes down)
      } }); }
    } else f.y = F.high * Math.min(1, f.t / 0.32);
    if (B.fly) p.up = f.y;
    const k = B.fly ? clamp01(f.y / F.high) : 0; sh.material.opacity = 0.55 * k; sh.scale.set(1.2 + 1.3 * k, 1, 1.8 + 1.6 * k); sh.rotation.y = B.face; sh.position.set(B.x, heightAt(B.x, B.z) + 0.09, B.z);
  },

  // ---------- the Old Digger ----------

  /** What he hears: who moves, how loud, how near. Standing still, or walking with the guard up, is silence. */
  digHears(B) {
    const P = this.player, out = [], hear = (q, n) => { if (n >= 0.15) out.push({ q, k: n / (1 + Math.hypot(q.x - B.x, q.z - B.z) * 0.12) }); };
    const v = Math.hypot(P.vx, P.vz);
    hear(P, P.roll > 0 || P.sprint ? 3 : P.atk || P.cast ? 1.2 : v < 0.4 ? 0 : P.block ? 0.1 : 1);
    for (const c of this.friends) hear(c, c.state === 'wind' ? 0.8 : c.move > 0.35 ? 0.5 : 0);
    return out.sort((a, b) => b.k - a.k)[0]?.q || null;
  },

  diggerTurn(B, dt) {
    const P = this.player, p = B.pose, a = B.act, M = B.mole, see = this.beastSees(B, P), y = heightAt(B.x, B.z), g = this.gentle ? DIG.gentle : 1;
    Object.assign(M, { x: B.x, z: B.z }); M.alive = ['up', 'listen', 'reel'].includes(B.mode);
    p.snout = 0; B.t = Math.max(0, B.t - dt);
    const out = M.alive ? 1 : 0; p.up = ease(p.up, out, dt * (out ? 14 : 9)); p.ridge = ease(p.ridge, out ? 0 : 1, dt * 10); p.sit = ease(p.sit, B.mode === 'reel' ? 1 : 0, dt * 7); p.listen = ease(p.listen, B.mode === 'listen' ? 1 : 0, dt * 7);
    if (B.mode === 'under') {
      // (in the second half he remembers where the last sound came from, and goes there first)
      const s = this.digHears(B), ear = !s && B.phase === 2 ? B.ear : null, q = s || ear;
      if (s) { B.ear = { x: s.x, z: s.z }; B.earT = 2.6; } else if ((B.earT -= dt) <= 0) B.ear = null; // (it may be off his ground)
      if (q) {
        B.stillT = 0;
        const dx = q.x - B.x, dz = q.z - B.z, d = Math.hypot(dx, dz) || 1e-6, sp = (B.phase === 2 ? DIG.speed2 : DIG.speed) * (this.gentle ? 0.8 : 1);
        B.x += (dx / d) * Math.min(d, sp * dt); B.z += (dz / d) * Math.min(d, sp * dt); this.beastHolds(B, 1); B.face = turnTo(B.face, Math.atan2(dx, dz), dt * 6);
        if ((B.dust = (B.dust || 0) - dt) <= 0) { B.dust = 0.11; this.fx.poof(B.x - Math.sin(B.face) * 0.8, y + 0.2, B.z - Math.cos(B.face) * 0.8, 0x7a6040, 4, 0.13, 1.6); }
        if ((B.digT -= dt) <= 0) { B.digT = 0.34; sfx('dig', B); if (d < 7) this.shake = Math.max(this.shake, 0.05); }
        if (d < 1.0 && B.cool <= 0) {
          if (!ear || this.beastCrowd(B, DIG.burst.r)) this.digBursts(B);
          else { B.stillT = DIG.still * g * 0.6; sfx('notice', B); } // (nobody here?)
          B.ear = null;
        }
        if (B.phase === 2) this.tipOnce('diggerear', t('tip.diggerear'));
      } else if ((B.stillT += dt) > DIG.still * g) {
        // silence: he comes up to listen, with a paw behind his ear, right where he is
        const L = DIG.listen; B.mode = 'listen'; B.t = L[Math.min(L.length - 1, B.listens)] * g; B.listens++; B.stillT = 0; B.heard = 0; this.comesUp(B, false); this.tipOnce('diggerquiet', t('tip.diggerquiet'));
      }
      return;
    }
    if (B.mode === 'burst') { if ((B.dust = (B.dust || 0) - dt) <= 0) { B.dust = 0.07; this.fx.poof(B.x + (Math.random() - 0.5) * 2, y + 0.1, B.z + (Math.random() - 0.5) * 2, 0x7a6040, 3, 0.12, 2.2); } return; }
    if (B.mode === 'reel') { B.reel -= dt; if (B.reel <= 0) { B.reel = 0; M.ripost = 0; B.bal = DIG.bal; this.digsDown(B); } return; }
    if (B.mode === 'listen') { p.arm = [ease(p.arm[0], 0, dt * 5), 0]; p.swipe = 0; p.slam = 0; if (B.t <= 0) this.digsDown(B); return; }
    // up and cross: golden swipes, a red slam with both hands, clods for those who keep away
    B.upT -= dt; B.bal = Math.min(DIG.bal, B.bal + 4 * dt);
    if (a) {
      a.t -= dt; const k = clamp01(1 - a.t / a.dur), i = a.k < 0 ? 0 : 1;
      if (a.t > 0.25) B.face = turnTo(B.face, Math.atan2(P.x - B.x, P.z - B.z), dt * 4.5);
      if (a.id === 'swipe') {
        const h = this.beastAt(B, a.k * 1.3, 0.8); this.goldTell(B, a, { ...h, y: y + 2.6 }); const arm = [0, 0]; arm[i] = a.t > 0.08 ? Math.min(1, k * 1.5) : -0.6; p.arm = arm; p.swipe = a.t > 0.08 ? a.k * k * 0.8 : -a.k * 0.9;
        if (a.t <= 0) {
          setGlow(B.obj, 0); B.act = null; B.cool = 0.55; sfx('heavySwing', B); const f = this.beastAt(B, 0, 2); this.fx.ring(f.x, y, f.z, 2.1, GOLD, 0.25);
          if (this.beastBlow(B, DIG.swipe, DIG.swipe.reach, 1.05) === 'parry') { B.bal -= DIG.bal * 0.5; if (B.bal <= 0) { this.beastReels(B, DIG.reel); return; } B.cool = 1.5; sfx('stagger', B); }
          else if (!a.again) { const w = DIG.swipe.wind * 0.68 * this.windK; B.act = { id: 'swipe', dur: w, t: w, k: -a.k, again: true }; sfx('gold', B); }
        }
      } else if (a.id === 'slam') { this.redTell(B, a); p.slam = a.t > 0.1 ? Math.min(1, k * 1.4) : 0; p.lean = a.t > 0.1 ? -0.3 * k : 1; p.arm = [0, 0]; if (a.t <= 0) { B.act = null; B.cool = 1.0; setGlow(B.obj, 0); } }
      else { this.redTell(B, a); p.arm = [Math.min(1, k * 1.4), Math.min(1, k * 1.4)]; if (a.t <= 0) { B.act = null; B.cool = 0.8; p.arm = [-0.5, -0.5]; setGlow(B.obj, 0); this.digThrows(B); } }
      return;
    }
    p.arm = [ease(p.arm[0], 0, dt * 6), ease(p.arm[1], 0, dt * 6)]; p.swipe = ease(p.swipe, 0, dt * 6); p.lean = ease(p.lean, 0, dt * 5); p.slam = 0;
    B.face = turnTo(B.face, Math.atan2(P.x - B.x, P.z - B.z), dt * 3);
    if (B.cool > 0) return;
    if (B.upT <= 0) { this.digsDown(B); return; }
    const crowd = this.beastCrowd(B, 3.6), id = see.d > 4.4 && !crowd ? 'clods' : (crowd >= 3 || Math.random() < 0.38) && B.last !== 'slam' ? 'slam' : 'swipe', A = DIG[id]; B.last = id;
    B.act = { id, dur: A.wind * this.windK, t: A.wind * this.windK, k: Math.random() < 0.5 ? 1 : -1 };
    sfx(id === 'swipe' ? 'gold' : id === 'slam' ? 'red' : 'shots', B); if (id === 'slam') this.beastBurst(B, B.x, B.z, A, { kind: 'around' });
  },
  digBursts(B) {
    B.mode = 'burst'; B.listens = 0; sfx('red', B); this.shake = Math.max(this.shake, 0.15);
    this.beastBurst(B, B.x, B.z, DIG.burst, { then: () => {
      if (B.state !== 'fight') return;
      // (later on he may go straight back down and come again)
      if (B.phase === 2 && !B.twice && Math.random() < 0.5) { B.twice = true; B.mode = 'under'; B.cool = 0.2; this.comesUp(B, true); return; }
      B.twice = false; B.mode = 'up'; B.upT = DIG.angry; B.cool = 0.75; this.comesUp(B, true);
    } });
  },
  comesUp(B, bang) { if (B.mode !== 'under') { B.mole.alive = true; this.beastLock(B, B.mole); } const y = heightAt(B.x, B.z), P = this.player; for (let i = 0; i < 6; i++) this.fx.poof(B.x + Math.sin(i * 1.05) * 1.1, y + 0.3, B.z + Math.cos(i * 1.05) * 1.1, 0x7a6040, bang ? 9 : 5, 0.16, bang ? 4 : 2); if (!bang) { sfx('poof', B); sfx('notice', B); B.face = Math.atan2(P.x - B.x, P.z - B.z) + 1.9; } },
  /** Struck once too often while he listens: he starts up, and slams both hands down where he is. */
  digStartles(B) {
    const w = DIG.slam.wind * this.windK; B.mode = 'up'; B.upT = DIG.angry * 0.7; B.last = 'slam'; B.pose.listen = 0;
    B.act = { id: 'slam', dur: w, t: w, k: 1 }; sfx('notice', B); sfx('red', B); this.beastBurst(B, B.x, B.z, DIG.slam, { kind: 'around' });
    this.tipOnce('diggerstart', t('tip.diggerstart'));
  },
  digsDown(B) { B.mode = 'under'; B.act = null; B.cool = 0.5; B.stillT = 0; setGlow(B.obj, 0); sfx('dig', B); this.fx.poof(B.x, heightAt(B.x, B.z) + 0.3, B.z, 0x7a6040, 14, 0.16, 2.6); this.beastUnlock(B); B.mole.alive = false; },
  digThrows(B) {
    const P = this.player, C = DIG.clods, y = heightAt(B.x, B.z) + 1.9, yaw = Math.atan2(P.x - B.x, P.z - B.z), n = B.phase === 2 ? 5 : 3; sfx('charge', B);
    for (let i = 0; i < n; i++) { const a = yaw + (i - (n - 1) / 2) * 0.24; this.shoot({ from: 'foe', x: B.x + Math.sin(a) * 1.4, z: B.z + Math.cos(a) * 1.4, y: y - 0.8, vx: Math.sin(a) * C.v, vz: Math.cos(a) * C.v, dmg: this.beastDmg(C.dmg), r: 0.32, color: 0x8a6844, life: 1.8, by: { who: B.id, kind: 'shots' } }); }
  },

  /** What to say near a sleeping one. */
  beastHint() {
    const P = this.player;
    for (const B of this.beasts || []) if (B.state === 'sleep' && Math.hypot(P.x - B.x, P.z - B.z) < 5.5) return B.done ? t('hint.beastDone', { name: t(`beast.${B.id}`) }) : t(`hint.${B.id}`);
    return '';
  },
};
