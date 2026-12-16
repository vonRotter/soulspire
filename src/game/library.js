import * as THREE from 'three';
import { t } from '../core/i18n.js';
import { sfx, drone } from '../core/audio.js';
import { Wizard } from '../core/bean.js';
import { couch } from '../couch.js';
import { heightAt, outside, inRead, READ, LIB } from './world.js';
import { makeInkwisp, setGlow } from './models.js';

// Milestone 2: the Drowned Library, past the ring's north gate (it opens when Morrow yields). Inkwisps hop about
// (they shrink into a blot, pop up a few steps away and wind up an ink bolt), and Quill, the Moon Owl's reader, waits
// in the round reading hall behind a fog wall. Quill reads the last spell you cast and sends it back: bolts come back
// as bolts, Flame Ring as a burst round her after she swoops in, Tide Wave as a wave along a strip. Her staff glows in
// the colour of the spell she is about to copy.

export const WISP = { hp: 34, speed: 0, aggro: 11, leash: 12, wind: 0.8, reach: 14, dmg: 12, rest: 1.3, r: 0.45, make: makeInkwisp, blink: true, shot: 10, color: 0x8a7aff };
/** The library's foes (absolute x): an Inkwisp alone to learn the hop on, then a Mossling with one, then a Mossling
 * and a Thornbulb on the north landing with a last Inkwisp in the shallows. */
export const LIB_FOES = [
  { kind: 'wisp', x: -6.4, z: -141.6 },
  { kind: 'moss', x: 0.6, z: -146.8 }, { kind: 'wisp', x: 6.4, z: -147.4 },
  { kind: 'wisp', x: -6.2, z: -151.8 },
  { kind: 'moss', x: -1.2, z: -155.2 }, { kind: 'spit', x: 6.8, z: -155.6 },
];
const QUILL = { hp: 820, speed: 3.6, r: 0.6 };
const BLINK = 0.42; // an Inkwisp's shrink before the hop

export const LibraryMixin = {
  // ---------- Inkwisps ----------

  /** An Inkwisp's turn (it floats: no walking; it hops instead). */
  updateWisp(e, dt, tg, distP) {
    const D = e.def;
    e.fade = 0;
    if (e.state === 'idle') {
      if (distP < D.aggro || tg.d < D.aggro) { e.state = 'chase'; e.t = 0.5; }
    } else if (e.state === 'chase' || e.state === 'home') {
      e.state = 'chase';
      if (distP > 20 && !e.minion) { this.wispHop(e, { x: e.hx, z: e.hz }, true); e.state = 'idle'; e.hp = e.max; return; }
      // drift to stay a few steps off, then hop
      const dx = tg.x - e.x, dz = tg.z - e.z, d = Math.hypot(dx, dz) || 1, want = d > 7.5 ? 1 : d < 4.5 ? -1 : 0;
      e.x += (dx / d) * want * 1.4 * dt; e.z += (dz / d) * want * 1.4 * dt;
      e.face = Math.atan2(dx, dz);
      if (e.t <= 0 || d < 2.4) { e.state = 'blink'; e.t = BLINK; sfx('poof'); }
      if (distP < 14) this.tipOnce('wisp', t('tip.wisp'));
    } else if (e.state === 'blink') {
      e.fade = 1 - Math.max(0, e.t) / BLINK;
      if (e.t <= 0) {
        this.wispHop(e, tg);
        e.fade = 0; e.state = 'wind'; e.wind = e.t = D.wind * this.windK; e.aimAt = tg; sfx('warn');
      }
    } else if (e.state === 'wind') {
      setGlow(e.obj, 1 - e.t / e.wind, 0xc8b8ff);
      e.face = Math.atan2(tg.x - e.x, tg.z - e.z);
      if (e.t <= 0) this.foeAttack(e, tg);
    } else if (e.state === 'rest') {
      if (e.t <= 0) { e.state = 'chase'; e.t = 0.6 + Math.random() * 0.8; }
    }
  },

  /** The hop: a blot of ink where it was, and a puff where it comes up (a few steps from the target, to one side). */
  wispHop(e, tg, home = false) {
    let to = home ? { x: tg.x, z: tg.z } : null;
    const base = Math.atan2(e.x - tg.x, e.z - tg.z);
    for (let k = 0; !to && k < 14; k++) {
      const a = base + (Math.random() < 0.5 ? -1 : 1) * (0.5 + Math.random() * 1.3), r = 4.8 + Math.random() * 2.4;
      const x = tg.x + Math.sin(a) * r, z = tg.z + Math.cos(a) * r;
      if (outside(x, z) > -0.8 || Math.hypot(x - e.hx, z - e.hz) > e.def.leash || inRead(x, z) !== !!e.minion) continue;
      if (this.world.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + 0.7)) continue;
      to = { x, z };
    }
    if (!to) return;
    this.fx.poof(e.x, heightAt(e.x, e.z) + 0.9, e.z, 0x3a2f78, 12, 0.12, 2.2);
    e.x = to.x; e.z = to.z;
    this.fx.poof(e.x, heightAt(e.x, e.z) + 0.9, e.z, 0xb8a8ff, 14, 0.12, 2.8);
    e.face = Math.atan2(tg.x - e.x, tg.z - e.z);
  },

  // ---------- Quill ----------

  makeQuill() {
    const m = new Wizard(0xe6d3a3, { hat: 0x26304a, band: 0xd8e0f0, cape: 0x34406a, orb: 0xdfe8ff, scale: 1.25, owl: true });
    this.scene.add(m.group);
    this.quill = { model: m, obj: m.group, x: READ.x, z: READ.z - 4, face: 0, hp: QUILL.hp, max: QUILL.hp, state: 'wait', t: 0, cool: 2, phase: 1, recent: 0, slow: 0, flash: 0, push: { x: 0, z: 0 }, alive: true, boss: true, def: { r: QUILL.r }, dodge: 0, dodgeV: { x: 0, z: 0 } };
    this.quillGlow = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), new THREE.MeshBasicMaterial({ color: 0xdfe8ff, transparent: true, opacity: 0, depthWrite: false }));
    this.scene.add(this.quillGlow);
  },

  resetQuill() {
    const Q = this.quill;
    Q.hp = Q.max; Q.phase = 1; Q.state = this.save.quill ? 'yielded' : 'wait'; Q.x = READ.x; Q.z = READ.z - 4; Q.face = 0; Q.cool = 2;
    Q.minions = false; Q.dodge = 0; Q.mode = null; Q.burst = 0; Q.recent = 0;
    Q.model.kneel = !!this.save.quill;
    this.quillGlow.material.opacity = 0;
    this.world.setReadGate(false);
    this.world.setReadDuel(false);
    this.world.setReadWall(!this.save.quill);
  },

  updateQuill(dt) {
    const Q = this.quill, P = this.player;
    Q.t -= dt; Q.cool -= dt; Q.recent = Math.max(0, Q.recent - dt * 12); Q.flash -= dt;
    // the duel starts when you walk into the reading hall
    if (Q.state === 'wait' && this.save.beaten && inRead(P.x, P.z) && Math.hypot(P.x - READ.x, P.z - READ.z) < READ.r - 2) {
      Q.state = 'intro';
      this.world.setReadGate(true);
      this.world.setReadDuel(true);
      sfx('gate');
      drone('duel');
      this.dialog(t('quill.name'), [t('quill.intro1'), t('quill.intro2')], () => { Q.state = 'duel'; Q.mode = 'duel'; Q.cool = 1.4; P.lock = Q; this.tipOnce('quill', t('tip.quill')); });
    }
    if (Q.state === 'duel') {
      this.hud.setBoss(t('quill.name'), Q.hp / Q.max);
      if (Q.phase === 1 && Q.hp < Q.max / 2) {
        Q.phase = 2;
        this.hud.toast(`${t('quill.name')}: ${t('quill.half')}`, 3.5);
        this.say(t('quill.half'));
        if (!Q.minions) {
          Q.minions = true;
          for (const s of [-1, 1]) { const x = READ.x + s * 6, z = READ.z + 1; this.foes.push(this.makeFoe('wisp', x, z, { minion: true, state: 'chase', t: 1.2 })); this.fx.poof(x, 1, z, 0xb8a8ff, 14); }
        }
        this.quillHop();
      }
      const dx = P.x - Q.x, dz = P.z - Q.z, d = Math.hypot(dx, dz) || 1, wk = this.windK, p2 = Q.phase === 2;
      const glow = this.quillGlow.material;
      if (Q.mode === 'duel') {
        // keep 7-10 m away and circle (the other way round from Morrow)
        const want = d > 10 ? 1 : d < 7 ? -1 : 0, side = Math.sin(this.time * 0.5 + 1) > 0 ? -1 : 1;
        const sp = QUILL.speed * (Q.slow > 0 ? 0.55 : 1) * (p2 ? 1.15 : 1);
        Q.x += ((dx / d) * want + (-dz / d) * side * 0.7) * sp * dt;
        Q.z += ((dz / d) * want + (dx / d) * side * 0.7) * sp * dt;
        if (Q.dodge > 0) { Q.dodge -= dt; Q.x += Q.dodgeV.x * dt; Q.z += Q.dodgeV.z * dt; }
        if (Q.recent > 60) { Q.recent = 0; this.quillHop(); }
        else if (Q.cool <= 0) {
          const r = Math.random();
          const pick = this.lastSpell && r < (p2 ? 0.5 : 0.42) ? 'mirror' : r < 0.78 ? 'feathers' : 'moon';
          Q.mode = pick; sfx('warn');
          if (pick === 'mirror') {
            Q.spell = this.lastSpell;
            Q.wind = Q.t = 0.95 * wk;
            glow.color.setHex(Q.spell.color);
            if (!this.save.tips.mirror) this.tipOnce('mirror', t('tip.mirror'));
            if (Q.spell.kind === 'ring') {
              // she swoops in next to you, then bursts: get out of the circle
              this.fx.poof(Q.x, heightAt(Q.x, Q.z) + 1, Q.z, 0xdfe8ff, 14, 0.12, 3);
              const a = Math.atan2(Q.x - P.x, Q.z - P.z);
              Q.x = P.x + Math.sin(a) * 2.6; Q.z = P.z + Math.cos(a) * 2.6;
              this.keepInRead(Q);
              this.fx.poof(Q.x, heightAt(Q.x, Q.z) + 1, Q.z, 0xdfe8ff, 14, 0.12, 3);
              const R = Q.spell.radius + 0.4, x = Q.x, z = Q.z;
              this.fx.warn(x, 0.15, z, R, 1.15 * wk, () => {
                if (this.state !== 'play' || Q.state !== 'duel') return;
                this.fx.ring(x, 0.15, z, R, Q.spell.color, 0.4); sfx('ring');
                const ex = P.x - x, ez = P.z - z, ed = Math.hypot(ex, ez) || 1;
                if (ed < R + PLAYER_R) this.hurtPlayer(20, { x: (ex / ed) * 1.6, z: (ez / ed) * 1.6 });
                for (const f of [...this.friends]) if (Math.hypot(f.x - x, f.z - z) < R + 0.4) this.hurtFriend(f, 20);
              }, Q.spell.color);
              Q.t = 1.15 * wk; Q.wind = Q.t;
            } else if (Q.spell.kind === 'wave') {
              // a strip on the ground where the wave will run: step out of it
              const yaw = Math.atan2(dx, dz), len = 11, w = 4.4, x = Q.x, z = Q.z;
              Q.waveYaw = yaw;
              this.fx.warnLine(x, 0.15, z, yaw, len, w, Q.wind, () => {
                if (this.state !== 'play' || Q.state !== 'duel') return;
                this.fx.wave(x, 0.15, z, yaw, len, 0.35, Q.spell.color); sfx('wave');
                const fx = Math.sin(yaw), fz = Math.cos(yaw), check = (px, pz) => { const rx = px - x, rz = pz - z, along = rx * fx + rz * fz; return along > -0.5 && along < len && Math.abs(rx * fz - rz * fx) < w / 2 + 0.3; };
                if (check(P.x, P.z)) this.hurtPlayer(18, { x: fx * 2.4, z: fz * 2.4 });
                for (const f of [...this.friends]) if (check(f.x, f.z)) this.hurtFriend(f, 18);
              }, Q.spell.color);
            }
          } else if (pick === 'feathers') {
            Q.wind = Q.t = 0.8 * wk; glow.color.setHex(0xdfe8ff);
          } else {
            Q.wind = Q.t = 0.4 * wk; glow.color.setHex(0x9ab8ff);
          }
        }
      } else if (Q.mode === 'mirror' || Q.mode === 'feathers' || Q.mode === 'moon') {
        glow.opacity = 0.75 * Math.min(1, 1 - Q.t / Q.wind);
        if (Q.t <= 0) {
          Q.model.cast(); glow.opacity = 0;
          if (Q.mode === 'feathers') { Q.burst = p2 ? 2 : 1; Q.bt = 0; Q.shotKind = 'feather'; }
          else if (Q.mode === 'mirror' && Q.spell.kind === 'bolt') { Q.burst = 3; Q.bt = 0; Q.shotKind = 'bolt'; }
          else if (Q.mode === 'moon') {
            // moonlight falls where you stand (and round you, later): step out of the circles
            const spots = [[P.x, P.z]];
            if (p2) for (const a of [0.5, 2.6, 4.7]) spots.push([P.x + Math.cos(a + this.time) * 3.2, P.z + Math.sin(a + this.time) * 3.2]);
            for (const [x, z] of spots) {
              this.fx.warn(x, heightAt(x, z), z, 2.3, 1.3 * wk, () => {
                if (this.state !== 'play' || Q.state !== 'duel') return;
                this.fx.ring(x, heightAt(x, z), z, 2.5, 0xc8d8ff, 0.35); sfx('boom');
                this.shake = Math.max(this.shake, 0.12);
                if (Math.hypot(P.x - x, P.z - z) < 2.3 + PLAYER_R) this.hurtPlayer(20, null);
                for (const f of [...this.friends]) if (Math.hypot(f.x - x, f.z - z) < 2.5) this.hurtFriend(f, 20);
              }, 0x9ab8ff);
            }
          }
          Q.mode = 'shoot';
        }
      } else if (Q.mode === 'shoot') {
        // feathers in a fan, or your own bolts, three in a row
        Q.bt -= dt;
        if (Q.burst > 0 && Q.bt <= 0) {
          const lead = (d / 12) * 0.6, yaw = Math.atan2(dx + P.vx * lead, dz + P.vz * lead), y = heightAt(Q.x, Q.z) + 1.5;
          if (Q.shotKind === 'feather') {
            const n = p2 ? 7 : 5;
            for (let i = 0; i < n; i++) {
              const a = yaw + (i - (n - 1) / 2) * 0.2;
              this.shoot({ from: 'boss', x: Q.x + Math.sin(a) * 0.9, z: Q.z + Math.cos(a) * 0.9, y, vx: Math.sin(a) * 11, vz: Math.cos(a) * 11, dmg: 11, r: 0.28, color: 0xe8eeff, life: 2.4 });
            }
            sfx('ember'); Q.bt = 0.45;
          } else {
            const sp = Q.spell, v = Math.min(16, sp.speed * 0.7);
            this.shoot({ from: 'boss', x: Q.x + Math.sin(yaw) * 0.9, z: Q.z + Math.cos(yaw) * 0.9, y, vx: Math.sin(yaw) * v, vz: Math.cos(yaw) * v, dmg: 12, r: sp.r + 0.05, color: sp.color, life: 2.2 });
            sfx(sp.id === 'ember' ? 'ember' : 'bubble'); Q.bt = 0.2;
          }
          Q.burst--;
        }
        if (Q.burst <= 0) { Q.mode = 'duel'; Q.cool = p2 ? 1.5 : 2.3; }
      }
      Q.x += Q.push.x * dt * 0.3; Q.z += Q.push.z * dt * 0.3;
      const k = Math.max(0, 1 - dt * 6); Q.push.x *= k; Q.push.z *= k;
      this.keepInRead(Q);
      Q.face = Math.atan2(dx, dz);
      Q.slow = Math.max(0, Q.slow - dt);
    }
    const y = heightAt(Q.x, Q.z);
    Q.obj.position.set(Q.x, y, Q.z);
    Q.obj.rotation.y = Q.face;
    Q.model.update(dt, Q.state === 'duel' && Q.mode === 'duel' ? 2.5 : 0);
    if (Q.flash > 0) Q.model.hurt();
    this.quillGlow.position.set(Q.x, y + 2.1, Q.z);
    if (Q.state !== 'duel') this.quillGlow.material.opacity = 0;
  },

  keepInRead(Q) {
    const ad = Math.hypot(Q.x - READ.x, Q.z - READ.z), max = READ.r - 1.5;
    if (ad > max) { Q.x = READ.x + ((Q.x - READ.x) / ad) * max; Q.z = READ.z + ((Q.z - READ.z) / ad) * max; }
  },

  /** Quill hops away in a flurry of feathers (when pressed hard, and at half health). */
  quillHop() {
    const Q = this.quill, P = this.player;
    this.fx.poof(Q.x, heightAt(Q.x, Q.z) + 1, Q.z, 0xdfe8ff, 16, 0.14, 3);
    sfx('poof');
    for (let k = 0; k < 20; k++) {
      const a = Math.random() * Math.PI * 2, r = Math.random() * (READ.r - 3);
      const x = READ.x + Math.cos(a) * r, z = READ.z + Math.sin(a) * r;
      if (Math.hypot(x - P.x, z - P.z) > 7) { Q.x = x; Q.z = z; break; }
    }
    this.fx.poof(Q.x, heightAt(Q.x, Q.z) + 1, Q.z, 0xdfe8ff, 16, 0.14, 3);
    Q.mode = 'duel'; Q.cool = 1.0; Q.burst = 0;
    this.quillGlow.material.opacity = 0;
  },

  quillYields() {
    const Q = this.quill;
    Q.state = 'yielded'; Q.mode = null; Q.hp = 0;
    for (const s of this.shots) this.scene.remove(s.obj);
    this.shots = [];
    this.fx.clear();
    for (const f of this.foes) if (f.minion && f.alive) this.foeDown(f);
    Q.model.kneel = true;
    this.player.lock = null;
    this.hud.banner(t('banner.humbled'), 'kindled', 3.4);
    this.hud.setBoss(null);
    sfx('win');
    this.releaseSoul(Q.x, Q.z, 12);
    this.dialog(t('quill.name'), [t('quill.end1'), t('quill.end2'), t('quill.end3')], () => {
      this.save.quill = true;
      this.world.setReadGate(false);
      this.world.setReadDuel(false);
      this.world.setReadWall(false);
      drone('vale');
      this.store();
      this.state = 'win';
      this.input.setMouseLook(false);
      this.hud.menu({ cls: 'win', title: t('win2.title'), text: `${t('win2.text')}<br><br>${t('win.stats', { s: this.save.collected, f: this.save.faded })}`,
        items: [{ label: t('win.ok'), cls: 'primary', act: () => this.resume() }, ...(couch?.back ? [{ label: t('pause.back'), act: () => this.backToIsland() }] : [])] });
      this.say(`${t('win2.title')} ${t('win2.text')}`);
    });
  },

  /** The library is drawn only once its gate is open and you are past the gatehouse (fewer draws in the vale). */
  cullLibrary() {
    const near = this.save.beaten && this.player.z < -96 && this.state !== 'title' && this.state !== 'god';
    if (near === this.libNear) return;
    this.libNear = near;
    this.world.showLibrary(near);
    this.quill.obj.visible = near;
    for (const f of this.foes) if (f.hz < -120) f.obj.visible = near;
  },

  /** The first steps into the library: its name, and a word about the water. */
  libraryNotes() {
    const P = this.player;
    if (P.z < LIB.z0 - 1 && !this.save.tips.library) {
      this.hud.banner(t('banner.library'), 'kindled', 3);
      this.tipOnce('library', t('tip.water'));
    }
  },
};

const PLAYER_R = 0.4;
