import * as THREE from 'three';
import { t } from '../core/i18n.js';
import { sfx, drone } from '../core/audio.js';
import { Wizard } from '../core/bean.js';
import { heightAt } from './terrain.js';
import { SPIRE } from './layout.js';
import { HiveWizard } from './rival3model.js';
import { PLAYER, turnTo } from './combat.js';
import { costOf, GOD_ARMY } from './army.js';
import { FLOOR, VEIL, HALL, SCALES, LOOKS, TOWER_SHRINE, at, inTower, floorAt, throughVeil } from './towermap.js';

// The climb inside the Soulspire (towermap.js: where; tower.js: how it looks). Three halls, one behind each seal you
// broke, and in each an echo of the rival who held it: what the tower remembers of them.
//   the echo hall (Morrow): a duel with the staff alone. Creatures cannot touch an echo, and blows hardly bite until
//     it is thrown off balance: parry the gold, step off the red, or wear its poise down with heavy blows.
//   the amber hall (Tansy): two scales, each needs a weight at the same time (creatures on hold on one, you on the
//     other), while amber drips from the ceiling (a circle on the floor shows where).
//   the gallery (Quill): no fight. A fire to rest by, windows over the vale, and what the keeper at the top once did.
// A hall solved stays solved (save.spire.stage). Walking through a veil takes you, the view and your creatures to
// the same place on the next floor. The keeper at the top: keeper.js. The ending: ending.js.

export const freshSpire = () => ({ stage: 0, met: {}, looks: {}, won: false, choice: null, alma: 0 });
export const ECHO = { hp: 170, r: 0.6, scale: 1.3, chip: 0.35, speed: 3.6, start: 7.5 };
/** The echo's moves (as the rivals': bosses.js). Slower than Morrow's own, and softer. */
const ECHO_RIVAL = { poise: 62, stagger: 2.4, guard: 0, press: 0, glow: 'echoGlow',
  moves: {
    swing: { w: 3, wind: 0.75, parry: true, dmg: 12, reach: 2.4, arc: 0.3, lunge: 1.1, next: 'swing2', pose: 'l1' },
    swing2: { combo: true, wind: 0.55, parry: true, dmg: 12, reach: 2.5, arc: 0, lunge: 0.9, rest: 1.2, delay: 0.35, hold: 0.4, pose: 'l3' },
    thrust: { w: 2, wind: 0.95, parry: false, dmg: 16, reach: 3.0, arc: 0.6, lunge: 1.4, rest: 1.5, weight: 40, pose: 'run' },
  } };
/** The amber hall: how long both scales must be down, and the falling amber (every, radius, warning, damage). */
export const WEIGH = { hold: 6.5, back: 0.5, waves: [0.5, 3.2] }; // (waves: lamplings come this far in)
export const DRIP = { every: 2.3, r: 2.0, wind: 1.35, dmg: 12, army: 10 };
const PASS = { out: 0.35, in: 0.55 };
const ECHO_COL = { morrow: 0x9cffb0, quill: 0xcfdcff, third: 0xffc060 };

/** A see-through copy of a model's look, in one colour of light (an echo). */
export function ghost(model, color, opacity = 0.55) {
  const c = new THREE.Color(color), made = new Map();
  model.group.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = false;
    if (!made.has(o.material)) made.set(o.material, new THREE.MeshStandardMaterial({ color: o.material.color.clone().lerp(c, 0.55), emissive: c.clone().multiplyScalar(0.32), roughness: 0.6, transparent: true, opacity, side: o.material.side }));
    o.material = made.get(o.material);
  });
  model.ghostMats = [...made.values()];
  return model;
}

export const SpireMixin = {
  /** The echoes, the glow over Morrow's, and the curtain between places. */
  makeSpire() {
    this.save.spire = { ...freshSpire(), ...(this.save.spire || {}) };
    const f = FLOOR.moss, me = new Wizard(0xb8a9d9, { hat: 0x2b2340, band: 0xd9d4ee, cape: 0x4a2c6b, orb: 0x9cffb0, scale: ECHO.scale, rival: true });
    this.echo = { id: 'echo', echo: true, model: ghost(me, ECHO_COL.morrow), obj: me.group, x: f.cx, z: f.cz - 2, face: 0, hp: ECHO.hp, max: ECHO.hp, state: 'wait', t: 0, cool: 1, recent: 0, slow: 0, flash: 0, push: { x: 0, z: 0 }, alive: true, boss: true, def: { r: ECHO.r }, dodge: 0, dodgeV: { x: 0, z: 0 }, rival: ECHO_RIVAL, name: 'echo.morrow',
      armor: (dmg, o) => (o.creature ? 0 : o.crit || this.echo.mode === 'stagger' ? dmg : Math.max(1, Math.round(dmg * ECHO.chip))), onYield: () => this.echoYields() };
    this.echoGlow = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), new THREE.MeshBasicMaterial({ color: ECHO_COL.morrow, transparent: true, opacity: 0, depthWrite: false }));
    const ta = at(FLOOR.amber, FLOOR.amber.out + 0.36, 9.0), qu = at(FLOOR.gallery, 35 * Math.PI / 180, 7.4);
    const tansy = ghost(new HiveWizard(0xa8cf9a, { scale: 1.25 }), ECHO_COL.third), quill = ghost(new Wizard(0xe6d3a3, { hat: 0x26304a, band: 0xd8e0f0, cape: 0x34406a, orb: 0xdfe8ff, scale: 1.25, owl: true }), ECHO_COL.quill);
    this.tellers = [
      { id: 'third', floor: FLOOR.amber, model: tansy, x: ta.x, z: ta.z, face: Math.atan2(FLOOR.amber.cx - ta.x, -ta.z), k: 1 },
      { id: 'quill', floor: FLOOR.gallery, model: quill, x: qu.x, z: qu.z, face: Math.atan2(FLOOR.gallery.cx - qu.x, FLOOR.gallery.cz - qu.z), k: 1 },
    ];
    for (const q of this.tellers) { q.model.group.position.set(q.x, q.floor.y, q.z); q.model.group.rotation.y = q.face; this.world.block(q.x, q.z, 0.5, true); }
    this.scene.add(me.group, this.echoGlow, tansy.group, quill.group);
    for (const g of [me.group, tansy.group, quill.group]) g.visible = false; // (drawn only on their own floor: towerModels)
    this.weigh = { k: 0, on: [false, false], drip: 1, sent: 0 };
    this.makeKeeper();
    const v = this.veilEl = document.createElement('div');
    v.style.cssText = 'position:absolute;inset:0;pointer-events:none;opacity:0;z-index:5;background:radial-gradient(circle at 50% 45%, #fffdf2 0%, #ffe9b8 45%, #d9b070 100%)';
    this.root.appendChild(v);
  },

  spireSave() { return (this.save.spire ||= freshSpire()); },

  /** The tower as the save has it (loading, resting, coming back): solved halls open, the rest at their start. */
  resetSpire() {
    const S = this.spireSave(), E = this.echo, f = FLOOR.moss, T = this.world.tower;
    E.state = S.stage >= 1 ? 'gone' : 'wait'; E.hp = E.max; E.x = f.cx; E.z = f.cz - 2; E.face = 0; E.cool = 0.8; E.mode = null; E.flash = 0; E.fadeK = 1;
    E.model.kneel = false;
    this.resetRival(E); E.pcool = 0;
    this.echoGlow.material.opacity = 0;
    this.weigh = { k: S.stage >= 2 ? WEIGH.hold : 0, on: [false, false], drip: 1, sent: 0 };
    for (const e of this.foes) if (e.alive && e.kind === 'lampling') { e.alive = false; this.scene.remove(e.obj); }
    T.mossSeal.on = false;
    T.bars.moss.open = S.stage >= 1; T.bars.amber.open = S.stage >= 2;
    this.viewCam = null;
    this.resetKeeper();
  },

  // ---------- through a door ----------

  /** The view goes white-gold, the wizard is moved, and it clears again. */
  passThrough(move, then = null) {
    this.pass = { t: 0, moved: false, move, then };
    this.state = 'pass';
    this.player.lock = null;
    sfx('shrine');
  },
  updatePass(dt) {
    const Q = this.pass;
    Q.t += dt;
    if (!Q.moved && Q.t >= PASS.out) { Q.moved = true; Q.move(); this.camSnap = true; this.fogJump = true; }
    this.veilEl.style.opacity = Q.moved ? Math.max(0, 1 - (Q.t - PASS.out) / PASS.in) : Math.min(1, Q.t / PASS.out);
    if (Q.t >= PASS.out + PASS.in) { this.veilEl.style.opacity = 0; this.pass = null; this.state = 'play'; Q.then?.(); }
  },

  /** In at the Soulspire's open door: you walk straight on, into the lowest hall. */
  enterSpire() {
    const f = FLOOR.moss, S = this.spireSave();
    this.stopRitual?.('moved');
    this.passThrough(() => {
      this.placeInTower(at(f, f.in, VEIL.in - 1.3), f.in + Math.PI);
      if (this.save.respawn !== 'spire') this.save.respawn = 'landing'; // (the nearest fire, until the one up there)
      this.store();
    }, () => { if (!S.met.door) { S.met.door = true; this.hud.toast(t('spire.first'), 5); this.say(t('spire.first')); this.store(); } });
  },
  leaveSpire() {
    this.passThrough(() => {
      this.placeInTower({ x: SPIRE.door.x, z: SPIRE.door.z + 11 }, 0); // (at the foot of the stair: close to the wall the view would look straight down)
      this.save.respawn = 'landing';
      this.drawPile();
      this.store();
    });
  },
  /** The wizard at p, facing a, with the creatures behind. */
  placeInTower(p, a) {
    const P = this.player;
    P.x = p.x; P.z = p.z; P.y = heightAt(p.x, p.z); P.face = a; P.vx = P.vz = 0; P.atk = null; P.cast = null; P.roll = 0;
    this.camYaw = a + Math.PI; this.armyFace = a; this.opening = null;
    this.clearShots();
    this.armyHome(false);
  },
  clearShots() { for (const s of this.shots) this.scene.remove(s.obj); this.shots = []; },

  /** Through a curtain of light: the same place on the floor above or below, with the view and the creatures. */
  crossVeils() {
    const P = this.player, v = throughVeil(P.x, P.z);
    if (!v) return;
    if (!v.f) { this.leaveSpire(); return; }
    const dx = v.x - P.x, dz = v.z - P.z, up = v.f.y > floorAt(P.x).y;
    P.x = v.x; P.z = v.z;
    this.camPos.x += dx; this.camPos.z += dz; this.camLook.x += dx; this.camLook.z += dz;
    this.opening = null; P.lock = null;
    if (this.save.order === 'hold') this.save.order = 'follow';
    this.friends.forEach((c, i) => {
      const cx = c.x + dx, cz = c.z + dz;
      // one close behind you walks through with you; the others come after (they wait on the stair for no one)
      if (Math.hypot(cx - P.x, cz - P.z) < 1.4 && throughVeil(cx, cz) === null) { c.x = cx; c.z = cz; } else {
        const a = P.face + Math.PI, k = 0.4 + i * 0.05, s = (i % 2 ? 1 : -1) * 0.5;
        c.x = P.x - Math.sin(P.face) * k * -1 + Math.cos(a) * s; c.z = P.z - Math.cos(P.face) * k * -1 - Math.sin(a) * s;
      }
      c.tg = null; c.fetch = null; c.state = 'move';
      this.world.collide(c, c.d.r);
    });
    for (const s of this.souls) if (s.state === 'fly') { s.obj.position.x += dx; s.obj.position.z += dz; }
    this.clearShots();
    this.fx.clear();
    this.fogJump = up;
    sfx('poof');
    this.world.setTowerView(P.x, P.z);
    this.world.cull(this.camPos.x, this.camPos.z);
  },

  // ---------- each frame ----------

  updateSpire(dt) {
    const P = this.player;
    if (!inTower(P.x)) { if (this.wasInTower) { this.wasInTower = false; this.leftTower(); } return; }
    this.wasInTower = true;
    this.crossVeils();
    if (this.state !== 'play') return;
    const f = floorAt(P.x), S = this.spireSave();
    this.updateEcho(dt, f);
    if (f === FLOOR.amber) this.updateScales(dt);
    if (f === FLOOR.gallery) this.updateGallery(dt);
    this.towerModels(dt);
    this.updateKeeper(dt, f);
  },
  /** Behind menus and dialogs. */
  towerIdle(dt) {
    if (!this.world.towerFloor) return;
    this.towerModels(dt);
    this.echo.model.update(dt, 0);
    if (this.keeper.state !== 'free') this.poseKeeper(dt);
    this.endingTick(dt);
  },
  /** A view of its own (looking out of a window, the ending). */
  towerCamera(dt) {
    const V = this.viewCam, k = this.camSnap ? 1 : Math.min(1, dt * (V.speed || 2.2));
    this.camSnap = false;
    this.camPos.lerp(V.pos, k); this.camLook.lerp(V.look, k);
    this.camera.position.copy(this.camPos); this.camera.lookAt(this.camLook);
  },
  /** Out of the tower: what was going on there starts again next time. */
  leftTower() { if (this.echo.state === 'duel') this.hud.setBoss(null); this.resetSpire(); drone('vale'); },

  /** The echoes' models (also behind menus and dialogs). */
  towerModels(dt) {
    const f = this.world.towerFloor, E = this.echo;
    E.obj.visible = f === FLOOR.moss && E.fadeK > 0.02;
    if (this.keeper.state !== 'free') this.keeper.obj.visible = f === FLOOR.crown; // (free: ending.js knows where she is)
    for (const q of this.tellers) {
      const on = f === q.floor; q.model.group.visible = on;
      if (on) { q.model.update(dt, 0); q.model.group.position.y = q.floor.y + 0.12 + Math.sin(this.time * 1.4) * 0.06; }
    }
  },

  // ---------- the echo hall ----------

  updateEcho(dt, f) {
    const E = this.echo, P = this.player, c = FLOOR.moss;
    E.flash -= dt; E.cool -= dt; E.slow = Math.max(0, E.slow - dt);
    if (E.state === 'gone') { E.fadeK = Math.max(0, E.fadeK - dt * 0.8); for (const m of E.model.ghostMats) m.opacity = 0.55 * E.fadeK; if (E.fadeK > 0) { E.obj.position.y += dt * 1.2; E.model.update(dt, 0); } return; }
    for (const m of E.model.ghostMats) m.opacity = 0.55;
    if (f !== c) { if (E.state === 'duel') { this.hud.setBoss(null); drone('vale'); this.resetSpire(); } return; }
    if (E.state === 'wait' && Math.hypot(P.x - c.cx, P.z - c.cz) < ECHO.start) {
      E.state = 'intro'; drone('duel'); this.world.tower.mossSeal.on = true;
      const S = this.spireSave(), first = !S.met.morrow; S.met.morrow = true;
      const go = () => { E.state = 'duel'; E.mode = 'duel'; E.cool = 0.6; P.lock = E; };
      if (first) this.dialog(t('echo.morrow'), [t('echo.m1'), t('echo.m2')], go); else go();
      return;
    }
    if (E.state === 'duel') {
      this.hud.setBoss(t('echo.morrow'), E.hp / E.max, this.balance(E));
      const dx = P.x - E.x, dz = P.z - E.z, d = Math.hypot(dx, dz) || 1;
      const busy = this.rivalCombat(E, dt);
      if (E.mode === 'duel' && !busy) {
        // it walks up to you, a little to the side, and strikes when it is close
        const fwd = d > 2.6 ? 1 : d < 1.8 ? -0.6 : 0, side = Math.sin(this.time * 0.7) > 0 ? 0.35 : -0.35, sp = ECHO.speed * (E.slow > 0 ? 0.6 : 1);
        E.x += ((dx / d) * fwd + (-dz / d) * side) * sp * dt; E.z += ((dz / d) * fwd + (dx / d) * side) * sp * dt;
        E.face = turnTo(E.face, Math.atan2(dx, dz), dt * 8);
      }
      const k = Math.max(0, 1 - dt * 6);
      E.x += E.push.x * dt * 0.3; E.z += E.push.z * dt * 0.3; E.push.x *= k; E.push.z *= k;
      const r = Math.hypot(E.x - c.cx, E.z - c.cz), R = HALL - 1.4;
      if (r > R) { E.x = c.cx + ((E.x - c.cx) / r) * R; E.z = c.cz + ((E.z - c.cz) / r) * R; }
      if (!E.told && E.mode === 'after' && E.hp < E.max) { E.told = true; this.hud.tip(t('tip.echo'), 7); this.say(t('tip.echo')); }
    }
    E.obj.position.set(E.x, c.y + 0.06, E.z); E.obj.rotation.y = E.face;
    E.model.update(dt, E.state === 'duel' && E.mode === 'duel' ? 2.5 : 0);
    if (E.flash > 0) E.model.hurt();
    this.echoGlow.position.set(E.x, c.y + 2.3, E.z);
    if (E.state !== 'duel') this.echoGlow.material.opacity = 0;
  },

  echoYields() {
    const E = this.echo, S = this.spireSave();
    this.world.tower.mossSeal.on = false;
    E.state = 'yielded'; E.hp = 0; E.mv = null; E.mode = null; E.model.swing = null; E.model.kneel = true;
    this.echoGlow.material.opacity = 0;
    this.player.lock = null; this.hud.setBoss(null); this.fx.clear();
    sfx('win'); drone('vale');
    this.dialog(t('echo.morrow'), [t('echo.m3'), t('echo.m4')], () => {
      E.state = 'gone';
      S.stage = Math.max(S.stage, 1);
      this.world.tower.bars.moss.open = true; sfx('gate');
      this.releaseSoul(E.x, E.z, 3);
      this.fx.poof(E.x, FLOOR.moss.y + 1.2, E.z, ECHO_COL.morrow, 20, 0.12, 2.4);
      this.store();
    });
  },

  // ---------- the amber hall ----------

  /** What weighs on scale i: you, or any creature. */
  onScale(i) {
    const s = SCALES[i], P = this.player, on = (q) => Math.hypot(q.x - s.x, q.z - s.z) < s.r;
    return on(P) ? P : this.friends.find(on) || null;
  },

  updateScales(dt) {
    const S = this.spireSave(), W = this.weigh, T = this.world.tower, P = this.player, f = FLOOR.amber;
    const inHall = Math.hypot(P.x - f.cx, P.z - f.cz) < HALL - 0.4;
    if (!S.met.third && inHall) { S.met.third = true; this.store(); this.dialog(t('echo.third'), [t('echo.t1'), t('echo.t2')], null); return; }
    const w = [this.onScale(0), this.onScale(1)];
    T.scales.forEach((s, i) => {
      const down = !!w[i] || S.stage >= 2;
      if (down && !W.on[i] && S.stage < 2) sfx('select');
      W.on[i] = down;
      s.k += ((down ? 1 : 0) - s.k) * Math.min(1, dt * 7);
      s.plate.position.y = 0.02 - s.k * 0.1; s.ring.position.y = 0.15 - s.k * 0.1;
      s.ring.material = down ? s.on : s.off; s.pool.visible = down;
    });
    if (S.stage >= 2) return;
    const both = w[0] && w[1];
    W.k = Math.max(0, Math.min(WEIGH.hold, W.k + (both ? dt : -dt * WEIGH.back)));
    // lamplings come to push you off yours: fight them from the scale
    if (both && W.sent < WEIGH.waves.length && W.k >= WEIGH.waves[W.sent]) {
      const n = W.sent++ === 0 && !this.gentle ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const a = Math.atan2(f.cx - P.x, f.cz - P.z) + (i ? 0.7 : -0.7), p = { x: P.x + Math.sin(a) * 5, z: P.z + Math.cos(a) * 5 };
        this.world.collide(p, 0.5);
        this.foes.push(this.makeFoe('lampling', p.x, p.z, { minion: true, state: 'chase', notice: 1 }));
        this.fx.poof(p.x, f.y + 0.8, p.z, 0xffd080, 14, 0.1, 2.6);
      }
      sfx('notice');
      if (W.sent === 1) { this.hud.toast(t('toast.scaleFoes'), 3.5); this.say(t('toast.scaleFoes')); }
    }
    // the bars creep up as the scales hold
    T.bars.amber.g.position.y = f.y + (W.k / WEIGH.hold) * 1.6;
    if (both && (W.fxT = (W.fxT || 0) - dt) <= 0) { W.fxT = 0.45; sfx('notice'); for (const s of SCALES) this.fx.ring(s.x, f.y, s.z, s.r + 0.4, 0xffc060, 0.45); }
    if (W.k >= WEIGH.hold) {
      S.stage = 2; T.bars.amber.k = 0.3; T.bars.amber.open = true;
      for (const e of this.foes) if (e.alive && e.kind === 'lampling') this.foeDown(e);
      sfx('gate'); sfx('win'); this.shake = Math.max(this.shake, 0.15);
      this.store();
      this.dialog(t('echo.third'), [t('echo.t3'), t('echo.t4')], null);
      return;
    }
    // amber falls: where you are, or where a creature is (the roofs over the scales keep it off)
    if (inHall && (W.drip -= dt) <= 0) {
      W.drip = DRIP.every * (this.gentle ? 1.4 : 1);
      const open = (q) => Math.hypot(q.x - f.cx, q.z - f.cz) < HALL && SCALES.every((s) => Math.hypot(q.x - s.x, q.z - s.z) > s.r + 0.5);
      const list = [P, ...this.friends].filter(open);
      if (list.length) {
        const q = list.includes(P) && Math.random() < 0.7 ? P : list[Math.floor(Math.random() * list.length)];
        this.amberFall(q.x + (q.vx || 0) * 0.35, q.z + (q.vz || 0) * 0.35);
        this.tellers[0].model.cast?.();
      }
    }
  },

  /** A drop of amber comes down on (x, z): a red circle first. */
  amberFall(x, z) {
    const f = FLOOR.amber;
    sfx('warn');
    this.fx.warn(x, f.y, z, DRIP.r, DRIP.wind * this.windK, () => {
      if (this.state !== 'play') return;
      this.fx.ring(x, f.y, z, DRIP.r + 0.2, 0xffb040, 0.35); this.fx.poof(x, f.y + 0.3, z, 0xf0a020, 16, 0.14, 3);
      sfx('boom'); this.shake = Math.max(this.shake, 0.1);
      if (Math.hypot(this.player.x - x, this.player.z - z) < DRIP.r + PLAYER.r) this.hurtPlayer(DRIP.dmg, null, { unblockable: true, by: { who: 'amber', kind: 'circle' } });
      for (const c of [...this.friends]) if (Math.hypot(c.x - x, c.z - z) < DRIP.r + c.def.r) this.hurtFriend(c, DRIP.army);
    }, 0xff8a4a);
  },

  /** The spring by the amber hall's door: for whoever has no creature and cannot pay for one. */
  springNeeded() {
    if (this.friends.length || this.spireSave().stage >= 2) return false;
    const c = costOf((GOD_ARMY[this.save.god] || GOD_ARMY.hearth)[0]);
    return this.save.souls < c.souls || this.player.mana < c.mana;
  },
  drinkSpring() {
    const c = costOf((GOD_ARMY[this.save.god] || GOD_ARMY.hearth)[0]), P = this.player;
    this.save.souls = Math.max(this.save.souls, c.souls); P.mana = Math.max(P.mana, c.mana + 5);
    this.save.pick = 0;
    sfx('soul'); this.fx.poof(P.x, P.y + 1.2, P.z, 0xb8d8ff, 16, 0.1, 2.2);
    this.hud.toast(t('spire.spring'), 5); this.say(t('spire.spring'));
    this.store();
  },

  // ---------- the gallery ----------

  updateGallery(dt) {
    const S = this.spireSave(), P = this.player, f = FLOOR.gallery;
    if (!S.met.quill && Math.hypot(P.x - f.cx, P.z - f.cz) < HALL - 1.2) {
      S.met.quill = true;
      const s = this.world.shrines.find((q) => q.id === TOWER_SHRINE.id);
      if (!s.lit) this.light(s); // (the fire is lit for you: a fade up there does not cost the climb)
      this.store();
      this.dialog(t('echo.quill'), [t('echo.q1'), t('echo.q2'), t('echo.q3')], null);
    }
  },

  lookOut(l) {
    const f = FLOOR.gallery, S = this.spireSave(), P = this.player, p = at(f, l.a, HALL + 1.2), q = at(f, l.a, HALL);
    P.face = l.a;
    this.viewCam = { pos: new THREE.Vector3(p.x, f.y + 2.7, p.z), look: new THREE.Vector3(f.cx + l.to[0], l.to[1] - 4, f.cz + l.to[2]), from: q };
    this.dialog(t('echo.quill'), [t(`look.${l.id}`)], () => { this.viewCam = null; });
    S.looks[l.id] = true; this.store();
  },

  // ---------- what a button does here, and what a place says ----------

  nearSpire() {
    const P = this.player;
    if (!inTower(P.x)) return null;
    const f = floorAt(P.x);
    if (f === FLOOR.amber && this.springNeeded()) { const s = this.world.tower.spring; if (Math.hypot(P.x - s.x, P.z - s.z) < 2.0) return { label: t('p.spring'), act: () => this.drinkSpring() }; }
    if (f === FLOOR.gallery) for (const l of LOOKS) if (Math.hypot(P.x - l.x, P.z - l.z) < 1.7) return { label: t('p.look'), act: () => this.lookOut(l) };
    return this.nearKeeper(f);
  },
  spireHint() {
    const P = this.player;
    if (!inTower(P.x)) return '';
    const f = floorAt(P.x), S = this.spireSave();
    if (f === FLOOR.amber && S.stage < 2) {
      const s = this.world.tower.spring;
      if (this.springNeeded() && Math.hypot(P.x - s.x, P.z - s.z) > 2) return t('p.needSpring');
      if (this.onScale(0) === P || this.onScale(1) === P) return this.friends.length ? t(this.save.order === 'hold' ? 'p.scale2' : 'p.scale1') : t('p.scale0');
      const b = at(f, f.out, HALL - 1); if (Math.hypot(P.x - b.x, P.z - b.z) < 3) return t('p.scales');
    }
    if (f === FLOOR.moss && S.stage < 1 && this.echo.state === 'wait') { const b = at(f, f.out, HALL - 1); if (Math.hypot(P.x - b.x, P.z - b.z) < 3) return t('p.barsEcho'); }
    return '';
  },

  /** Tests: into the tower at floor id (its way in), halls below it solved. */
  toFloor(id) {
    const f = FLOOR[id], S = this.spireSave();
    S.stage = Math.max(S.stage, Math.min(2, f.i));
    this.resetSpire();
    this.placeInTower(at(f, f.in, (f.crown ? VEIL.crown : VEIL.in) - 1.3), f.in + Math.PI);
    this.camSnap = true; this.fogJump = true; this.lastRegion = 'spire';
    if (f.crown || f === FLOOR.gallery) S.met.quill ||= f.crown;
  },
};
