import * as THREE from 'three';
import { t } from '../core/i18n.js';
import { sfx } from '../core/audio.js';
import { LampWizard } from './keepermodel.js';
import { PLAYER, turnTo } from './combat.js';
import { FLOOR, CROWN_R, at } from './towermap.js';

// The fight at the top of the Soulspire: Alma, who keeps the lamp. Long ago she lit it so that lost souls could find
// the way home; she grew lonely, and kept them. She is not evil, and she is not beaten down: she is shown that she can
// let go. It takes your staff and your army, in three parts:
//   1. The keeper. A duel up close: gold sweeps to parry (a parry takes half her balance, two in a row all of it),
//      which may end in gold or in red; a red burst of her lantern all round, also when she gets up again; and from
//      afar lights in two waves, a red beam that may come twice, and a hollow ring with its safe place in the middle. Your creatures' blows do little while she keeps her balance.
//   2. The lamp. She rises into its light, out of reach. The three small lamps feed it: all three dark at once, and
//      she falls, open to everyone. Whoever stands in a lamp's ring puts it out, and it stays dark a while after. So:
//      creatures on hold at one, you at the others. Red light falls on whoever stands still (fall back!), and
//      lamplings run to light the lamps again (attack!).
//   3. The ring of light. It closes round you and her: a duel, staff to staff. Your creatures are outside, and keep
//      her lamplings from bringing her light. Throw her off balance and the ring opens for a moment, for everyone.
// Souls slip out of the lamp all along (each time she loses her balance, each lamp put out), so an army that fell can
// be called again in the fight. No blow of a creature ends a part of it; that is yours to do.

export const KEEPER = {
  hp: 1090, hpPer: 0.06, r: 0.75, scale: 1.5, speed: 3.3, start: 9,
  army: 0.35, armyOpen: 0.7, spell: 0.7, // (the share of a creature's blow that counts, and of a spell's)
  part2: 0.68, fall1: 0.5, part3: 0.36, // (the shares of her health where each part ends)
  open: 7, openGentle: 9, lift: 4.4, ring: 7.2, ringOpen: 5.5,
};
/** Her moves from afar (wind: the wind-up, s; Gentle makes it half as long again). */
export const ACTS = {
  lights: { wind: 0.95, n: 3, waves: 2, gap: 0.75, v: 10, dmg: 17, spread: 0.32, cool: 1.3 },
  beam: { wind: 1.1, again: 0.75, twice: 0.5, len: 17, w: 2.3, dmg: 25, army: 20, cool: 1.4 },
  // the hollow ring: round you (stay in the middle), and in the last part round her (run in to her)
  hollow: { wind: 1.4, r: 5.8, inner: 1.7, dmg: 25, army: 22, cool: 1.0 }, close: { wind: 1.4, r: 7.4, inner: 2.6, dmg: 25, army: 22, cool: 0.2 },
  // up in the lamp's light: lights at whoever walks from lamp to lamp
  rain: { every: 5.1, wind: 0.95, n: 3, spread: 0.2, v: 10.5, dmg: 14 },
  // the lamp's gaze: a red circle where creatures stand together, or where you are
  gazeArmy: { wind: 2.3, r: 3.3, army: 30, dmg: 24 }, gazeYou: { wind: 1.5, r: 2.3, army: 18, dmg: 24 },
};
/** The small lamps: how long someone must stand in the ring to put one out, and how long it stays dark after. */
// a lamp left alone lights again after `dark` seconds: less than the best sprint round all three takes one wizard
// (tests/spire.mjs). While a creature keeps watch at any dark lamp the time runs slower (`watch`), so with an army
// there is room to walk to the other two.
export const LAMP = { snuff: 1.9, dark: 6, darkGentle: 6.4, watch: 0.65, watchGentle: 0.48, warn: 2.5, souls: 2, mana: 15 };
/** Lamplings: how many at once, how often one comes, how long lighting a lamp takes; what one brings her (part 3). */
export const HELP = { max: 3, maxGentle: 2, every: 8, work: 1.5, heal: 0.02, heals: 5 };
const RIVAL_K = {
  p1: { poise: 96, counter: 'toll', parryPoise: 50, stagger: 2.2, guard: 0, press: 0.85, afterCool: 0.3, near: 3.6, rise: 'rise', glow: 'keeperGlow',
    moves: {
      sweep: { w: 3, wind: 0.7, parry: true, dmg: 21, reach: 2.8, arc: 0.1, lunge: 1.2, delay: 0.25, hold: 0.4, next: ['sweep2', 'sweep2', 'thrust2'], pose: 'l1' },
      sweep2: { combo: true, wind: 0.5, parry: true, dmg: 22, reach: 2.9, arc: -0.1, lunge: 1.0, rest: 1.10, delay: 0.4, hold: 0.45, next: ['', '', 'toll2'], pose: 'l3' },
      thrust2: { combo: true, wind: 0.75, parry: false, dmg: 25, reach: 3.4, arc: 0.72, lunge: 1.6, rest: 1.10, weight: 55, pose: 'run' },
      toll: { w: 2, wind: 1.05, parry: false, dmg: 31, ring: 3.7, push: 3, knock: true, quake: true, rest: 1.27, delay: 0.4, hold: 0.45, pose: 'heavy' },
      toll2: { combo: true, wind: 0.85, parry: false, dmg: 28, ring: 3.7, push: 3, knock: true, quake: true, rest: 1.27, pose: 'heavy' },
      rise: { combo: true, wind: 0.8, parry: false, dmg: 28, ring: 3.7, push: 3.5, knock: true, quake: true, rest: 0.94, pose: 'heavy' },
    } },
  p3: { poise: 105, counter: 'toll', parryPoise: 40, stagger: 2.2, guard: 0, press: 0.95, afterCool: 0.15, near: 4, rise: 'rise', glow: 'keeperGlow',
    moves: {
      sweep: { w: 3, wind: 0.62, parry: true, dmg: 22, reach: 2.8, arc: 0.1, lunge: 1.3, delay: 0.25, hold: 0.4, next: ['sweep2', 'sweep2', 'thrust2'], pose: 'l1' },
      sweep2: { combo: true, wind: 0.42, parry: true, dmg: 22, reach: 2.8, arc: 0.1, lunge: 1.0, next: ['sweep3', 'toll2'], pose: 'l2' },
      sweep3: { combo: true, wind: 0.6, parry: true, dmg: 27, reach: 3.0, arc: -0.1, lunge: 1.0, rest: 1.19, delay: 0.55, hold: 0.5, pose: 'l3' },
      thrust: { w: 2, wind: 0.85, parry: false, dmg: 27, reach: 3.5, arc: 0.72, lunge: 1.8, rest: 1.02, weight: 55, delay: 0.4, hold: 0.45, next: ['', 'sweep3'], pose: 'run' },
      thrust2: { combo: true, wind: 0.75, parry: false, dmg: 27, reach: 3.5, arc: 0.72, lunge: 1.8, rest: 1.10, weight: 55, pose: 'run' },
      toll: { w: 1.5, wind: 1.05, parry: false, dmg: 31, ring: 3.7, push: 3, knock: true, quake: true, rest: 1.27, delay: 0.5, hold: 0.5, pose: 'heavy' },
      toll2: { combo: true, wind: 0.85, parry: false, dmg: 29, ring: 3.7, push: 3, knock: true, quake: true, rest: 1.27, pose: 'heavy' },
      rise: { combo: true, wind: 0.8, parry: false, dmg: 28, ring: 3.7, push: 3.5, knock: true, quake: true, rest: 0.94, pose: 'heavy' },
    } },
};
export const KEEPER_MOVES = RIVAL_K;
const C = FLOOR.crown, LIGHT = 0xffdf90;

export const KeeperMixin = {
  makeKeeper() {
    const m = new LampWizard(0xf0c9a8, { scale: KEEPER.scale });
    m.group.visible = false;
    this.scene.add(m.group);
    this.keeper = { id: 'keeper', model: m, obj: m.group, x: C.cx, z: C.cz, face: 0, hp: KEEPER.hp, max: KEEPER.hp, baseMax: KEEPER.hp, state: 'wait', t: 0, cool: 2, phase: 1, recent: 0, slow: 0, flash: 0, push: { x: 0, z: 0 }, alive: true, boss: true,
      def: { r: KEEPER.r }, dodge: 0, dodgeV: { x: 0, z: 0 }, rival: RIVAL_K.p1, away: false, lift: 0, falls: 0, ringOn: false, ringT: 0, armor: (dmg, o) => this.keeperArmor(dmg, o), onYield: () => this.keeperYields() };
    this.keeperGlow = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 10), new THREE.MeshBasicMaterial({ color: LIGHT, transparent: true, opacity: 0, depthWrite: false }));
    // the gaze: a cone of light from the great lamp down to a spot
    this.gaze = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 1, 1, 20, 1, true).translate(0, -0.5, 0), new THREE.MeshBasicMaterial({ color: 0xff8a60, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false }));
    this.gaze.visible = false;
    this.scene.add(this.keeperGlow, this.gaze);
  },

  /** The fight back to its start (or, once it is won, Alma where she is now: ending.js). */
  resetKeeper() {
    const B = this.keeper, T = this.world.tower, won = this.spireSave().won;
    B.max = B.baseMax; B.hp = B.max; B.phase = 1; B.rival = RIVAL_K.p1; B.state = won ? 'free' : 'wait'; B.x = C.cx + Math.sin(C.in + Math.PI) * 3.4; B.z = C.cz + Math.cos(C.in + Math.PI) * 3.4; B.face = C.in; B.cool = 1.6; B.mode = null; B.away = false; B.lift = 0; B.falls = 0; B.told = {}; B.ringOn = false; B.sealed = false; B.stg = false; B.heals = 0; B.pace = 0;
    B.model.kneel = false; B.model.wingK = 0; B.model.soulsK = 1; B.model.seated = false;
    this.resetRival(B);
    this.keeperGlow.material.opacity = 0; this.gaze.visible = false; this.gazeT = 0;
    this.helpT = 3;
    for (const l of Object.values(T.lamps)) { l.lit = true; l.p = 0; l.dark = 0; l.beamOn = 0; l.first = false; }
    T.seal.on = false; T.curtain.visible = false;
    T.great.g.position.y = T.great.y;
    B.obj.visible = false; B.obj.position.set(B.x, C.y, B.z); // (drawn only at the top: towerModels; afterwards where placeAlma puts her)
    this.placeAlma();
  },

  /** What a blow does to her: nothing up in the light; a creature's little while she keeps her balance; nothing from
   * outside while the ring is closed; and never more than to the end of the part the fight is in (only the staff ends
   * a part: a creature's blow or a spell stops just short of it). */
  keeperArmor(dmg, o) {
    const B = this.keeper, open = B.mode === 'stagger' || B.mode === 'fallen';
    if (B.away || B.pace > 0 || (B.sealed && (o.creature || !this.inRing(this.player)))) return 0;
    const k = o.creature ? (open ? KEEPER.armyOpen : KEEPER.army) : o.staff ? 1 : KEEPER.spell;
    const floor = Math.round(B.max * (B.phase === 1 ? KEEPER.part2 : B.phase === 2 ? (B.falls < 2 ? KEEPER.fall1 : KEEPER.part3) : 0));
    const left = B.hp - floor - (o.staff ? 0 : 1);
    if (left <= 0 && !o.creature && !B.told.staff) { B.told.staff = true; this.hud.toast(t('keeper.staff'), 3.5); this.say(t('keeper.staff')); }
    return Math.max(0, Math.min(Math.max(1, Math.round(dmg * k)), left));
  },

  updateKeeper(dt, f) {
    const B = this.keeper, P = this.player, T = this.world.tower, S = this.spireSave();
    B.t -= dt; B.cool -= dt; B.flash -= dt; B.slow = Math.max(0, B.slow - dt); B.recent = 0;
    if (f !== C) { B.obj.visible = false; this.keeperGlow.material.opacity = 0; return; }
    B.obj.visible = B.state !== 'free' || !S.choice;
    if (B.state === 'wait' && Math.hypot(P.x - C.cx, P.z - C.cz) < KEEPER.start) { this.keeperBegins(); return; }
    if (B.state === 'duel') {
      this.hud.setBoss(t('keeper.name'), B.hp / B.max, B.phase === 2 && B.mode !== 'fallen' ? null : this.balance(B));
      if (B.pace > 0) this.keeperPause(dt);
      else if (B.phase === 2) this.keeperLamp(dt);
      else this.keeperDuel(dt);
      if (this.state !== 'play') return;
      this.lampsUpdate(dt);
      this.ringUpdate(dt);
      this.helpers(dt);
    }
    const r = Math.hypot(B.x - C.cx, B.z - C.cz), R = B.ringOn ? KEEPER.ring - 1 : CROWN_R - 1.5;
    if (r > R) { B.x = C.cx + ((B.x - C.cx) / r) * R; B.z = C.cz + ((B.z - C.cz) / r) * R; }
    this.poseKeeper(dt, B.state === 'duel' && (B.mode === 'duel' || B.mode === 'press') && B.phase !== 2 ? 2.2 : 0);
  },

  poseKeeper(dt, walk = 0) {
    const B = this.keeper;
    B.obj.position.set(B.x, C.y + B.lift + (B.away ? Math.sin(this.time * 1.5) * 0.15 : 0), B.z);
    B.obj.rotation.y = B.face;
    B.model.wingK += ((B.away ? 1 : 0) - B.model.wingK) * Math.min(1, dt * 3);
    B.model.update(dt, walk);
    if (B.flash > 0) B.model.hurt();
    this.keeperGlow.position.set(B.x + Math.sin(B.face) * 0.3, C.y + B.lift + 3.1, B.z + Math.cos(B.face) * 0.3);
    if (B.state !== 'duel' || (B.phase === 2 && !(this.rain > 0 && B.mode === 'lamp'))) this.keeperGlow.material.opacity = 0;
  },

  /** Into the middle: a curtain closes behind you, and she speaks. */
  keeperBegins() {
    const B = this.keeper, P = this.player, T = this.world.tower, S = this.spireSave(), first = !S.met.alma;
    S.met.alma = true;
    B.state = 'intro';
    T.seal.on = true;
    const n = this.friends.length;
    B.max = Math.round(B.baseMax * (1 + KEEPER.hpPer * Math.min(6, n)) * this.nightHp()); B.hp = B.max;
    if (this.save.order === 'hold') this.save.order = 'follow';
    // (creatures still on the stair come through with you)
    this.friends.forEach((c, i) => { if (Math.hypot(c.x - C.cx, c.z - C.cz) > CROWN_R - 0.6) this.creatureTo(c, P.x + (i - n / 2) * 0.9, P.z + (i % 2) * 0.8); });
    sfx('bell');
    const go = () => { B.state = 'duel'; B.mode = 'duel'; B.cool = 1.4; P.lock = B; this.helpT = n >= 2 ? 1.5 : 7; if (first) this.tipOnce('keeper', t('tip.keeper')); };
    this.dialog(t('keeper.name'), first && this.nightK ? [t('keeper.introN')] : first ? [t('keeper.1'), t('keeper.2'), t('keeper.3')] : [t('keeper.again')], go);
  },

  /** A line of hers in the middle of the fight (no stopping for it). */
  keeperSays(key, s = 3.6) { this.hud.toast(`${t('keeper.short')}: ${t(key)}`, s); this.say(t(key), 'keeper.name'); },

  // ---------- parts 1 and 3: the duel ----------

  keeperDuel(dt) {
    const B = this.keeper, P = this.player, p3 = B.phase === 3, dx = P.x - B.x, dz = P.z - B.z, d = Math.hypot(dx, dz) || 1;
    if (B.phase === 1 && B.hp <= Math.round(B.max * KEEPER.part2) && !(B.held > 0)) { this.keeperRises(); return; }
    const glow = this.keeperGlow.material, busy = this.rivalCombat(B, dt);
    // two moves up close, then she glides back out of reach and works from afar: staying at her side is no plan
    if (B.mode === 'after' && B.was !== 'after') B.closeN = (B.closeN || 0) + 1;
    B.was = B.mode;
    if (B.mode !== 'stagger') B.stg = false; else if (!B.stg) { B.stg = true; this.keeperStaggered(); }
    // a sip from the flask right in front of her does not go unanswered (get far away, or wait until she reels)
    if (P.drink && !B.sip && B.mode === 'duel' && !(B.dodge > 0)) { B.sip = true; B.cool = 0; B.mcool = 0; } else if (!P.drink) B.sip = false;
    if (!busy) {
      if (B.mode === 'duel') {
        glow.opacity = 0; glow.color.setHex(LIGHT);
        if (B.closeN >= 2) {
          B.closeN = 0;
          // (away from you, but not into the edge: round you instead)
          const lim = p3 ? KEEPER.ring - 1.6 : CROWN_R - 3; let a = Math.atan2(-dx, -dz);
          for (const s of [0, 0.7, -0.7, 1.4, -1.4]) if (Math.hypot(B.x + Math.sin(a + s) * 5 - C.cx, B.z + Math.cos(a + s) * 5 - C.cz) < lim) { a += s; break; }
          B.dodge = 0.36; B.dodgeV = { x: Math.sin(a) * 14, z: Math.cos(a) * 14 }; B.cool = 0.4; B.mcool = 1.9; B.pcool = 1.6; B.glide = true;
          sfx('dodge', B); this.fx.poof(B.x, C.y + 0.6, B.z, LIGHT, 12, 0.1, 2.5);
        }
        if (B.dodge > 0) { B.dodge -= dt; B.x += B.dodgeV.x * dt; B.z += B.dodgeV.z * dt; return; }
        // a few steps off, circling; then a move from afar, or in with the staff
        const lo = p3 ? 2.6 : 4.5, hi = p3 ? 4.2 : 7, want = d > hi ? 1 : d < lo ? -0.7 : 0, side = Math.sin(this.time * 0.5) > 0 ? 0.5 : -0.5, sp = KEEPER.speed * (B.slow > 0 ? 0.6 : 1);
        B.x += ((dx / d) * want + (-dz / d) * side) * sp * dt; B.z += ((dz / d) * want + (dx / d) * side) * sp * dt;
        B.face = turnTo(B.face, Math.atan2(dx, dz), dt * 6);
        if (B.cool <= 0) {
          const inRing = !p3 || this.inRing(P);
          // (never the same from afar twice running)
          const all = (!inRing ? ['lights'] : p3 ? B.glide ? ['lights', 'beam', 'close', 'hollow'] : ['press', 'press', 'beam', 'close', 'hollow'] : ['lights', 'beam', 'hollow']).filter((q, i, a) => a.length === 1 || q === 'press' || q !== B.lastAct);
          const pick = B.lastAct = all[Math.floor(Math.random() * all.length)];
          B.glide = false;
          if (pick === 'press') { B.mode = 'press'; B.pressT = 2.2; }
          else if (pick === 'hollow' || pick === 'close') {
            // round you: stay in the middle, and mind what she does meanwhile. Round her: run in to her
            const A = ACTS[pick], q = pick === 'close' ? B : P;
            this.hollow('alma', q.x, q.z, 0xffd27a, A); B.model.cast(1); B.cool = A.cool + (pick === 'close' ? A.wind * this.windK : 0);
            if (pick === 'close') { B.mode = 'gather'; B.wind = B.t = A.wind * this.windK; }
          } else this.keeperAct(pick);
        }
      } else if (B.mode === 'gather') {
        // (the light gathers round her: she stands still in its middle)
        glow.color.setHex(0xff8a60); glow.opacity = 0.8 * Math.min(1, 1 - B.t / B.wind);
        B.face = turnTo(B.face, Math.atan2(dx, dz), dt * 5);
        if (B.t <= 0) { B.mode = 'duel'; glow.opacity = 0; }
      } else if (B.mode === 'lights' || B.mode === 'beam') {
        const A = ACTS[B.mode];
        glow.color.setHex(B.mode === 'beam' ? 0xff5a40 : LIGHT); glow.opacity = 0.85 * Math.min(1, 1 - B.t / B.wind);
        B.face = B.mode === 'beam' ? turnTo(B.face, B.beamYaw, dt * 8) : turnTo(B.face, Math.atan2(dx, dz), dt * 6);
        B.model.swing = { kind: 'heavy', phase: 'wind', k: Math.min(0.99, 1 - B.t / B.wind), charge: 0 };
        if (B.t <= 0) {
          B.model.swing = null; glow.opacity = 0;
          if (B.mode === 'lights') {
            const yaw = Math.atan2(dx, dz);
            for (let i = 0; i < A.n; i++) { const a = yaw + (i - (A.n - 1) / 2) * A.spread; this.shoot({ from: 'boss', x: B.x + Math.sin(a) * 1.0, z: B.z + Math.cos(a) * 1.0, y: C.y + 1.3, vx: Math.sin(a) * A.v, vz: Math.cos(a) * A.v, dmg: A.dmg, r: 0.34, color: 0xffd27a, life: 2.6, by: { who: 'alma', kind: 'shots' } }); }
            sfx('ember', B);
            // a second wave, aimed anew
            if (++B.waves < A.waves) { B.model.cast(); B.wind = B.t = A.gap * this.windK; return; }
          }
          B.model.cast(); B.mode = 'duel'; B.cool = A.cool * (p3 ? 0.8 : 1);
          // the beam may come once more at once, where you are now (never a third time)
          if (B.lastAct === 'beam' && !B.twice && Math.random() < A.twice) { B.twice = true; this.keeperAct('beam', A.again); } else B.twice = false;
        }
      }
    }
    B.x += B.push.x * dt * 0.25; B.z += B.push.z * dt * 0.25;
    const k = Math.max(0, 1 - dt * 6); B.push.x *= k; B.push.z *= k;
  },

  /** A move from afar: slow lights at you, or a beam along the floor (at you, or at your creatures when they crowd). */
  keeperAct(id, wind = ACTS[id].wind) {
    const B = this.keeper, P = this.player, A = ACTS[id];
    B.mode = id; B.wind = B.t = wind * this.windK; B.waves = 0;
    sfx(id === 'lights' ? 'shots' : 'floor', B);
    if (id !== 'beam') return;
    const clump = B.phase === 1 ? this.armyClump(2.6, B, 14) : null, q = clump && clump.n >= 2 && Math.random() < 0.45 ? clump : P;
    const yaw = B.beamYaw = Math.atan2(q.x - B.x, q.z - B.z), x = B.x, z = B.z;
    this.fx.warnLine(x, C.y, z, yaw, A.len, A.w, B.wind, () => {
      if (this.state !== 'play' || B.state !== 'duel' || B.mode === 'stagger') return;
      sfx('charge', B); this.shake = Math.max(this.shake, 0.15);
      this.beamFlash(x, z, yaw, A);
      const hit = (o, r) => { const rx = o.x - x, rz = o.z - z, along = rx * Math.sin(yaw) + rz * Math.cos(yaw), side = Math.abs(rx * Math.cos(yaw) - rz * Math.sin(yaw)); return along > 0 && along < A.len && side < A.w / 2 + r; };
      if (hit(P, PLAYER.r * 0.7)) this.hurtPlayer(A.dmg, { x: Math.sin(yaw), z: Math.cos(yaw) }, { unblockable: true, by: { who: 'alma', kind: 'strip' } });
      for (const c of [...this.friends]) if (hit(c, c.def.r * 0.6)) this.hurtFriend(c, A.army);
    });
  },
  beamFlash(x, z, yaw, A) {
    const geo = new THREE.BoxGeometry(A.w * 0.8, 0.9, A.len).translate(0, 0.5, A.len / 2), m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.position.set(x, C.y, z); m.rotation.y = yaw;
    this.fx.add(m, 0.35, (e) => { const k = 1 - e.t / e.life; m.material.opacity = 0.8 * k; m.scale.set(k, k, 1); }).geo = geo;
  },

  /** She lost her balance: a couple of souls slip out of her light; in the ring, the ring opens for everyone. */
  keeperStaggered() {
    const B = this.keeper;
    this.releaseSoul(B.x, B.z, 2);
    if (B.phase === 3) { B.ringT = KEEPER.ringOpen; if (!B.told.open) { B.told.open = true; this.hud.toast(t('keeper.ringOpen'), 3); this.say(t('keeper.ringOpen')); } }
  },

  // ---------- part 2: the lamp ----------

  /** A breath between the parts: she speaks, nothing hurts anyone, and there is time to call a creature. */
  keeperPause(dt) {
    const B = this.keeper;
    B.pace -= dt;
    B.model.swing = null; this.keeperGlow.material.opacity = 0;
    if (B.away) { B.x += (C.cx - B.x) * Math.min(1, dt * 2.5); B.z += (C.cz - B.z) * Math.min(1, dt * 2.5); B.lift += (KEEPER.lift - B.lift) * Math.min(1, dt * 2); }
    else B.lift = Math.max(0, B.lift - dt * 5);
    if (B.pace <= 0 && B.phase === 3) { B.mode = 'duel'; B.cool = 1; this.player.lock ||= B; }
  },

  keeperRises() {
    const B = this.keeper, T = this.world.tower, again = B.phase === 2;
    B.phase = 2; B.mode = 'lamp'; B.mv = null; B.stg = false; B.away = true; B.ripost = 0; B.held = 0; B.pace = again ? 1.6 : 3;
    B.model.swing = null; B.model.guard = 0; B.model.kneel = false;
    this.clearShots(); this.fx.clear();
    if (this.player.lock === B) this.player.lock = null;
    for (const l of Object.values(T.lamps)) { l.lit = true; l.p = 0; l.dark = 0; l.beamOn = 1; }
    sfx('bell');
    this.fx.ring(B.x, C.y, B.z, 6, LIGHT, 0.7);
    this.gazeT = again ? 3 : 4.5; this.rainT = again ? 3.5 : 6; this.rain = 0; this.gazeN = 0; this.helpT = again ? 2.5 : 5;
    this.keeperSays(again ? 'keeper.rise2' : 'keeper.rise', 4);
    if (!again) this.tipOnce('lamps', t('tip.lamps'));
  },

  keeperLamp(dt) {
    const B = this.keeper, P = this.player;
    if (B.mode === 'fallen') {
      // on her knees under the lamp: open to staff, spells and creatures (and one riposte)
      B.open -= dt; B.ripost = B.ripost > 0 ? B.open : 0; B.held = Math.max(0, B.held - dt);
      B.lift = Math.max(0, B.lift - dt * 9);
      const floor = Math.round(B.max * (B.falls < 2 ? KEEPER.fall1 : KEEPER.part3));
      if ((B.open <= 0 || B.hp <= floor) && B.held <= 0) { B.model.kneel = false; if (B.falls >= 2) this.keeperRing(); else this.keeperRises(); }
      return;
    }
    B.x += (C.cx - B.x) * Math.min(1, dt * 2.5); B.z += (C.cz - B.z) * Math.min(1, dt * 2.5);
    B.lift += (KEEPER.lift - B.lift) * Math.min(1, dt * 2);
    B.face = turnTo(B.face, Math.atan2(P.x - B.x, P.z - B.z), dt * 3);
    // between the gazes, lights at you, aimed where you are heading: turn to them with your guard up, or roll
    if ((this.rainT -= dt) <= 0) {
      this.rainT = ACTS.rain.every * this.windK * (B.falls ? 0.8 : 1);
      this.rain = ACTS.rain.wind * this.windK; sfx('shots', B);
    }
    if (this.rain > 0) {
      const G = this.keeperGlow.material; G.color.setHex(LIGHT); G.opacity = 0.9 * (1 - this.rain / (ACTS.rain.wind * this.windK));
      if ((this.rain -= dt) <= 0) {
        G.opacity = 0; B.model.cast(); sfx('ember', B);
        const A = ACTS.rain, d = Math.hypot(P.x - B.x, P.z - B.z), lead = (d / A.v) * 0.75, yaw = Math.atan2(P.x + P.vx * lead - B.x, P.z + P.vz * lead - B.z);
        for (let i = 0; i < A.n; i++) { const a = yaw + (i - (A.n - 1) / 2) * A.spread; this.shoot({ from: 'boss', x: B.x + Math.sin(a), z: B.z + Math.cos(a), y: C.y + 1.3, vx: Math.sin(a) * A.v, vz: Math.cos(a) * A.v, dmg: A.dmg, r: 0.34, color: 0xffd27a, life: 2.4, by: { who: 'alma', kind: 'shots' } }); }
      }
    }
    // the lamp's gaze: by turns where creatures stand together (time to call them back), and where you are
    if ((this.gazeT -= dt) <= 0) {
      const clump = this.friends.length ? this.armyClump(3, null, 99) : null, army = clump && this.gazeN % 3 === 0;
      const n3 = this.gazeN++ % 3 === 2;
      this.gazeT = (B.falls ? 3.1 : 3.8) * this.windK;
      // (every third time a hollow ring round you)
      if (n3) this.hollow('alma', P.x, P.z, 0xffd27a, ACTS.hollow);
      else this.lampGaze(army ? clump : P, army ? ACTS.gazeArmy : ACTS.gazeYou);
      B.model.cast(1);
      if (army && !n3 && !B.told.back) { B.told.back = true; this.tipOnce('gaze', t('tip.gaze')); }
    }
  },

  lampGaze(q, A) {
    const x = q.x, z = q.z, wind = A.wind * this.windK, G = this.gaze, L = this.world.tower.great.g.position;
    sfx('floor', q);
    const v = new THREE.Vector3(x - L.x, C.y - L.y, z - L.z), len = v.length();
    G.position.copy(L); G.scale.set(A.r, len, A.r); G.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), v.normalize());
    G.visible = true; G.t = 0; G.life = wind;
    this.fx.warn(x, C.y, z, A.r, wind, () => {
      if (this.state !== 'play' || this.keeper.state !== 'duel') return;
      this.fx.ring(x, C.y, z, A.r + 0.3, 0xffb080, 0.4); sfx('boom', { x, z }); this.shake = Math.max(this.shake, 0.18);
      if (Math.hypot(this.player.x - x, this.player.z - z) < A.r + PLAYER.r * 0.7) this.hurtPlayer(A.dmg, null, { unblockable: true, by: { who: 'alma', kind: 'circle' } });
      for (const c of [...this.friends]) if (Math.hypot(c.x - x, c.z - z) < A.r + c.def.r * 0.6) this.hurtFriend(c, A.army);
    }, 0xff6a50);
  },

  /** The small lamps: put out by whoever stands in the ring, dark a while after, then lit again. */
  lampsUpdate(dt) {
    const B = this.keeper, T = this.world.tower, P = this.player, G = this.gaze, on2 = B.phase === 2 && B.mode === 'lamp' && B.pace <= 0;
    if (G.visible) { G.t += dt; G.material.opacity = 0.1 + 0.22 * Math.min(1, G.t / G.life); if (G.t >= G.life) G.visible = false; }
    const darkFor = this.gentle ? LAMP.darkGentle : LAMP.dark;
    const lamps = Object.values(T.lamps), inIt = (q, l) => Math.hypot(q.x - l.x, q.z - l.z) < l.r + 0.15;
    const run = lamps.some((l) => !l.lit && this.friends.some((q) => inIt(q, l))) ? (this.gentle ? LAMP.watchGentle : LAMP.watch) : 1;
    let dark = 0;
    for (const l of lamps) {
      const there = (q) => inIt(q, l);
      const who = on2 && P.down <= 0 && (there(P) ? P : this.friends.find(there));
      l.fill.material.opacity = 0.55;
      if (!on2) { l.p = 0; l.fill.scale.setScalar(1); if (B.phase !== 2) { l.lit = B.phase === 1; l.beamOn = 0; } l.ring.visible = l.fill.visible = B.phase === 2; continue; }
      l.ring.visible = l.fill.visible = true;
      if (l.lit) {
        l.p = Math.max(0, l.p + (who ? dt : -dt * 0.7));
        if (l.p >= LAMP.snuff) this.lampOut(l, darkFor);
        l.fill.scale.setScalar(Math.max(0.02, Math.min(1, l.p / LAMP.snuff)));
      } else {
        if (who) l.dark = darkFor; else l.dark -= dt * run;
        // (nearly lit again: the ring shrinks, and the flame starts to flicker up)
        l.fill.scale.setScalar(Math.max(0.02, l.dark / darkFor));
        if (l.dark < LAMP.warn && Math.sin(this.time * 16) > 0.2) l.k = Math.max(l.k, 0.35 * (1 - l.dark / LAMP.warn) + 0.1);
        if (l.dark <= 0) this.lampLit(l); else dark++;
      }
    }
    this.lampsDark = dark;
    T.great.k += ((B.phase === 2 && B.mode === 'fallen' ? 0.25 : B.phase === 2 ? 1.25 - dark * 0.22 : B.phase === 3 ? 0.7 : 1) - T.great.k) * Math.min(1, dt * 3);
    if (on2 && dark === 3) this.keeperFalls();
  },
  lampOut(l, darkFor) {
    const P = this.player;
    l.lit = false; l.p = 0; l.dark = darkFor; l.beamOn = 0;
    sfx('lampOut', l); this.fx.poof(l.x, C.y + 2.4, l.z, l.col, 16, 0.12, 2.4); this.fx.ring(l.x, C.y, l.z, l.r, l.col, 0.5);
    // what the lamp held comes free: souls (each lamp once a round) and a breath of magic
    if (!l.first) { l.first = true; this.releaseSoul(l.x, l.z, LAMP.souls); }
    P.mana = Math.min(this.stats.maxMana ?? 100, P.mana + LAMP.mana);
    this.lampOuts = (this.lampOuts || 0) + 1;
  },
  lampLit(l) { l.lit = true; l.p = 0; l.beamOn = 1; sfx('lampOn', l); this.fx.poof(l.x, C.y + 2.4, l.z, l.col, 10, 0.1, 2); },

  keeperFalls() {
    const B = this.keeper, P = this.player;
    B.falls++; B.mode = 'fallen'; B.away = false; B.open = this.gentle ? KEEPER.openGentle : KEEPER.open; B.ripost = B.open; B.held = 0; B.model.kneel = true; B.poise = 9999; B.poiseWait = 99;
    this.gaze.visible = false; this.fx.clear();
    for (const l of Object.values(this.world.tower.lamps)) l.first = false;
    sfx('stagger'); sfx('boom'); this.shake = Math.max(this.shake, 0.25);
    this.fx.poof(B.x, C.y + 2, B.z, LIGHT, 26, 0.14, 3.5);
    this.hud.toast(t('keeper.falls'), 3); this.say(t('keeper.falls'));
    P.lock = B;
  },

  // ---------- part 3: the ring of light ----------

  inRing(q) { return Math.hypot(q.x - C.cx, q.z - C.cz) < KEEPER.ring; },
  keeperRing() {
    const B = this.keeper, T = this.world.tower;
    B.phase = 3; B.rival = RIVAL_K.p3; B.mode = null; B.pace = 2.8; B.ripost = 0; B.model.kneel = false; B.ringOn = true; B.ringT = 2.4;
    this.resetRival(B); B.pcool = 0;
    this.clearShots(); this.fx.clear();
    for (const l of Object.values(T.lamps)) { l.lit = false; l.beamOn = 0; }
    T.curtain.visible = true;
    this.helpT = 5; B.heals = 0;
    sfx('bell');
    this.keeperSays('keeper.ring', 4);
    this.tipOnce('ring', t('tip.ring'));
  },

  /** The curtain: closed, it keeps you and her in and the creatures out (you may always walk in); while it is open
   * (she lost her balance) everyone passes. */
  ringUpdate(dt) {
    const B = this.keeper, m = this.world.tower.curtain, P = this.player;
    if (!B.ringOn) { m.visible = false; B.sealed = false; return; }
    B.ringT -= dt;
    const closed = B.sealed = B.ringT <= 0, R = KEEPER.ring; // (sealed: the creatures look for something else to do)
    B.ringK = (B.ringK ?? 0) + ((closed ? 1 : 0) - (B.ringK ?? 0)) * Math.min(1, dt * 5);
    m.scale.set(R, 0.35 + 0.65 * B.ringK, R); m.position.y = C.y + 1.7 * (0.35 + 0.65 * B.ringK);
    m.material.opacity = 0.08 + 0.62 * B.ringK + Math.sin(this.time * 3) * 0.04; m.children[0].material.opacity = 0.25 + 0.65 * B.ringK; m.rotation.y += dt * 0.3;
    if (!closed) { B.pIn = false; return; }
    const pr = Math.hypot(P.x - C.cx, P.z - C.cz);
    if (pr < R - 0.5) B.pIn = true;
    if (B.pIn && pr > R - 0.5) { P.x = C.cx + ((P.x - C.cx) / pr) * (R - 0.5); P.z = C.cz + ((P.z - C.cz) / pr) * (R - 0.5); }
    for (const c of this.friends) {
      const r = Math.hypot(c.x - C.cx, c.z - C.cz), lim = R + 0.3 + c.def.r;
      if (r >= lim) continue;
      const a = r > 0.1 ? Math.atan2(c.x - C.cx, c.z - C.cz) : Math.random() * 6.28, go = Math.min(lim - r, dt * 12);
      c.x += Math.sin(a) * go; c.z += Math.cos(a) * go;
      if (c.tg === B) { c.tg = null; if (c.state === 'wind') c.state = 'move'; }
    }
  },

  // ---------- lamplings ----------

  helpers(dt) {
    const B = this.keeper, T = this.world.tower;
    if (B.pace > 0 || B.mode === 'fallen') return;
    const mine = this.foes.filter((e) => e.alive && e.kind === 'lampling'), max = this.gentle ? HELP.maxGentle : HELP.max, cap = B.phase === 1 ? (this.friends.length >= 2 ? 2 : 1) : max;
    if ((this.helpT -= dt) <= 0) {
      this.helpT = HELP.every * (this.gentle ? 1.4 : 1) * (B.phase === 1 ? 1.6 : 1);
      if (mine.length < cap) { this.addLampling(); if (B.phase === 1 && mine.length + 1 < cap) this.addLampling(); }
    }
    for (const e of mine) {
      if (e.goal) continue;
      if (B.phase === 2) {
        const l = Object.values(T.lamps).filter((q) => !q.lit && !mine.some((o) => o.goal?.lamp === q)).sort((a, b) => Math.hypot(a.x - e.x, a.z - e.z) - Math.hypot(b.x - e.x, b.z - e.z))[0];
        if (l) e.goal = { x: l.x, z: l.z, near: 1.5, work: HELP.work, lamp: l, off: () => l.lit || B.phase !== 2 || B.mode !== 'lamp', done: () => this.lampLit(l) };
      } else if (B.phase === 3 && !B.told[`g${e.n}`]) {
        B.told[`g${e.n}`] = true;
        e.goal = { x: C.cx, z: C.cz, near: KEEPER.ring + 0.3, work: 1.2, off: () => B.phase !== 3, done: () => this.lamplingBrings(e) };
      }
    }
  },
  addLampling() {
    const P = this.player;
    // from the edge of the floor, away from you
    const a = Math.atan2(P.x - C.cx, P.z - C.cz) + Math.PI + (Math.random() - 0.5) * 2.2, p = at(C, a, CROWN_R - 1.4);
    const e = this.makeFoe('lampling', p.x, p.z, { minion: true, state: 'chase', notice: 1, n: (this.lampN = (this.lampN || 0) + 1) });
    this.foes.push(e);
    this.fx.poof(p.x, C.y + 0.8, p.z, 0xffd080, 14, 0.1, 2.6); sfx('notice');
    return e;
  },
  /** One got to the ring: its light goes to her (a little health back, a few times at most), and it goes out. */
  lamplingBrings(e) {
    const B = this.keeper;
    if (B.heals < HELP.heals && B.hp > 0) { B.heals++; B.hp = Math.max(B.hp, Math.min(Math.round(B.max * KEEPER.part3), B.hp + Math.round(B.max * HELP.heal))); }
    this.fx.poof(e.x, C.y + 1, e.z, 0xffd080, 18, 0.12, 3); this.fx.ring(B.x, C.y, B.z, 2.4, 0xffd080, 0.5); sfx('soul');
    e.alive = false; this.scene.remove(e.obj);
    if (!B.told.brings) { B.told.brings = true; this.hud.toast(t('keeper.brings'), 4); this.say(t('keeper.brings')); }
  },

  // ---------- the end of it ----------

  keeperYields() {
    const B = this.keeper, S = this.spireSave(), T = this.world.tower;
    B.state = 'yielded'; B.hp = 0; B.mode = null; B.mv = null; B.model.swing = null; B.model.guard = 0; B.model.kneel = true; B.ripost = 0; B.held = 0; B.ringOn = false; B.sealed = false; B.lift = 0; B.away = false;
    this.keeperGlow.material.opacity = 0; this.gaze.visible = false; T.curtain.visible = false; T.seal.on = false;
    this.clearShots(); this.fx.clear();
    for (const f of this.foes) if (f.minion && f.alive) this.foeDown(f);
    for (const l of Object.values(T.lamps)) { l.lit = true; l.beamOn = 0; l.ring.visible = l.fill.visible = false; }
    this.player.lock = null; this.hud.setBoss(null);
    S.won = true; this.save.ended = true;
    this.islandTell('spire');
    this.nightWon();
    this.store();
    sfx('win');
    this.keeperEnds();
  },
};
