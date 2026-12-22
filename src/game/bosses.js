import * as THREE from 'three';
import { t } from '../core/i18n.js';
import { sfx, drone } from '../core/audio.js';
import { Wizard } from '../core/bean.js';
import { couch } from '../couch.js';
import { heightAt, inArena, ARENA } from './world.js';
import { PLAYER, turnTo } from './combat.js';

// The rivals. Morrow (here) duels in the stone ring: volleys of bolts, warning circles and a charge from afar; Quill
// (library.js) copies your last spell, throws feathers and calls moonlight. Both also fight up close with the staff
// (the melee layer below, rivalCombat): a gold combo you can parry, and a red blow you cannot (Morrow's crushing
// smash breaks a guard; Quill's wingbeat bursts all round her). Close in on them and they answer in kind; now and then
// they come at you. Poise: enough hits (heavy blows and bursts count most) and the rival staggers, open to a riposte.
// Morrow also raises his staff to guard against quick blows up close: a heavy blow breaks his guard.

export const BOSS = { hp: 620, speed: 3.8, r: 0.6 };
/** Morrow's burst all round him when creatures crowd him (red: not parried, not blocked; step out). */
export const NOVA = { r: 4.5, wind: 0.95, dmg: 18, army: 24 };
const GOLD = 0xffc23a, RED = 0xff4a38;
/**
 * The rivals' close moves (as the foes': wind, parry, dmg, reach, arc, lunge, ring, push, weight, knock, quake, rest;
 * next for a combo, delay / hold for a held wind-up) and the pose a wizard model shows for each (a staff swing).
 */
export const RIVAL = {
  morrow: { poise: 70, stagger: 1.8, guard: 0.4, press: 0.3, glow: 'bossGlow',
    moves: {
      combo: { w: 3, wind: 0.55, parry: true, dmg: 14, reach: 2.4, arc: 0.3, lunge: 1.2, next: 'combo2', pose: 'l1' },
      combo2: { combo: true, wind: 0.38, parry: true, dmg: 14, reach: 2.4, arc: 0.3, lunge: 0.9, next: 'combo3', pose: 'l2' },
      combo3: { combo: true, wind: 0.5, parry: true, dmg: 16, reach: 2.5, arc: -0.1, lunge: 0.8, rest: 1.1, delay: 0.5, hold: 0.4, pose: 'l3' },
      crush: { w: 2, wind: 0.95, parry: false, dmg: 24, reach: 2.6, arc: 0.2, lunge: 1.0, rest: 1.4, weight: 60, knock: true, quake: true, pose: 'heavy' },
    } },
  quill: { poise: 55, stagger: 1.6, guard: 0, press: 0.45, glow: 'quillGlow', keepAway: true,
    moves: {
      jab: { w: 3, wind: 0.45, parry: true, dmg: 12, reach: 2.3, arc: 0.35, lunge: 1.4, next: 'jab2', pose: 'run' },
      jab2: { combo: true, wind: 0.3, parry: true, dmg: 12, reach: 2.3, arc: 0.35, lunge: 1.0, rest: 1.0, delay: 0.4, hold: 0.35, pose: 'l2' },
      wingbeat: { w: 2, wind: 0.7, parry: false, dmg: 18, ring: 3.0, push: 3.5, rest: 1.2, pose: 'l3' },
    } },
};

export const BossMixin = {
  makeBoss() {
    const m = new Wizard(0xb8a9d9, { hat: 0x2b2340, band: 0xd9d4ee, cape: 0x4a2c6b, orb: 0x9cffb0, scale: 1.3, rival: true });
    this.scene.add(m.group);
    this.boss = { model: m, obj: m.group, x: ARENA.wait.x, z: ARENA.wait.z, face: ARENA.wait.face, hp: BOSS.hp, max: BOSS.hp, state: 'wait', t: 0, cool: 2, phase: 1, recent: 0, slow: 0, flash: 0, push: { x: 0, z: 0 }, alive: true, boss: true, def: { r: BOSS.r }, dodge: 0, dodgeV: { x: 0, z: 0 }, rival: RIVAL.morrow };
    this.bossGlow = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), new THREE.MeshBasicMaterial({ color: 0x9cffb0, transparent: true, opacity: 0, depthWrite: false }));
    this.scene.add(this.bossGlow);
  },

  /** The duel back to its start (a rest, coming back after fading). */
  resetBoss() {
    const B = this.boss;
    B.hp = B.max; B.phase = 1; B.state = this.save.beaten ? 'yielded' : 'wait'; B.x = ARENA.wait.x; B.z = ARENA.wait.z; B.face = ARENA.wait.face; B.cool = 2; B.minions = false; B.dodge = 0; B.mode = null;
    B.model.kneel = this.save.beaten;
    this.resetRival(B);
  },

  updateBoss(dt) {
    const B = this.boss, P = this.player;
    B.t -= dt; B.cool -= dt; B.recent = Math.max(0, B.recent - dt * 12); B.flash -= dt;
    // the duel starts when you walk into the ring
    if (B.state === 'wait' && inArena(P.x, P.z) && Math.hypot(P.x - ARENA.x, P.z - ARENA.z) < ARENA.r - 2) {
      B.state = 'intro';
      this.world.setGate(true);
      this.rivalDuelStart?.(B, 'morrow'); // (your creatures come in with you; with an army, Morrow is tougher and brings help)
      this.world.setDuel(true);
      sfx('gate');
      drone('duel');
      this.dialog(t('boss.name'), [t('boss.intro1'), t('boss.intro2')], () => { B.state = 'duel'; B.mode = 'duel'; B.cool = 1.2; P.lock = B; this.tipOnce('rival', t('tip.rival')); });
    }
    let locked = false;
    if (B.state === 'duel') {
      this.hud.setBoss(t('boss.name'), B.hp / B.max);
      if (B.phase === 1 && B.hp < B.max / 2) {
        B.phase = 2;
        this.hud.toast(`${t('boss.name')}: ${t('boss.half')}`, 3.5);
        this.say(t('boss.half'));
        if (!B.minions) { B.minions = true; for (const s of [-1, 1]) { const x = ARENA.x + s * 7, z = ARENA.z + 2; const f = this.makeFoe('moss', x, z, { minion: true, state: 'chase' }); this.foes.push(f); this.fx.poof(x, 1, z, 0x9cffb0, 14); } }
        this.blink();
      }
      const dx = P.x - B.x, dz = P.z - B.z, d = Math.hypot(dx, dz) || 1;
      locked = this.rivalCombat(B, dt); // up close: the staff (it takes over the turn when it acts)
      if (B.mode === 'duel') {
        // keep 8-10 m away and circle round
        const want = d > 10 ? 1 : d < 7 ? -1 : 0;
        const side = Math.sin(this.time * 0.6) > 0 ? 1 : -1;
        const sp = BOSS.speed * (B.slow > 0 ? 0.55 : 1) * (B.phase === 2 ? 1.2 : 1);
        B.x += ((dx / d) * want + (-dz / d) * side * 0.7) * sp * dt;
        B.z += ((dz / d) * want + (dx / d) * side * 0.7) * sp * dt;
        if (B.dodge > 0) { B.dodge -= dt; B.x += B.dodgeV.x * dt; B.z += B.dodgeV.z * dt; }
        if (B.recent > 55) { B.recent = 0; this.blink(); }
        else if (B.cool <= 0) {
          const r = Math.random(), p2 = B.phase === 2;
          // creatures crowding him: a burst all round (a red circle round his feet: get out of it, and call them back)
          const crowd = this.armyNear?.(B.x, B.z, NOVA.r + 1).length || 0;
          const pick = crowd >= 2 && Math.random() < 0.6 ? 'nova' : r < (p2 ? 0.4 : 0.45) ? 'volley' : r < (p2 ? 0.7 : 0.75) ? 'slam' : 'charge';
          B.mode = pick; B.wind = B.t = (pick === 'volley' ? 0.9 : pick === 'slam' ? 0.35 : pick === 'nova' ? NOVA.wind : 0.85) * this.windK;
          sfx('warn');
          if (pick === 'nova') {
            const x = B.x, z = B.z;
            this.bossGlow.material.color.setHex(0xff8070);
            this.fx.warn(x, heightAt(x, z), z, NOVA.r, B.wind, () => {
              if (this.state !== 'play' || B.state !== 'duel') return;
              this.fx.ring(x, heightAt(x, z), z, NOVA.r + 0.3, 0x9cffb0, 0.4); sfx('boom'); this.shake = Math.max(this.shake, 0.2);
              const P2 = this.player, ex = P2.x - x, ez = P2.z - z, ed = Math.hypot(ex, ez) || 1;
              if (ed < NOVA.r + PLAYER.r) this.hurtPlayer(NOVA.dmg, { x: (ex / ed) * 2, z: (ez / ed) * 2 }, { unblockable: true });
              for (const f of [...this.friends]) if (Math.hypot(f.x - x, f.z - z) < NOVA.r + f.def.r) this.hurtFriend(f, NOVA.army);
              this.bossGlow.material.opacity = 0; this.bossGlow.material.color.setHex(0x9cffb0);
            }, 0xff8070);
          }
          if (pick === 'charge') {
            // a strip on the ground shows where he will rush: step out of it (or roll through as he comes)
            const yaw = Math.atan2(dx, dz), len = Math.min(16, d + 4);
            B.chargeYaw = yaw;
            this.bossGlow.material.color.setHex(0xff8070);
            this.fx.warnLine(B.x, heightAt(B.x, B.z), B.z, yaw, len, 2.2, B.wind, () => {
              if (this.state !== 'play' || B.state !== 'duel' || B.mode !== 'charge') return;
              B.mode = 'dash'; B.t = len / 24; sfx('charge');
            });
          }
        }
      } else if (B.mode === 'volley') {
        this.bossGlow.material.opacity = 0.7 * (1 - B.t / B.wind);
        if (B.t <= 0) {
          // aimed part way to where the wizard is heading, so walking sideways is not enough: roll through it
          const n = B.phase === 2 ? 5 : 3, lead = (d / 12) * 0.7, yaw = Math.atan2(dx + P.vx * lead, dz + P.vz * lead);
          const v = B.phase === 2 ? 13.5 : 12;
          for (let i = 0; i < n; i++) {
            const a = yaw + (i - (n - 1) / 2) * 0.22;
            this.shoot({ from: 'boss', x: B.x + Math.sin(a) * 0.9, z: B.z + Math.cos(a) * 0.9, y: heightAt(B.x, B.z) + 1.5, vx: Math.sin(a) * v, vz: Math.cos(a) * v, dmg: 13, r: 0.3, color: 0x9cffb0, life: 2.4 });
          }
          sfx('ember');
          B.model.cast();
          this.bossGlow.material.opacity = 0;
          B.mode = 'duel'; B.cool = B.phase === 2 ? 1.4 : 2.2;
        }
      } else if (B.mode === 'nova') {
        // (he stands still, gathering it)
        this.bossGlow.material.opacity = 0.8 * Math.min(1, 1 - B.t / B.wind);
        if (B.t <= 0) { B.model.cast(); B.mode = 'duel'; B.cool = B.phase === 2 ? 1.6 : 2.4; }
      } else if (B.mode === 'slam') {
        if (B.t <= 0) {
          B.model.cast();
          const spots = [[P.x, P.z]];
          // and one where your creatures stand thickest
          const clump = this.armyClump?.(3, B, 16);
          if (clump && clump.n >= 2 && Math.hypot(clump.x - P.x, clump.z - P.z) > 3) spots.push([clump.x, clump.z]);
          if (B.phase === 2) for (const a of [0, 2.1, 4.2]) spots.push([P.x + Math.cos(a + this.time) * 3.2, P.z + Math.sin(a + this.time) * 3.2]);
          for (const [x, z] of spots) {
            this.fx.warn(x, heightAt(x, z), z, 2.4, 1.25 * this.windK, () => {
              if (this.state !== 'play' || B.state !== 'duel') return;
              this.fx.ring(x, heightAt(x, z), z, 2.6, 0x9cffb0, 0.35);
              sfx('boom');
              this.shake = Math.max(this.shake, 0.15);
              // (from above: no guard stops it; step out of the circle)
              if (Math.hypot(this.player.x - x, this.player.z - z) < 2.4 + PLAYER.r) this.hurtPlayer(22, null, { unblockable: true });
              for (const f of [...this.friends]) if (Math.hypot(f.x - x, f.z - z) < 2.6) this.hurtFriend(f, 22);
            });
          }
          B.mode = 'duel'; B.cool = B.phase === 2 ? 1.8 : 2.8;
        }
      } else if (B.mode === 'charge') {
        this.bossGlow.material.opacity = 0.8 * Math.min(1, 1 - B.t / B.wind);
      } else if (B.mode === 'dash') {
        // the rush: fast along the strip; touching him hurts (a guard holds it, at a cost)
        const vx = Math.sin(B.chargeYaw) * 24, vz = Math.cos(B.chargeYaw) * 24;
        B.x += vx * dt; B.z += vz * dt;
        if (Math.hypot(P.x - B.x, P.z - B.z) < 1.3) this.hurtPlayer(22, { x: Math.sin(B.chargeYaw) * 1.5, z: Math.cos(B.chargeYaw) * 1.5 }, { from: B, weight: 50 });
        for (const f of [...this.friends]) if (Math.hypot(f.x - B.x, f.z - B.z) < 1.4) this.hurtFriend(f, 22);
        if (B.t <= 0) { B.mode = 'duel'; B.cool = B.phase === 2 ? 1.4 : 1.9; this.bossGlow.material.opacity = 0; this.bossGlow.material.color.setHex(0x9cffb0); this.shake = Math.max(this.shake, 0.12); }
      }
      B.x += B.push.x * dt * 0.3; B.z += B.push.z * dt * 0.3;
      const k = Math.max(0, 1 - dt * 6); B.push.x *= k; B.push.z *= k;
      const ad = Math.hypot(B.x - ARENA.x, B.z - ARENA.z);
      if (ad > ARENA.r - 1.5) { B.x = ARENA.x + ((B.x - ARENA.x) / ad) * (ARENA.r - 1.5); B.z = ARENA.z + ((B.z - ARENA.z) / ad) * (ARENA.r - 1.5); }
      if (!locked) B.face = Math.atan2(P.x - B.x, P.z - B.z);
      B.slow = Math.max(0, B.slow - dt);
    }
    const y = heightAt(B.x, B.z);
    B.obj.position.set(B.x, y, B.z);
    B.obj.rotation.y = B.face;
    B.model.update(dt, B.state === 'duel' && (B.mode === 'duel' || B.mode === 'press') ? 2.5 : 0);
    if (B.flash > 0) B.model.hurt();
    this.bossGlow.position.set(B.x, y + 2.2, B.z);
    if (B.state !== 'duel') this.bossGlow.material.opacity = 0;
  },

  blink() {
    const B = this.boss, P = this.player;
    this.bossGlow.material.color.setHex(0x9cffb0);
    this.fx.poof(B.x, heightAt(B.x, B.z) + 1, B.z, 0x9cffb0, 16, 0.14, 3);
    sfx('poof');
    for (let k = 0; k < 20; k++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * (ARENA.r - 3);
      const x = ARENA.x + Math.cos(a) * r, z = ARENA.z + Math.sin(a) * r;
      if (Math.hypot(x - P.x, z - P.z) > 7) { B.x = x; B.z = z; break; }
    }
    this.fx.poof(B.x, heightAt(B.x, B.z) + 1, B.z, 0x9cffb0, 16, 0.14, 3);
    B.mode = 'duel'; B.cool = 1.0; B.mv = null; B.model.swing = null;
  },

  bossYields() {
    const B = this.boss;
    B.state = 'yielded'; B.mode = null; B.hp = 0; B.mv = null; B.model.swing = null;
    for (const s of this.shots) this.scene.remove(s.obj);
    this.shots = [];
    this.fx.clear();
    for (const f of this.foes) if (f.minion && f.alive) this.foeDown(f);
    B.model.kneel = true; // a bow: kneeling
    this.player.lock = null;
    this.hud.banner(t('banner.humbled'), 'kindled', 3.4);
    this.hud.setBoss(null);
    sfx('win');
    this.releaseSoul(B.x, B.z, 10);
    this.dialog(t('boss.name'), [t('boss.end1'), t('boss.end2'), t('boss.end3')], () => {
      this.save.beaten = true;
      this.rivalYielded?.('morrow'); // (Morrow goes to the altar behind the ring)
      this.world.setGate(false);
      this.world.setNorthGate(true); // the bars rise: the way to Morrow's altar is open
      this.world.setDuel(false);
      this.world.setFogWall(false);
      drone('vale');
      this.rivalReward?.('morrow'); // (its gift: gear.js)
      this.store();
      this.state = 'win';
      this.input.setMouseLook(false);
      this.hud.menu({ cls: 'win', title: t('win.title'), text: `${t('win.text')}<br><br>${t('win.stats', { s: this.save.collected, f: this.save.faded })}`,
        items: [{ label: t('win.ok'), cls: 'primary', act: () => this.resume() }, ...(couch?.back ? [{ label: t('pause.back'), act: () => this.backToIsland() }] : [])] });
      this.say(`${t('win.title')} ${t('win.text')}`);
    });
  },

  // ---------- the rivals up close (Morrow and Quill) ----------

  resetRival(B) {
    const R = B.rival ??= B === this.boss ? RIVAL.morrow : RIVAL.quill; // (Quill is made in library.js)
    B.poise = R.poise; B.poiseWait = 0; B.ripost = 0; B.held = 0; B.mv = null; B.mcool = 0; B.guardCool = 0; B.st = 0; B.seenAtk = null;
    B.pcool = 4; // (the first few seconds of a duel are at range)
    B.model.swing = null;
  },

  /** A rival's close fight, before its own turn. Returns true while it has the rival's facing (a committed blow). */
  rivalCombat(B, dt) {
    if (B.poise === undefined) this.resetRival(B);
    const R = B.rival, P = this.player, glow = this[R.glow].material;
    B.ripost = Math.max(0, B.ripost - dt); B.mcool -= dt; B.guardCool -= dt; B.poiseWait -= dt; B.pcool -= dt;
    if (B.poiseWait <= 0) B.poise = Math.min(R.poise, B.poise + R.poise * 0.35 * dt);
    // a close move is aimed at whoever it was started on (you, or a creature)
    const M = B.mtg?.alive && B.mtg !== P && (B.mode === 'melee' || B.mode === 'after') ? B.mtg : P;
    const dx = M.x - B.x, dz = M.z - B.z, d = Math.hypot(dx, dz) || 1;
    if (B.held > 0) { B.held -= dt; B.model.swing = null; if (B.held <= 0) { B.mode = 'duel'; B.cool = Math.max(B.cool, 1); } return true; }
    if (B.mode === 'stagger') {
      B.st -= dt; B.model.swing = { kind: 'heavy', phase: 'rec', k: 0.2, charge: 0 }; // reeling, staff low
      if (B.st <= 0) { B.mode = 'duel'; B.cool = Math.max(B.cool, 0.6); B.mcool = 0.4; B.model.swing = null; }
      return true;
    }
    if (B.mode === 'guard') {
      // the staff held up across the body: quick blows glance off it
      B.guardT -= dt; B.model.swing = null; B.model.guard = 1;
      B.face = turnTo(B.face, Math.atan2(dx, dz), dt * 8);
      if (B.guardT <= 0) { B.mode = 'duel'; B.model.guard = 0; B.mcool = 0.2; }
      return true;
    }
    B.model.guard = 0;
    if (B.mode !== 'melee' && B.mode !== 'after') B.model.swing = null;
    if (B.mode === 'melee') {
      const mv = B.mv, k = Math.min(1, (B.mwind - B.mt) / B.windBase);
      B.mt -= dt;
      if (mv.parry && !B.cue && B.mt <= 0.26) { B.cue = true; this.fx.poof(B.x + Math.sin(B.face) * 0.9, heightAt(B.x, B.z) + 2.6, B.z + Math.cos(B.face) * 0.9, 0xffe9a0, 8, 0.08, 1.2); sfx('glint'); }
      glow.color.setHex(mv.parry ? GOLD : RED);
      glow.opacity = mv.parry && B.mt <= 0.26 ? 1 : 0.4 + 0.5 * k;
      if (B.mt > 0.22) B.face = turnTo(B.face, Math.atan2(dx, dz), dt * 5);
      B.model.swing = { kind: mv.pose, phase: 'wind', k: Math.min(0.999, k), charge: 0 };
      if (B.mt <= 0) this.rivalStrike(B);
      return true;
    }
    if (B.mode === 'after') {
      // the opening after a close move: the staff comes back down
      B.mt -= dt; glow.opacity = 0;
      const k = 1 - Math.max(0, B.mt) / B.restT;
      B.model.swing = { kind: B.lastPose, phase: k < 0.3 ? 'act' : 'rec', k: k < 0.3 ? k / 0.3 : (k - 0.3) / 0.7, charge: 0 };
      if (B.mt <= 0) { B.mode = 'duel'; B.cool = Math.max(B.cool, 0.8); B.mcool = 1.2; B.model.swing = null; }
      return true;
    }
    if (B.mode === 'press') {
      // coming at you to fight up close
      const sp = BOSS.speed * 1.35 * (B.slow > 0 ? 0.55 : 1);
      B.x += (dx / d) * sp * dt; B.z += (dz / d) * sp * dt;
      B.face = Math.atan2(dx, dz);
      B.pressT -= dt;
      if (d < 2.6) this.rivalMove(B);
      else if (B.pressT <= 0) { B.mode = 'duel'; B.cool = 0.5; }
      return true;
    }
    if (B.mode !== 'duel') return false;
    // Morrow guards against a quick blow coming at his front (not every time)
    if (R.guard && P.atk && P.atk !== B.seenAtk && d < 3.4 && B.guardCool <= 0 && !P.atk.def.crit) {
      B.seenAtk = P.atk;
      if (Math.random() < R.guard && P.atk.t < 0.12) {
        B.mode = 'guard'; B.guardT = 1.1; B.guardCool = 3; sfx('block');
        this.tipOnce('rivalGuard', t('tip.rivalGuard'));
        return true;
      }
    }
    // close: answer with the staff; now and then, come in to fight
    if (d < 3.2 && B.mcool <= 0) { B.mtg = P; this.rivalMove(B); return true; }
    // creatures at the rival's side (you farther off): the staff for them
    if (B.mcool <= 0 && d > 4 && !B.echo) {
      const near = this.armyNear?.(B.x, B.z, 2.8) || [];
      if (near.length) { B.mtg = near[0]; this.rivalMove(B); return true; }
    }
    // Quill casts from afar: up close (between her blows) she does not shoot point-blank (she backs off first)
    if (R.keepAway && d < 3.2) B.cool = Math.max(B.cool, 0.3);
    if (B.cool <= 0 && B.pcool <= 0 && d < 12) {
      B.pcool = 3;
      if (Math.random() < R.press) { B.mode = 'press'; B.pressT = 2.2; B.cool = 1; return true; }
    }
    return false;
  },

  /** Start a close move (by weight among the first moves of each combo). */
  rivalMove(B) {
    const moves = Object.entries(B.rival.moves).filter(([, m]) => !m.combo);
    let sum = 0; for (const [, m] of moves) sum += m.w;
    let r = Math.random() * sum, id = moves[0][0];
    for (const [k, m] of moves) { r -= m.w; if (r <= 0) { id = k; break; } }
    this.rivalStart(B, id);
  },

  rivalStart(B, id) {
    const mv = B.rival.moves[id];
    B.mode = 'melee'; B.mv = mv; B.cue = false;
    B.windBase = mv.wind * this.windK;
    const hold = mv.delay && Math.random() < mv.delay ? mv.hold * this.windK : 0;
    B.mwind = B.mt = B.windBase + hold;
    B.burst = 0; // (Quill: no feathers mid-swing)
    sfx('warn');
  },

  /** The close move lands: a blow in front or a burst round the rival. A parried blow staggers the rival. */
  rivalStrike(B) {
    const mv = B.mv, P = this.player, fx = Math.sin(B.face), fz = Math.cos(B.face), glow = this[B.rival.glow].material;
    glow.opacity = 0;
    if (mv.lunge) { B.x += fx * mv.lunge; B.z += fz * mv.lunge; }
    const y = heightAt(B.x, B.z), dx = P.x - B.x, dz = P.z - B.z, d = Math.hypot(dx, dz) || 1;
    let hit;
    if (mv.ring) { this.fx.ring(B.x, y, B.z, mv.ring, 0xff9a80, 0.35); hit = d < mv.ring + PLAYER.r; sfx('ring'); }
    else {
      this.fx.ring(B.x + fx * mv.reach * 0.55, y, B.z + fz * mv.reach * 0.55, mv.reach * 0.65, mv.parry ? 0xfff0a0 : 0xff9a80, 0.25);
      hit = d < mv.reach + PLAYER.r + 0.25 && (dx * fx + dz * fz) / d > mv.arc;
      sfx(mv.quake ? 'boom' : 'heavySwing');
    }
    if (mv.quake) { this.shake = Math.max(this.shake, 0.25); this.fx.ring(B.x + fx * 1.8, y, B.z + fz * 1.8, 2.4, 0xd8c8a8, 0.35); }
    if (hit) {
      const pk = mv.push || 1, push = mv.ring ? { x: (dx / d) * pk, z: (dz / d) * pk } : { x: fx * pk, z: fz * pk };
      const res = this.hurtPlayer(mv.dmg, push, { from: B, parry: mv.parry, weight: mv.weight, knock: mv.knock });
      if (res === 'parry') { this.rivalStagger(B, true); return; }
    }
    if (!B.echo) for (const f of [...this.friends]) if (Math.hypot(f.x - B.x, f.z - B.z) < (mv.ring || mv.reach) + f.def.r) this.hurtFriend(f, mv.dmg);
    mv.land?.(this, B); // (a move that leaves something behind: Tansy's slam, amber at her feet)
    if (mv.next) { this.rivalStart(B, mv.next); B.model.swing = { kind: mv.pose, phase: 'act', k: 1, charge: 0 }; return; }
    B.mode = 'after'; B.mt = B.restT = mv.rest; B.lastPose = mv.pose;
  },

  /** Off balance: poise broken, guard broken, or parried. Open to a riposte. */
  rivalStagger(B, parried = false) {
    B.mode = 'stagger'; B.st = B.rival.stagger + (parried ? 0.3 : 0); B.ripost = B.st; B.poise = B.rival.poise; B.mv = null; B.burst = 0;
    this[B.rival.glow].material.opacity = 0;
    B.model.guard = 0;
    this.fx.poof(B.x, heightAt(B.x, B.z) + 3, B.z, 0xfff0a0, 12, 0.08, 2);
    sfx('stagger');
  },

  /** A heavy blow on the raised guard: it breaks. */
  rivalGuardBreak(B) {
    this.fx.poof(B.x, heightAt(B.x, B.z) + 1.6, B.z, 0xffa060, 16, 0.08, 3.5);
    sfx('guardBreak');
    this.rivalStagger(B);
  },

  /** A hit's effect on a rival (the damage is already taken): poise. */
  rivalHurt(B, poise) {
    if (B.held > 0 || B.mode === 'stagger') return;
    B.poise -= poise; B.poiseWait = 3;
    if (B.poise <= 0) this.rivalStagger(B);
  },
};
