import { t } from '../core/i18n.js';
import { sfx, voice, rumble } from '../core/audio.js';
import { heightAt, inWater } from './world.js';
import { WISP } from './library.js';
import { makeMossling, makeSpitter, makeWarden, setGlow, makeLampling, makeTollkin, makeGobbletome, makeAmberhorn } from './models.js';
import { turnTo } from './combat.js';
import { RED_CUE } from './bosses.js';

// The foes: each kind has two to four moves with their own tells (a pose and a glow), wind-ups, delays, combos and
// openings (the recovery after a move, when it stands still). A gold glow is a blow you can parry (it flashes bright
// just before it lands); a red one cannot be parried: roll or step out of it. Foes notice you by sight (in front of
// them) and by sound (closer; louder when you sprint, roll or fight), so an unaware one can be backstabbed. They go
// home when you run far. Poise: hits wear it down (it comes back after a while); at zero the foe staggers and can be
// riposted. In a group only two attack the wizard at once; the others keep a few steps off and circle.

const GOLD = 0xffb52a, RED = 0xff3a28;
const BLINK = 0.42; // an Inkwisp's shrink before the hop
const ATTACKING = new Set(['wind', 'leap', 'blink', 'charge']);
/** How many foes may attack the wizard at the same time. */
export const MAX_ATTACKERS = 2;
/** The foes of the vale harden with each rival that has knelt to you (a share more, each time), as your staff and your
 * health do: at first three quick blows throw a Mossling off balance; later it stands them, and you have to parry,
 * charge a blow or send the army in. */
export const TOUGH = { hp: 0.25, poise: 0.35, dmg: 0.12 };

/**
 * A move: min / max (the distance it is used from), w (how often), wind (the wind-up, s), parry (gold) or not (red),
 * dmg, reach and arc (cos of the half angle) for a blow in front, ring (a blow all round, radius), shot ({ n, v, dmg,
 * spread or gap }), leap (jumps at you), lunge (m), push, weight (stamina to block), knock (knocks you down), quake (a
 * shock ring), delay (the chance of holding the wind-up hold s longer), next (a combo: the move that follows), rest
 * (the opening after it), pose (what the model shows), charge ({ v, len, w }: it runs along a red strip), toll ({ r,
 * heal }: a bell that mends the foes round it).
 */
export const FOE = {
  moss: { hp: 40, poise: 26, speed: 3.6, aggro: 11, hear: 3, leash: 20, r: 0.55, keep: 3.3, turn: 2.5, stagger: 1.3, flinch: true, make: makeMossling,
    moves: {
      slam: { min: 0, max: 1.9, w: 3, wind: 0.65, parry: true, dmg: 14, reach: 1.75, arc: 0.3, lunge: 0.9, rest: 0.9, delay: 0.3, hold: 0.35, pose: 'slam' },
      swipe: { min: 0, max: 1.8, w: 2, wind: 0.5, parry: true, dmg: 10, reach: 1.8, arc: 0, lunge: 0.5, rest: 0, next: 'swipe2', pose: 'swipe' },
      swipe2: { combo: true, wind: 0.34, parry: true, dmg: 10, reach: 1.8, arc: 0, lunge: 0.6, rest: 1.1, pose: 'swipe2' },
      leap: { min: 3, max: 6.5, w: 2.5, wind: 0.8, parry: false, dmg: 16, reach: 1.5, leap: true, rest: 1.3, pose: 'leap' },
    } },
  spit: { hp: 30, poise: 18, speed: 0, aggro: 16, hear: 6, leash: 24, r: 0.5, turn: 5, stagger: 1.4, flinch: true, make: makeSpitter,
    moves: {
      spit: { min: 2.6, max: 16, w: 3, wind: 0.9, parry: false, shot: { n: 1, v: 13, dmg: 11 }, rest: 1.6, pose: 'spit' },
      spray: { min: 3, max: 11, w: 1.5, wind: 1.25, parry: false, shot: { n: 3, spread: 0.24, v: 11.5, dmg: 8 }, rest: 2.2, pose: 'spray' },
      lash: { min: 0, max: 2.7, w: 5, wind: 0.55, parry: true, dmg: 10, ring: 2.6, push: 3, rest: 1.2, pose: 'lash' },
    } },
  // the Stonewarden: slow and heavy; its shield stops bolts and light blows from the front (a heavy blow knocks it aside)
  warden: { hp: 110, poise: 70, speed: 2.5, aggro: 12, hear: 4, leash: 14, r: 0.75, keep: 3.6, turn: 1.6, stagger: 1.6, shield: true, make: makeWarden,
    moves: {
      slam: { min: 0, max: 2.5, w: 3, wind: 1.05, parry: true, dmg: 26, reach: 2.5, arc: 0.3, lunge: 0.5, rest: 1.3, quake: true, knock: true, delay: 0.35, hold: 0.45, pose: 'slam' },
      bash: { min: 0, max: 1.9, w: 2, wind: 0.45, parry: false, dmg: 12, reach: 1.9, arc: 0.4, lunge: 0.8, rest: 0.9, weight: 55, push: 2.5, pose: 'bash' },
      sweep: { min: 0, max: 2.7, w: 2, wind: 0.9, parry: false, dmg: 18, reach: 2.8, arc: -0.3, lunge: 0.3, rest: 0, next: 'slam2', pose: 'sweep' },
      slam2: { combo: true, wind: 0.75, parry: true, dmg: 24, reach: 2.5, arc: 0.3, lunge: 0.7, rest: 1.6, quake: true, knock: true, delay: 0.5, hold: 0.35, pose: 'slam' },
    } },
  // the Inkwisp (the Drowned Library): it hops instead of walking
  wisp: { ...WISP, poise: 16, hear: 5, stagger: 1.2, flinch: true, turn: 6,
    moves: {
      bolt: { min: 2.6, max: 14, w: 3, wind: 0.8, parry: false, shot: { n: 1, v: 10, dmg: 12 }, rest: 1.3, pose: 'bolt' },
      twin: { min: 3, max: 14, w: 1.5, wind: 0.95, parry: false, shot: { n: 2, gap: 0.35, v: 10, dmg: 10 }, rest: 1.5, pose: 'bolt' },
      splash: { min: 0, max: 2.7, w: 5, wind: 0.6, parry: false, dmg: 12, ring: 2.6, push: 3, rest: 1.4, pose: 'splash' },
    } },
  // the Tollkin (the ruins): it does not want to fight. While it has friends in a fight it keeps behind them and rings
  // its great bell: they mend and stand firm again. So: get to it first, or send the army. Any blow stops the mallet.
  // Alone it throws the sound of its bell at you, and rings it in your face if you come close
  toll: { hp: 32, poise: 10, speed: 3.7, aggro: 11, hear: 4, leash: 18, r: 0.5, keep: 8.5, turn: 5, stagger: 1.7, flinch: true, bell: true, color: 0xffd070, make: makeTollkin,
    moves: {
      toll: { special: true, wind: 1.5, parry: false, toll: { r: 11, heal: 0.35 }, rest: 1.0, pose: 'toll' },
      clang: { min: 3.4, max: 12, w: 3, wind: 1.0, parry: false, shot: { n: 1, v: 8, dmg: 10 }, rest: 1.8, pose: 'clang' },
      burst: { min: 0, max: 2.8, w: 4, wind: 0.85, parry: false, dmg: 9, ring: 3, push: 4, rest: 1.7, pose: 'clang' },
    } },
  // the Gobbletome (the library): a pile of books like any other, until you stand next to it (its ribbon stirs now and
  // then: look before you walk by, and strike first). Its three bites come in one go, the last one red
  tome: { hp: 46, poise: 24, speed: 3.3, aggro: 9, hear: 0, leash: 14, r: 0.55, keep: 3.2, turn: 3, stagger: 1.5, flinch: true, hides: 2.0, color: 0xf0e4c4, make: makeGobbletome,
    moves: {
      snap: { min: 0, max: 1.9, w: 4, wind: 0.6, parry: true, dmg: 10, reach: 1.75, arc: 0.2, lunge: 0.6, rest: 0, next: 'snap2', pose: 'snap' },
      snap2: { combo: true, wind: 0.42, parry: true, dmg: 10, reach: 1.75, arc: 0.2, lunge: 0.7, rest: 0, next: 'gulp', pose: 'snap' },
      gulp: { combo: true, wind: 0.75, parry: false, dmg: 18, reach: 1.9, arc: 0.1, lunge: 1.1, rest: 1.9, delay: 0.4, hold: 0.35, pose: 'snap' },
      pages: { min: 3, max: 11, w: 2, wind: 1.0, parry: false, shot: { n: 5, spread: 0.3, v: 9, dmg: 8 }, rest: 1.6, pose: 'pages' },
    } },
  // the Amberhorn (the terraces): it paws the ground, and then it runs, straight on, along the red strip. Step out of
  // it; it needs a while to turn round. Into a wall, a rock or a tree, it knocks itself silly (a riposte)
  horn: { hp: 84, poise: 48, speed: 2.7, aggro: 14, hear: 4, leash: 24, r: 0.7, keep: 6.5, turn: 2.2, stagger: 2.2, big: true, make: makeAmberhorn,
    moves: {
      charge: { min: 3.6, max: 12, w: 4, wind: 1.15, parry: false, dmg: 20, charge: { v: 12.5, len: 11.5, w: 1.7 }, knock: true, weight: 60, rest: 1.7, pose: 'charge' },
      toss: { min: 0, max: 2.4, w: 3, wind: 0.75, parry: true, dmg: 16, reach: 2.2, arc: 0.35, lunge: 0.7, push: 2, rest: 1.3, delay: 0.3, hold: 0.4, pose: 'toss' },
      kick: { min: 0, max: 1.6, w: 1.2, wind: 0.6, parry: false, dmg: 12, ring: 2.1, push: 3.5, rest: 1.1, pose: 'toss' },
    } },
  // the lampling (inside the Soulspire): small and brave; it bumps you with its hot head (gold), or puffs a ring of
  // sparks (red). goal: it has a lamp to light first (keeper.js)
  lampling: { hp: 26, poise: 14, speed: 3.9, aggro: 14, hear: 6, leash: 40, r: 0.38, keep: 2.6, turn: 5, stagger: 1.4, flinch: true, make: makeLampling,
    moves: {
      bump: { min: 0, max: 1.7, w: 3, wind: 0.6, parry: true, dmg: 9, reach: 1.5, arc: 0.3, lunge: 0.9, rest: 1.1, pose: 'bump' },
      puff: { min: 0, max: 1.5, w: 1, wind: 0.75, parry: false, dmg: 9, ring: 1.7, push: 1.5, rest: 1.3, pose: 'puff' },
    } },
};

/** The souls a beaten foe leaves on the ground (a rival's helpers leave none). Souls pay for levels (stats.js PRICES)
 * and for creatures (army.js ARMY_COST): balanced together, so a player who mixes both ends near level 10 with an
 * army of three to five. */
export const FOE_SOULS = { small: 2, shield: 3 }; // (3 for the big ones: the Stonewarden and the Amberhorn)

const toughDmg = (e, dmg) => Math.round(dmg * (1 + TOUGH.dmg * (e.tough || 0)));

export const FoesMixin = {
  makeFoe(kind, x, z, extra = {}) {
    const def = FOE[kind];
    const obj = def.make();
    obj.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    obj.position.set(x, heightAt(x, z), z);
    this.scene.add(obj);
    const face = extra.face ?? Math.PI * Math.random() * 2, n = extra.camp ? this.foeRank() : 0, hp = Math.round(def.hp * (1 + TOUGH.hp * n)), poise = Math.round(def.poise * (1 + TOUGH.poise * n));
    return { kind, def, obj, x, z, hx: x, hz: z, hp, max: hp, tough: n, maxPoise: poise, poise, poiseWait: 0, state: 'idle', t: Math.random() * 2, cool: 0.5, face, homeFace: face, lookT: 2 + Math.random() * 3,
      notice: 0, slow: 0, flash: 0, alive: true, push: { x: 0, z: 0 }, ripost: 0, held: 0, side: Math.random() < 0.5 ? 1 : -1, ...extra, ...(extra.face === undefined ? {} : { face, homeFace: face }) };
  },

  /** Is this foe still a harmless pile of books? (Not to be aimed at: that would give it away.) */
  hiding(e) { return !!e.def.hides && (e.state === 'idle' || e.state === 'home') && !(e.notice >= 1); },

  /** Is this foe attacking the wizard right now (winding up, leaping, hopping in to)? */
  attacksPlayer(e) { return e.alive && ATTACKING.has(e.state) && e.aimAt?.who === this.player; },

  /** Who a foe goes for: a sturdy creature close by draws them (its taunt), else the nearest of the wizard and the
   * creatures (the wizard by a metre's margin). */
  foeTarget(e) {
    const P = this.player;
    // a rival's helpers are there for your creatures: while you have any, they keep them busy (and you have the rival)
    if (e.helper && this.friends.length) {
      const f = this.friends.reduce((a, b) => (Math.hypot(a.x - e.x, a.z - e.z) < Math.hypot(b.x - e.x, b.z - e.z) ? a : b));
      return { x: f.x, z: f.z, who: f, d: Math.hypot(f.x - e.x, f.z - e.z) };
    }
    let best = { x: P.x, z: P.z, who: P, d: Math.hypot(P.x - e.x, P.z - e.z) };
    for (const f of this.friends) {
      const d = Math.hypot(f.x - e.x, f.z - e.z);
      if (f.d.taunt && d < f.d.taunt) return { x: f.x, z: f.z, who: f, d };
      if (d < best.d - 1) best = { x: f.x, z: f.z, who: f, d };
    }
    return best;
  },

  /** Is a rival in a duel in the middle of a move? */
  rivalActs() { return [this.boss, this.quill, this.third].some((B) => B?.state === 'duel' && !['duel', 'after', 'stagger', 'guard', 'harden'].includes(B.mode)); },

  updateFoes(dt) {
    const P = this.player;
    // at most two attack the wizard at once (the others wait their turn)
    let busy = 0;
    for (const e of this.foes) if (this.attacksPlayer(e)) busy++;
    for (const e of this.foes) {
      if (!e.alive) continue;
      const D = e.def;
      e.t -= dt; e.cool -= dt; e.slow = Math.max(0, e.slow - dt); e.ripost = Math.max(0, e.ripost - dt);
      // poise comes back after a while without hits
      e.poiseWait -= dt;
      if (e.poiseWait <= 0) e.poise = Math.min(Math.max(D.poise, e.maxPoise || 0), e.poise + D.poise * 0.6 * dt);
      const tg = this.foeTarget(e);
      const distP = Math.hypot(P.x - e.x, P.z - e.z), fromHome = Math.hypot(e.x - e.hx, e.z - e.hz);
      // (may it start an attack on its target? A rival's helper lets the rival go first: never both at you at once)
      const free = tg.who !== P || (busy < MAX_ATTACKERS && !(e.helper && this.rivalActs()));
      if (e.held > 0) {
        // held for a riposte or a backstab: still, until the blow lands
        e.held -= dt;
        if (e.held <= 0) { e.state = 'rest'; e.t = 0.9; }
      } else if (e.state === 'wind') this.foeWind(e, dt);
      else if (e.state === 'leap') this.foeLeap(e, dt);
      else if (e.state === 'charge') this.foeCharge(e, dt);
      else if (e.state === 'away') {
        const dx = e.x - tg.x, dz = e.z - tg.z, d = Math.hypot(dx, dz) || 1;
        e.x += (dx / d) * 6 * dt; e.z += (dz / d) * 6 * dt; e.face = turnTo(e.face, Math.atan2(dx, dz), dt * 7);
        if (d > 7 || e.t <= 0) { e.state = 'chase'; e.cool = 0; if (d > D.moves.charge.min && free) { e.face = Math.atan2(-dx, -dz); this.startMove(e, 'charge', tg); if (tg.who === P) busy++; } }
      }
      else if (e.state === 'rest') {
        // the opening after a move (a second ink bolt may still be on its way)
        if (e.volley > 0 && (e.volT -= dt) <= 0) { this.foeShot(e, e.mv, e.aimAt, 0); e.volley--; e.volT = e.mv.shot.gap; }
        if (e.t <= 0) { e.state = 'chase'; e.cool = 0.3 + Math.random() * 0.7; }
      } else if (e.state === 'stagger' || e.state === 'flinch') {
        if (e.t <= 0) { e.state = 'chase'; e.cool = Math.max(e.cool, 0.35); }
      } else if (D.blink) {
        if (this.updateWisp(e, dt, tg, distP, free)) busy++;
      } else if (e.state === 'idle' && D.hides) {
        // a pile of books: it waits until someone stands beside it
        const near = [P, ...this.friends].find((q) => Math.hypot(q.x - e.x, q.z - e.z) < D.hides * (q === P ? (P.speed > 0.2 && P.speed < 3.2 ? 0.75 : 1) : 0.7)); // (walk softly, and it lets you come closer)
        if (near) {
          this.foeAware(e);
          e.face = Math.atan2(near.x - e.x, near.z - e.z); e.cool = 0;
          this.fx.poof(e.x, heightAt(e.x, e.z) + 0.7, e.z, 0xf0e4c4, 12, 0.1, 2.4); sfx('stagger', e);
          this.tipOnce('tome', t('tip.tome'));
          this.startMove(e, 'snap', { x: near.x, z: near.z, who: near });
          if (near === P) busy++;
        }
      } else if (e.state === 'idle') {
        this.foeSense(e, dt, distP);
        if (e.notice < 0.35) {
          // looking about now and then (from where it stands guard)
          if ((e.lookT -= dt) <= 0) { e.lookTo = e.homeFace + (Math.random() - 0.5) * 1.3; e.lookT = 2.5 + Math.random() * 3; }
          if (e.lookTo !== undefined) e.face = turnTo(e.face, e.lookTo, dt * 0.8);
        }
      } else if (e.state === 'home') {
        const dx = e.hx - e.x, dz = e.hz - e.z, d = Math.hypot(dx, dz);
        if (d < 0.5) { e.state = 'idle'; e.hp = e.max; e.poise = e.maxPoise; e.notice = 0; e.lookTo = e.homeFace; } else { e.x += (dx / d) * D.speed * dt; e.z += (dz / d) * D.speed * dt; e.face = Math.atan2(dx, dz); }
        if (distP < D.aggro * 0.6 && !D.hides) this.foeSense(e, dt * 2, distP);
      } else if (e.state === 'chase') {
        if (fromHome > D.leash && distP > 8) { e.state = 'home'; e.notice = 0; }
        else if (e.goal && this.foeGoal(e, dt)) { /* (on its way to a lamp) */ }
        else if (D.bell && this.foeBell(e, dt, tg)) { /* (behind its friends, ringing) */ }
        else if (this.foeChase(e, dt, tg, free)) busy++;
        if (D.bell && distP < 13) this.tipOnce('toll', t('tip.toll'));
        if (D.moves.charge && distP < 13) this.tipOnce('horn', t('tip.horn'));
      }
      if (D.shield) {
        e.guardOff = Math.max(0, (e.guardOff || 0) - dt);
        if (e.state === 'chase' && distP < 15) this.tipOnce('warden', t('tip.warden'));
      }
      // shoves (spells, blows) and keeping apart
      e.x += e.push.x * dt; e.z += e.push.z * dt;
      const k = Math.max(0, 1 - dt * 6); e.push.x *= k; e.push.z *= k;
      for (const o of this.foes) if (o !== e && o.alive) { const dx = e.x - o.x, dz = e.z - o.z, d = Math.hypot(dx, dz); if (d < 1.1 && d > 0.01) { e.x += (dx / d) * (1.1 - d) * 0.5; e.z += (dz / d) * (1.1 - d) * 0.5; } }
      const cx = e.x, cz = e.z;
      this.world.collide(e, D.r);
      if (e.state === 'charge') this.foeCrash(e, cx - e.x, cz - e.z);
      e.flash -= dt;
      if (e.state !== 'wind') setGlow(e.obj, e.flash > 0 ? 0.9 : e.ripost > 0 ? 0.35 + 0.25 * Math.sin(this.time * 14) : 0, e.flash > 0 ? 0xffffff : 0xffe08a);
      if (e.ring > 0) e.ring = Math.max(0, e.ring - dt * 0.6);
      if (D.hides) e.hide = this.hiding(e) && e.state === 'idle' ? Math.min(1, (e.hide ?? 1) + dt * 2.5) : Math.max(0, (e.hide ?? 1) - dt * 9);
      e.obj.position.set(e.x, heightAt(e.x, e.z) + (e.air || 0), e.z);
      e.obj.rotation.y = e.face;
      // the pose: walking, the wind-up of the move, the blow just struck, staggered, the warden's guard
      e.strike = Math.max(0, (e.strike || 0) - dt * 2.2);
      const moving = D.speed > 0 && (e.state === 'chase' || e.state === 'home' || e.state === 'away') ? 1 : 0;
      e.move = (e.move || 0) + (moving - (e.move || 0)) * Math.min(1, dt * 8);
      const reel = e.state === 'stagger' || e.held > 0 ? 1 : e.state === 'flinch' ? 0.5 : 0;
      e.reel = (e.reel || 0) + (reel - (e.reel || 0)) * Math.min(1, dt * 10);
      const wind = e.state === 'wind' ? Math.min(1, (e.wind - e.t) / e.windBase) : e.state === 'leap' ? 1 : -1;
      e.obj.userData.anim?.({ t: this.time + e.hx, move: e.move, wind, atk: e.pose, strike: e.strike, guardOff: e.guardOff, fade: e.fade || 0, stagger: e.reel, air: e.air || 0, busy: e.busy, bell: e.ring || 0, run: e.state === 'charge' ? 1 : 0, hide: e.hide || 0 });
    }
    this.maxAttackers = Math.max(this.maxAttackers || 0, busy); // (tests)
  },

  /** An unaware foe: does it see or hear the wizard (or a creature, close by)? Notice builds up; at 1 it comes for you. */
  foeSense(e, dt, distP) {
    const P = this.player, D = e.def;
    const dx = P.x - e.x, dz = P.z - e.z;
    const ahead = (dx * Math.sin(e.face) + dz * Math.cos(e.face)) / (distP || 1);
    let rate = 0;
    const hush = this.stats?.noticeMul ?? 1, aggro = D.aggro * hush; // (the Hush Ring: seen and heard from less far)
    if (distP < aggro && ahead > 0.2) rate = 2.2 * (1.4 - distP / aggro); // seen: quicker when close
    const loud = P.sprint || P.roll > 0 || P.atk || P.cast ? 2.2 : P.speed > 3.2 ? 1 : 0.45; // sneaking is quiet
    if (distP < D.hear * loud * hush) rate = Math.max(rate, 3);
    // a creature is noticed when it comes close, or is seen near in front (one that follows you keeps a few steps
    // behind, so sneaking up for a backstab still works)
    for (const f of this.friends) {
      const fx = f.x - e.x, fz = f.z - e.z, fd = Math.hypot(fx, fz), ahead = (fx * Math.sin(e.face) + fz * Math.cos(e.face)) / (fd || 1);
      if (fd < D.hear * 1.2 || (ahead > 0.2 && fd < D.aggro * 0.45)) rate = Math.max(rate, 3);
    }
    e.notice = rate > 0 ? e.notice + rate * dt : Math.max(0, e.notice - 0.3 * dt);
    if (e.notice > 0.35) e.face = turnTo(e.face, Math.atan2(dx, dz), dt * 3); // something there? it turns to look
    if (e.notice >= 1) this.foeAware(e);
  },

  /** The foe notices the wizard: a spark of light over its head, and its neighbours look up too. */
  foeAware(e) {
    if (e.state !== 'idle' && e.state !== 'home') return;
    e.state = 'chase'; e.notice = 1; e.cool = Math.max(e.cool, 0.4);
    this.fx.poof(e.x, heightAt(e.x, e.z) + (e.def.shield ? 2.8 : 1.9), e.z, 0xffe070, 6, 0.07, 1.6);
    voice(e.kind, e, 'angry');
    for (const o of this.foes) if (o.alive && o.state === 'idle' && !o.def.hides && Math.hypot(o.x - e.x, o.z - e.z) < 7) o.notice = Math.max(o.notice, 0.7);
  },

  /** A foe with an errand (e.goal: { x, z, near, work, done() }): there first, then its work there; true while at it. */
  foeGoal(e, dt) {
    const G = e.goal, dx = G.x - e.x, dz = G.z - e.z, d = Math.hypot(dx, dz) || 1;
    if (G.off?.()) { e.goal = null; e.busy = false; return false; }
    e.face = turnTo(e.face, Math.atan2(dx, dz), dt * 6);
    if (d > G.near) { const v = e.def.speed * (e.slow > 0 ? 0.55 : 1) * dt; e.x += (dx / d) * v; e.z += (dz / d) * v; G.t = 0; e.busy = false; return true; }
    e.busy = true; G.t = (G.t || 0) + dt;
    if (G.t >= G.work) { e.goal = null; e.busy = false; G.done(e); }
    return true;
  },

  /** Aware: come closer and attack when it may; else keep a few steps off and circle. Returns true if it started one. */
  foeChase(e, dt, tg, free) {
    const D = e.def, dx = tg.x - e.x, dz = tg.z - e.z, d = Math.hypot(dx, dz) || 1, slowK = (e.slow > 0 ? 0.55 : 1) * (inWater(e.x, e.z) ? 0.7 : 1);
    e.face = turnTo(e.face, Math.atan2(dx, dz), dt * 6);
    let started = false;
    // (an Amberhorn with you at its side: more often than not it trots off for a new run-up)
    if (free && e.cool <= 0 && D.moves.charge && d < 3.4 && Math.random() < 0.6) { e.state = 'away'; e.t = 1.5; return false; }
    if (free && e.cool <= 0) { const id = this.pickMove(e, d); if (id) { this.startMove(e, id, tg); started = true; } }
    if (!started && D.speed > 0) {
      // with a turn coming, close in (to the nearest move's reach); else hold a few steps off and circle round
      const want = free ? 1.4 : D.keep;
      const fwd = d > want + 0.3 ? 1 : d < want - 0.8 ? -0.5 : 0;
      if ((e.sideT = (e.sideT || 0) - dt) <= 0) { e.side = -e.side; e.sideT = 2 + Math.random() * 2.5; }
      let side = free ? 0 : e.side * 0.45;
      // two on you at once: the farther one comes round to your side instead of queueing up behind the first (you see
      // it go: turn so that both are in front of you, or let a creature take one)
      const P = this.player;
      if (tg.who === P && d < 7 && this.foes.some((o) => o !== e && o.alive && o.def.speed > 0 && o.state !== 'idle' && o.state !== 'home' && Math.hypot(o.x - P.x, o.z - P.z) < d)) {
        const fx = Math.sin(P.face), fz = Math.cos(P.face);
        if ((-dx * fx - dz * fz) / d > 0.25) side = -dx * fz + dz * fx > 0 ? 0.9 : -0.9;
      }
      e.x += ((dx / d) * fwd + (-dz / d) * side) * D.speed * slowK * dt;
      e.z += ((dz / d) * fwd + (dx / d) * side) * D.speed * slowK * dt;
    }
    return started;
  },

  /** A Tollkin with friends in the fight: it keeps well away, on their far side, and rings the bell now and then. */
  foeBell(e, dt, tg) {
    const r = e.def.moves.toll.toll.r, mates = this.foes.filter((o) => o !== e && o.alive && !o.def.bell && !['idle', 'home'].includes(o.state) && Math.hypot(o.x - e.x, o.z - e.z) < r + 6);
    if (!mates.length) return false;
    const P = this.player, dx = tg.x - e.x, dz = tg.z - e.z, d = Math.hypot(dx, dz) || 1;
    // (cornered, it fights)
    if (d < 2.4) return false;
    e.tollT = (e.tollT ?? 2.2) - dt;
    const hurt = mates.filter((o) => (o.hp < o.max * 0.85 || o.poise < o.maxPoise * 0.6) && Math.hypot(o.x - e.x, o.z - e.z) < r);
    if (e.tollT <= 0 && hurt.length) { e.tollT = 6.5; this.startMove(e, 'toll', tg); return true; }
    // where it wants to be: behind its nearest friend, seen from you
    const m = mates.reduce((a, b) => (Math.hypot(a.x - e.x, a.z - e.z) < Math.hypot(b.x - e.x, b.z - e.z) ? a : b)), mx = m.x - P.x, mz = m.z - P.z, ml = Math.hypot(mx, mz) || 1;
    const gx = m.x + (mx / ml) * 5.5 - e.x, gz = m.z + (mz / ml) * 5.5 - e.z, gl = Math.hypot(gx, gz);
    e.face = turnTo(e.face, Math.atan2(dx, dz), dt * 5);
    if (gl > 1.2) { const v = e.def.speed * (e.slow > 0 ? 0.55 : 1) * dt; e.x += (gx / gl) * v; e.z += (gz / gl) * v; }
    return true;
  },

  /** The great bell sounds: the foes round it mend, and stand firm again. */
  foeToll(e) {
    const T = e.mv.toll, y = heightAt(e.x, e.z);
    e.ring = 1; this.tolls = (this.tolls || 0) + 1;
    sfx('bell', e); this.shake = Math.max(this.shake, 0.08);
    this.fx.ring(e.x, y, e.z, T.r, 0xffd070, 0.9); this.fx.ring(e.x, y, e.z, T.r * 0.6, 0xffe8a8, 0.7);
    for (const o of this.foes) {
      if (o === e || !o.alive || o.state === 'idle' || Math.hypot(o.x - e.x, o.z - e.z) > T.r) continue;
      o.hp = Math.min(o.max, o.hp + Math.round(o.max * T.heal * (this.gentle ? 0.6 : 1))); o.poise = o.maxPoise;
      this.fx.poof(o.x, heightAt(o.x, o.z) + 1.2, o.z, 0xffe08a, 12, 0.1, 1.6);
    }
  },

  /** Running along its strip: whoever is in the way is knocked over (once). */
  foeCharge(e, dt) {
    const C = e.mv.charge, R = e.run, P = this.player, fx = Math.sin(e.face), fz = Math.cos(e.face), step = C.v * dt;
    e.x += fx * step; e.z += fz * step; R.left -= step;
    if ((R.dust -= dt) <= 0) { R.dust = 0.07; this.fx.poof(e.x - fx * 0.8, heightAt(e.x, e.z) + 0.15, e.z - fz * 0.8, 0xc0a880, 3, 0.12, 1.2); }
    const hit = (o, r) => { const dx = o.x - e.x, dz = o.z - e.z, a = dx * fx + dz * fz; return a > -0.6 && a < 1.5 && Math.abs(dx * fz - dz * fx) < C.w * 0.5 + r * 0.6; };
    if (!R.hit.has(P) && hit(P, 0.4)) {
      // (rolled through: it goes by. A guard holds it, at a cost)
      const res = this.hurtPlayer(toughDmg(e, e.mv.dmg), { x: fx * 2.2, z: fz * 2.2 }, { from: e, parry: false, weight: e.mv.weight, knock: true, by: { who: e.kind, kind: 'strip' } });
      if (res) R.hit.add(P);
    }
    for (const f of [...this.friends]) if (!R.hit.has(f) && hit(f, f.def.r)) { R.hit.add(f); this.hurtFriend(f, e.mv.dmg); }
    if (R.left <= 0) { e.state = 'rest'; e.t = e.mv.rest; e.run = null; sfx('dodge', e); }
  },

  /** Did something solid stop the charge (push: how far it was set back this step)? Then it has knocked itself silly. */
  foeCrash(e, px, pz) {
    const back = px * Math.sin(e.face) + pz * Math.cos(e.face);
    if (back < 0.09) return;
    const y = heightAt(e.x, e.z);
    e.run = null; this.crashes = (this.crashes || 0) + 1;
    this.shake = Math.max(this.shake, 0.3); sfx('boom', e);
    this.fx.ring(e.x + Math.sin(e.face) * 0.9, y, e.z + Math.cos(e.face) * 0.9, 2, 0xffc060, 0.35);
    this.fx.poof(e.x + Math.sin(e.face), y + 1, e.z + Math.cos(e.face), 0xffb040, 16, 0.12, 3);
    this.foeStagger(e);
  },

  /** A move for this distance (by weight), or none. */
  pickMove(e, d) {
    const list = Object.entries(e.def.moves).filter(([, m]) => !m.combo && !m.special && d >= m.min && d <= m.max + e.def.r * 0.4);
    let sum = 0; for (const [, m] of list) sum += m.w;
    let r = Math.random() * sum;
    for (const [id, m] of list) { r -= m.w; if (r <= 0) return id; }
    return null;
  },

  startMove(e, id, tg) {
    const mv = e.def.moves[id];
    e.mv = mv; e.pose = mv.pose; e.state = 'wind'; e.cue = false;
    e.windBase = mv.wind * this.windK;
    e.hold = mv.delay && Math.random() < mv.delay ? mv.hold * this.windK : 0; // a delayed blow: it holds the wind-up
    e.wind = e.t = e.windBase + e.hold; e.aimAt = tg;
    sfx(mv.shot ? 'shots' : mv.parry ? 'gold' : 'red', e);
    // (a charge shows its strip; it follows you until the last moment: foeWind)
    if (mv.charge) { const C = mv.charge; e.strip = this.fx.warnPath(heightAt, e.x, e.z, e.face, C.len, C.w, e.wind); }
    if (!this.save.tips.block && tg.who === this.player && mv.parry) this.tipOnce('block', t('tip.block'));
    if (!this.save.tips.red && tg.who === this.player && !mv.parry) this.tipOnce('red', t('tip.red'));
  },

  /** The wind-up: the glow grows (gold: parryable; red: not), the foe turns to follow, then the move goes off. */
  foeWind(e, dt) {
    const mv = e.mv, tg = e.aimAt, k = Math.min(1, (e.wind - e.t) / e.windBase);
    // a gold blow flashes bright a moment before it lands: that is when to raise the guard to parry
    if (mv.parry && !e.cue && e.t <= 0.26) {
      e.cue = true;
      this.fx.poof(e.x + Math.sin(e.face) * 0.5, heightAt(e.x, e.z) + (e.def.shield ? 2.6 : 1.6), e.z + Math.cos(e.face) * 0.5, 0xffe9a0, 8, 0.08, 1.2);
      sfx('glint', e);
    }
    // (a red one flares too, a little earlier: that is when to roll)
    const red = !mv.parry && !mv.shot && e.t + (mv.leap ? 0.38 : 0) <= RED_CUE;
    if (red && !e.cue) { e.cue = true; this.fx.poof(e.x + Math.sin(e.face) * 0.5, heightAt(e.x, e.z) + (e.def.shield ? 2.6 : 1.6), e.z + Math.cos(e.face) * 0.5, 0xff8a70, 6, 0.08, 1.2); sfx('redcue', e); }
    const flare = red || (mv.parry && e.t <= 0.26) ? 1.4 : k * (e.hold > 0 && e.t > e.hold ? 1 : 0.9 + 0.1 * Math.sin(this.time * 20));
    setGlow(e.obj, flare, mv.parry ? GOLD : RED);
    // it tracks you during the wind-up, but not in its last moment (a late step aside works)
    const who = tg.who.alive === false ? this.player : tg.who;
    if (mv.charge) {
      // it takes aim, and stands by it for the last 0.45 s: then is the time to step aside
      if (e.t > 0.45 * this.windK) e.face = turnTo(e.face, Math.atan2(who.x - e.x, who.z - e.z), dt * 4);
      e.strip?.lay(e.x, e.z, e.face);
    } else if (e.t > 0.22 && !mv.leap) e.face = turnTo(e.face, Math.atan2(who.x - e.x, who.z - e.z), dt * e.def.turn);
    else if (mv.leap && e.t > 0.15) e.face = turnTo(e.face, Math.atan2(who.x - e.x, who.z - e.z), dt * 6);
    if (e.t <= 0) this.foeStrike(e);
  },

  /** The move goes off: a blow in front, a blow all round, shots, or a leap. Then its combo, or its opening. */
  foeStrike(e) {
    const mv = e.mv, D = e.def, P = this.player, tg = e.aimAt;
    const who = tg.who.alive === false ? P : tg.who;
    setGlow(e.obj, 0);
    e.strike = 1;
    if (mv.leap) {
      // a leap at where you are: a red jump; roll from under it
      const dx = who.x - e.x, dz = who.z - e.z, d = Math.hypot(dx, dz) || 1, go = Math.min(d - 0.7, 6.5);
      e.leap = { x0: e.x, z0: e.z, x1: e.x + (dx / d) * go, z1: e.z + (dz / d) * go, t: 0, dur: 0.38 };
      e.state = 'leap';
      sfx('dodge', e);
      return;
    }
    if (mv.charge) { e.state = 'charge'; e.run = { left: mv.charge.len, hit: new Set(), dust: 0 }; e.strip = null; sfx('charge', e); return; }
    if (mv.toll) { this.foeToll(e); e.state = 'rest'; e.t = mv.rest; return; }
    if (e.def.bell) { e.ring = 1; sfx('bell', e, 0.5); }
    if (mv.shot) {
      this.foeShot(e, mv, tg, mv.shot.spread || 0);
      if (mv.shot.gap) { e.volley = mv.shot.n - 1; e.volT = mv.shot.gap; }
    } else {
      const fx = Math.sin(e.face), fz = Math.cos(e.face);
      if (mv.lunge) { e.x += fx * mv.lunge; e.z += fz * mv.lunge; }
      const y = heightAt(e.x, e.z);
      let hit;
      if (mv.ring) {
        this.fx.ring(e.x, y, e.z, mv.ring, mv.parry ? 0xffd070 : 0xff7060, 0.3);
        hit = (x, z, r) => Math.hypot(x - e.x, z - e.z) < mv.ring + r;
      } else {
        this.fx.ring(e.x + fx * mv.reach * 0.55, y, e.z + fz * mv.reach * 0.55, mv.reach * 0.65, mv.parry ? 0xfff0a0 : 0xff9a80, 0.25);
        hit = (x, z, r) => { const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz); return d < mv.reach + r + 0.25 && ((dx * fx + dz * fz) / (d || 1) > mv.arc || d < D.r + r + 0.2); };
      }
      if (mv.quake) { this.shake = Math.max(this.shake, 0.25); sfx('boom', e); this.fx.ring(e.x + fx * 1.6, y, e.z + fz * 1.6, 2.2, 0xd8c8a8, 0.35); }
      else sfx('swing', e);
      if (hit(P.x, P.z, 0.4)) {
        const dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz) || 1, pk = mv.push || 0.8;
        const res = this.hurtPlayer(toughDmg(e, mv.dmg), mv.ring ? { x: (dx / d) * pk, z: (dz / d) * pk } : { x: fx * pk, z: fz * pk }, { from: e, parry: mv.parry, weight: mv.weight, knock: mv.knock, by: { who: e.kind, kind: mv.ring && !mv.parry ? 'around' : mv.parry ? 'gold' : 'red', held: e.hold > 0 } });
        if (res === 'parry') { this.foeStagger(e, true); return; }
      }
      for (const f of [...this.friends]) if (hit(f.x, f.z, f.def.r)) this.hurtFriend(f, mv.dmg);
    }
    if (mv.next) { this.startMove(e, mv.next, tg); return; }
    e.state = 'rest'; e.t = mv.rest;
  },

  foeShot(e, mv, tg, spread) {
    const P = this.player, S = mv.shot, who = tg.who.alive === false ? P : tg.who;
    // a little ahead of a walking target
    const lead = (Math.hypot(who.x - e.x, who.z - e.z) / S.v) * 0.5, mvv = who === P ? P : { vx: 0, vz: 0 };
    const dx = who.x + mvv.vx * lead - e.x, dz = who.z + mvv.vz * lead - e.z, yaw = Math.atan2(dx, dz), y = heightAt(e.x, e.z) + 1.0;
    const n = spread ? S.n : 1, life = 23 / S.v; // (Inkwisps' ink is slower: it flies as far)
    for (let i = 0; i < n; i++) {
      const a = yaw + (i - (n - 1) / 2) * spread;
      this.shoot({ from: 'foe', x: e.x + Math.sin(a) * 0.5, z: e.z + Math.cos(a) * 0.5, y, vx: Math.sin(a) * S.v, vz: Math.cos(a) * S.v, dmg: e.helper ? Math.round(S.dmg * 0.6) : toughDmg(e, S.dmg), r: e.def.blink ? 0.26 : 0.2, color: e.def.color || 0xffb050, life, by: { who: e.kind, kind: 'shots' } });
    }
    e.strike = 1;
    sfx('bubble', e);
  },

  /** In the air: from where it jumped to where you were; it lands with a thump all round. */
  foeLeap(e, dt) {
    const L = e.leap, mv = e.mv, P = this.player;
    L.t += dt;
    const k = Math.min(1, L.t / L.dur);
    e.x = L.x0 + (L.x1 - L.x0) * k; e.z = L.z0 + (L.z1 - L.z0) * k;
    e.air = Math.sin(k * Math.PI) * 1.3;
    if (k < 1) return;
    e.air = 0; e.leap = null;
    const y = heightAt(e.x, e.z);
    this.fx.ring(e.x, y, e.z, mv.reach + 0.3, 0xff8a70, 0.3);
    this.fx.poof(e.x, y + 0.2, e.z, 0xb8a88a, 10, 0.1, 2);
    sfx('boom', e); this.shake = Math.max(this.shake, 0.12);
    const dx = P.x - e.x, dz = P.z - e.z, d = Math.hypot(dx, dz) || 1;
    if (d < mv.reach + 0.4) this.hurtPlayer(toughDmg(e, mv.dmg), { x: (dx / d) * 1.2, z: (dz / d) * 1.2 }, { from: e, parry: false, by: { who: e.kind, kind: 'leap' } });
    for (const f of [...this.friends]) if (Math.hypot(f.x - e.x, f.z - e.z) < mv.reach + f.def.r) this.hurtFriend(f, mv.dmg);
    e.state = 'rest'; e.t = mv.rest;
  },

  /** Off balance (poise broken, or parried): it reels, open to a riposte. */
  foeStagger(e, parried = false) {
    e.state = 'stagger'; e.t = e.def.stagger + (parried ? 0.3 : 0); e.ripost = e.t; e.poise = e.maxPoise ?? e.def.poise; e.mv = null; e.volley = 0;
    e.held = 0; e.air = 0; e.leap = null; e.run = null; this.dropStrip(e);
    setGlow(e.obj, 0);
    this.fx.poof(e.x, heightAt(e.x, e.z) + (e.def.shield ? 2.6 : 1.7), e.z, 0xfff0a0, 10, 0.07, 1.8);
    sfx('stagger', e); if (parried) rumble(0.2, 0.5, 120);
  },

  /** A hit's effect on a foe (the damage is already taken): it notices, its poise drops, it may flinch or stagger. */
  foeHurt(e, poise, big, o) {
    this.foeAware(e);
    if (e.held > 0) return;
    e.poise -= poise; e.poiseWait = 2.2;
    if (e.poise <= 0 && e.hp > 0) { this.foeStagger(e); return; }
    if (e.state === 'wind' && (e.def.bell || (big && !e.def.shield))) { this.dropStrip(e); e.state = 'rest'; e.t = 0.6; setGlow(e.obj, 0); return; } // a burst breaks a wind-up
    // small foes flinch from a blow (not in the middle of their own: they push through it)
    if (e.def.flinch && o.staff && (e.state === 'chase' || e.state === 'rest')) { e.state = 'flinch'; e.t = 0.28; }
  },

  /** A charge that will not come: its strip goes. */
  dropStrip(e) { if (e.strip) { e.strip.t = e.strip.life; e.strip.done = null; e.strip = null; } },

  foeDown(e) {
    e.alive = false; this.dropStrip(e);
    this.scene.remove(e.obj);
    this.fx.poof(e.x, heightAt(e.x, e.z) + 0.7, e.z, e.kind === 'moss' ? 0x8ac926 : e.kind === 'wisp' ? 0xb8a8ff : e.kind === 'lampling' ? 0xffd080 : e.def.color || (e.kind === 'horn' ? 0xffa030 : 0xc06ad8), 14, 0.12, 3);
    sfx('poof', e); voice(e.kind, e, 'down');
    if (!e.minion) this.releaseSoul(e.x, e.z, e.def.shield || e.def.big ? FOE_SOULS.shield : FOE_SOULS.small); // (they wait on the ground; the Soul Ring counts when picked up)
    this.beatenCount = (this.beatenCount || 0) + 1;
    // safe moments to learn: after the first foe, the guard; after the second, magic
    if (this.beatenCount === 1) this.tipOnce('guard', t('tip.guard'));
    if (this.beatenCount === 2) this.tipOnce('magic', t('tip.magic'));
  },

  /** An Inkwisp's turn (it floats: no walking; it hops instead, and splashes ink round itself if you come close).
   * Returns true if it started an attack. */
  updateWisp(e, dt, tg, distP, free) {
    const D = e.def;
    e.fade = 0;
    if (e.state === 'idle') {
      this.foeSense(e, dt, distP);
      if (e.state === 'chase') e.t = 0.5;
      return false;
    }
    if (e.state === 'chase' || e.state === 'home') {
      e.state = 'chase';
      if (distP > 20 && !e.minion) { this.wispHop(e, { x: e.hx, z: e.hz }, true); e.state = 'idle'; e.hp = e.max; e.poise = e.maxPoise; e.notice = 0; return false; }
      // drift to stay a few steps off, then hop (or splash, when you are close)
      const dx = tg.x - e.x, dz = tg.z - e.z, d = Math.hypot(dx, dz) || 1, want = d > 7.5 ? 1 : d < 4.5 ? -1 : 0;
      e.x += (dx / d) * want * 1.4 * dt; e.z += (dz / d) * want * 1.4 * dt;
      e.face = Math.atan2(dx, dz);
      if (distP < 14) this.tipOnce('wisp', t('tip.wisp'));
      if ((e.t <= 0 || d < 2.4) && e.cool <= 0) {
        if (!free) { e.t = 0.4; return false; }
        if (d < D.moves.splash.max) { this.startMove(e, 'splash', tg); return true; }
        e.state = 'blink'; e.t = BLINK; e.aimAt = tg; sfx('poof', e);
        return true;
      }
      return false;
    }
    if (e.state === 'blink') {
      e.fade = 1 - Math.max(0, e.t) / BLINK;
      if (e.t <= 0) {
        this.wispHop(e, tg);
        e.fade = 0;
        this.startMove(e, Math.random() < 0.65 ? 'bolt' : 'twin', tg);
      }
    }
    return false;
  },
};
