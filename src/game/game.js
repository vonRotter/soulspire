import * as THREE from 'three';
import { Input } from '../core/input.js';
import { t, getLang, setLang } from '../core/i18n.js';
import { sfx, drone, setMuted } from '../core/audio.js';
import { PLAYER_COLORS, toon } from '../core/palette.js';
import { Wizard } from '../core/bean.js';
import { couch, couchProfile, profileKey } from '../couch.js';
import { World, heightAt, SHRINES, shrineSeat } from './world.js';
import { LibraryMixin } from './library.js';
import { CAMPS, SPIRE } from './layout.js';
import { PlacesMixin, migrateSave, WORLD_VERSION } from './places.js';
import { GODS, SUMMON_COST, MAX_FRIENDS } from './strings.js';
import { makePup, makeShell, makeSoul, makeSoulPile } from './models.js';
import { CombatMixin, PLAYER, MAGIC, STAM, GENTLE, turnTo } from './combat.js';
import { FoesMixin } from './foes.js';
import { BossMixin } from './bosses.js';
import { GearMixin } from './gear.js';
import { ThirdMixin } from './rival3.js';
import { Fx } from './fx.js';
import { Hud, controlsHtml } from './hud.js';
import { makeSky, makeComposer, Motes, SUN_DIR, FOG } from './look.js';

// Soulspire, milestone 1: the Hollow Vale. A bean wizard walks the vale with the spells of the god they chose,
// turns foes into souls (no gore: they poof into sparkles), calls a friend for 3 souls, rests at shrines and duels
// the rival wizard Morrow in the ring at the end. Fade (lose all health) and you come back at the last shrine; your
// souls wait where you fell. Milestone 2 (library.js): past the ring, the Drowned Library and the rival Quill.
// The rework's combat (phase 1a) lives in combat.js (the wizard: stamina, staff, guard, spells, lock-on), foes.js (the
// foes' moves, awareness and poise) and bosses.js (Morrow's duel, and both rivals up close).

const SAVE_KEY = 'soulspire.v1';
// the foes stand in camps (layout.js): a few that belong together in a spot that suits them, in every region (face:
// optional, which way one stands guard; else at random)
const freshSave = () => ({ god: null, souls: 3, lit: {}, respawn: 'landing', beaten: false, faded: 0, collected: 0, tips: {}, pile: null, voice: true, gentle: false, quill: false, third: false,
  world: WORLD_VERSION, open: {}, secrets: {}, flasksFound: 0 });

export class Game {
  constructor(root) {
    this.root = root;
    // graphics: 'high' (glow, grass, more embers) or 'low' (slow computers); ?gfx= or the saved choice, else high,
    // stepping down by itself if the first seconds draw slowly
    const q = new URLSearchParams(location.search).get('gfx');
    let saved = null; try { saved = localStorage.getItem('soulspire.gfx'); } catch { /* none */ }
    this.gfxPinned = q === 'high' || q === 'low' || saved === 'high' || saved === 'low';
    this.gfx = q === 'low' || (!q && saved === 'low') ? 'low' : 'high';
    this.renderer = new THREE.WebGLRenderer({ antialias: this.gfx === 'low' });
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, this.gfx === 'low' ? 1 : 1.5));
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    root.appendChild(this.renderer.domElement);
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(FOG);
    this.scene.fog = new THREE.FogExp2(FOG, 0.0135);
    this.camera = new THREE.PerspectiveCamera(58, 1, 0.1, 1200);
    this.sky = makeSky();
    this.scene.add(this.sky);
    // dusk: a low warm sun behind the spire, cool light from the sky, a little warmth bounced from the ground
    const hemi = this.hemi = new THREE.HemisphereLight(0x8a96c0, 0x3a2e28, 1.25);
    this.sun = new THREE.DirectionalLight(0xffb070, 3.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(1024, 1024);
    Object.assign(this.sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 120 });
    this.sun.shadow.bias = -0.0005; this.sun.shadow.normalBias = 0.03;
    const fill = new THREE.DirectionalLight(0x6a78b0, 0.55); // a cool fill from behind the camera's usual side
    fill.position.set(20, 15, 40);
    this.scene.add(hemi, this.sun, this.sun.target, fill);
    this.world = new World(this.scene);
    this.motes = new Motes(this.scene, this.gfx === 'low' ? 110 : 300);
    this.composer = makeComposer(this.renderer, this.scene, this.camera);
    this.setGfx(this.gfx);
    this.shake = 0; this.hitStop = 0; this.frameTimes = [];
    this.stats = { blocks: 0, parries: 0, ripostes: 0, backstabs: 0, guardBreaks: 0 }; // (tests and curious grown-ups)
    this.tips = [];
    this.fx = new Fx(this.scene);
    this.input = new Input(this.renderer.domElement);
    this.hud = new Hud(root);
    this.state = 'title';
    this.save = this.load();
    this.voice = this.save.voice ?? (couchProfile()?.voice ?? true);
    // the wizard, in the island profile's colour
    const prof = couchProfile();
    this.color = PLAYER_COLORS[prof?.colorIndex ?? 4]?.hex ?? 0x9b5de5;
    this.player = this.makePlayer();
    this.recomputeStats(); // (levelling and gear: stats.js, gear.js)
    this.scene.add(this.player.model.group);
    this.foes = []; this.friends = []; this.shots = []; this.souls = []; this.pileObj = null;
    this.camYaw = 0; this.camPitch = 0.32; this.camDist = 6.4;
    this.camPos = new THREE.Vector3(0, 6, 10); this.camLook = new THREE.Vector3();
    this.time = 0;
    this.makeBoss();
    this.makeQuill();
    this.makeThird(); // (the terraces' rival: rival3.js)
    this.spawnFoes();
    this.placeAtShrine();
    addEventListener('resize', () => this.resize());
    this.resize();
    this.showTitle();
    this.last = performance.now();
    this.loop = () => {
      const now = performance.now(), raw = (now - this.last) / 1000, dt = Math.min(0.05, raw);
      this.last = now;
      this.lastDt = dt;
      this.watchSpeed(raw);
      this.step(dt);
      this.render();
      requestAnimationFrame(() => this.loop());
    };
    requestAnimationFrame(() => this.loop());
    window.game = this; // tests and curious grown-ups
  }

  // ---------- save ----------

  load() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(profileKey(SAVE_KEY))); } catch { /* none */ }
    return s ? migrateSave({ ...freshSave(), world: 0, ...s }) : freshSave();
  }
  store() { try { localStorage.setItem(profileKey(SAVE_KEY), JSON.stringify({ ...this.save, voice: this.voice })); } catch { /* storage unavailable */ } }
  get god() { return this.save.god ? GODS[this.save.god] : null; }

  // ---------- menus ----------

  showTitle() {
    this.state = 'title';
    this.input.setMouseLook(false);
    this.hud.show(false);
    drone(null);
    const has = !!this.save.god;
    const items = [];
    if (has) items.push({ label: t('title.continue'), cls: 'primary', act: () => this.begin() });
    items.push({ label: t('title.new'), cls: has ? '' : 'primary', act: () => (has ? this.confirmNew() : this.chooseGod()) });
    items.push({ label: t('title.controls'), act: () => this.showControls(() => this.showTitle()) });
    items.push({ label: t(this.voice ? 'title.voice.on' : 'title.voice.off'), cls: 'small', act: () => { this.voice = !this.voice; this.store(); this.showTitle(); } });
    items.push({ label: t('lang'), cls: 'small', act: () => { setLang(getLang() === 'en' ? 'no' : 'en'); this.showTitle(); } });
    items.push(this.gentleItem(() => this.showTitle()));
    if (couch?.back) items.push({ label: t('back.island'), cls: 'small', act: () => this.backToIsland() });
    this.hud.menu({ cls: 'title', head: `<h1>SOUL<span>SPIRE</span></h1>`, text: t('title.tag'), items });
  }

  confirmNew() {
    this.hud.menu({ text: t('title.sure'), row: true, items: [
      { label: t('title.no'), cls: 'primary', act: () => this.showTitle() },
      { label: t('title.yes'), act: () => { this.save = { ...freshSave(), voice: this.voice, gentle: !!this.save.gentle }; this.store(); this.chooseGod(); } },
    ], back: () => this.showTitle() });
  }

  chooseGod() {
    this.state = 'god';
    const card = (id) => {
      const g = GODS[id];
      return `<div class="god" style="--c:${g.css}"><div class="emblem">${id === 'hearth' ? '🔥' : '🌊'}</div><h3>${t(g.name)}</h3><p>${t(g.text)}</p></div>`;
    };
    this.hud.menu({ cls: 'gods', title: t('god.title'), text: t('god.hint'), row: true, items: ['hearth', 'tide'].map((id) => ({ html: card(id), act: () => this.pickGod(id) })), back: () => this.showTitle() });
    this.say(`${t('god.title')}. ${t('god.hint')}`);
  }

  pickGod(id) {
    this.save.god = id;
    this.store();
    this.begin();
  }

  showControls(back) {
    this.hud.menu({ title: t('controls.title'), text: controlsHtml(), items: [{ label: t('controls.close'), cls: 'primary', act: back }], back });
  }

  /** The Gentle toggle (title and pause): remembered in the profile's save. */
  gentleItem(back) {
    return { label: t(this.gentle ? 'gentle.on' : 'gentle.off'), cls: 'small', act: () => { this.setGentle(!this.gentle); this.hud.toast(t(this.gentle ? 'toast.gentleOn' : 'toast.gentleOff'), 5); back(); } };
  }

  get gentle() { return !!this.save.gentle; }

  /** How many flasks a rest fills. */
  get maxFlasks() { return PLAYER.flasks + (this.gentle ? GENTLE.flasks : 0) + (this.save.flasksFound || 0); }

  setGentle(on) {
    const P = this.player, before = this.maxFlasks;
    this.save.gentle = !!on;
    // the extra flask comes (or goes) at once, so the change shows in the bar
    if (P) P.flasks = Math.max(0, Math.min(this.maxFlasks, P.flasks + this.maxFlasks - before));
    this.store();
  }

  pause() {
    this.state = 'pause';
    this.input.setMouseLook(false);
    const items = [
      { label: t('pause.resume'), cls: 'primary', act: () => this.resume() },
      { label: t('pause.controls'), act: () => this.showControls(() => this.pause()) },
      { label: t(this.voice ? 'title.voice.on' : 'title.voice.off'), cls: 'small', act: () => { this.voice = !this.voice; this.store(); this.pause(); } },
      { label: t('lang'), cls: 'small', act: () => { setLang(getLang() === 'en' ? 'no' : 'en'); this.hud.slotsHtml = null; this.pause(); } },
      { label: t(this.gfx === 'high' ? 'gfx.high' : 'gfx.low'), cls: 'small', act: () => { this.setGfx(this.gfx === 'high' ? 'low' : 'high', true); this.pause(); } },
      this.gentleItem(() => this.pause()),
    ];
    if (couch?.back) items.push({ label: t('pause.back'), act: () => this.backToIsland() });
    items.push({ label: t('pause.title2'), act: () => { this.store(); this.showTitle(); } });
    this.hud.menu({ title: t('pause.title'), items, back: () => this.resume() });
  }

  resume() { this.hud.menu(null); this.state = 'play'; this.input.setMouseLook(true); }

  backToIsland() { this.store(); location.href = couch.back; }

  say(text) {
    if (!this.voice || !window.speechSynthesis) return;
    try {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = getLang() === 'no' ? 'nb-NO' : 'en-GB';
      u.rate = 0.95;
      speechSynthesis.speak(u);
    } catch { /* no voice */ }
  }

  /** A line of dialog (the game waits for A / Enter), then next(). */
  dialog(who, lines, next) {
    this.state = 'dialog';
    this.input.setMouseLook(false);
    let i = 0;
    const show = () => { this.hud.say(who, lines[i]); this.say(lines[i]); };
    this.dialogNext = () => {
      i++;
      if (i < lines.length) { show(); return; }
      this.hud.say(null, null);
      this.dialogNext = null;
      this.state = 'play';
      this.input.setMouseLook(true);
      next?.();
    };
    show();
  }

  // ---------- the run ----------

  begin() {
    this.hud.menu(null);
    this.hud.show(true);
    this.hud.slotsHtml = null;
    const g = this.god;
    this.player.model.setOutfit(g);
    for (const s of SHRINES) this.world.setShrineLit(s.id, !!this.save.lit[s.id] || s.id === 'landing');
    this.save.lit.landing = true;
    this.applyPlaces();
    this.recomputeStats();
    this.applyGear();
    this.resetVale();
    this.placeAtShrine();
    this.state = 'play';
    this.input.setMouseLook(true);
    drone('vale');
    if (!this.save.tips.move) this.tipOnce('move', t('tip.move'));
  }

  /** A tip, once ever (saved). Tips wait in a queue so that one does not hide the one before. */
  tipOnce(id, text) {
    if (this.save.tips[id]) return;
    this.save.tips[id] = true;
    this.store();
    this.tips.push(text);
    this.nextTip();
  }

  nextTip() {
    if (!this.tips.length || this.hud.tipT > 1.2) return;
    const text = this.tips.shift();
    this.hud.tip(text, 7);
    this.say(text);
  }

  placeAtShrine() {
    const s = SHRINES.find((q) => q.id === this.save.respawn) || SHRINES[0];
    const P = this.player;
    // on the shrine's open side, facing the way on, so the way ahead is clear
    const seat = shrineSeat(s, 2.4);
    P.x = seat.x; P.z = seat.z; P.face = Math.atan2(s.ahead[0] - P.x, s.ahead[1] - P.z); P.vx = P.vz = 0;
    this.camYaw = P.face + Math.PI;
    this.standUp(true);
  }

  spawnFoes() {
    for (const f of this.foes) this.scene.remove(f.obj);
    this.foes = CAMPS.filter((c) => !this.campAsleep?.(c)).flatMap((c) => c.foes.map((d) => this.makeFoe(d.kind, d.x, d.z, d.face === undefined ? { camp: c.id } : { camp: c.id, face: d.face })));
  }

  /** The vale wakes again: foes back home and whole, the duel reset (shrine rest, coming back after fading). */
  resetVale() {
    this.spawnFoes();
    for (const f of this.friends) this.scene.remove(f.obj);
    this.friends = [];
    for (const s of this.shots) this.scene.remove(s.obj);
    this.shots = [];
    this.fx.clear();
    this.resetBoss();
    this.world.setGate(false);
    this.world.setDuel(false);
    this.world.setFogWall(!this.save.beaten);
    this.world.setNorthGate(this.save.beaten, true);
    this.resetQuill();
    this.resetRival(this.quill);
    this.resetThird();
    this.hud.setBoss(null);
    this.player.lock = null;
    this.drawPile();
  }

  drawPile() {
    if (this.pileObj) { this.scene.remove(this.pileObj); this.pileObj = null; }
    const p = this.save.pile;
    if (!p) return;
    this.pileObj = makeSoulPile();
    this.pileObj.position.set(p.x, heightAt(p.x, p.z), p.z);
    this.scene.add(this.pileObj);
  }

  // ---------- each frame ----------

  step(dt) {
    this.player.model.group.visible = this.state !== 'title' && this.state !== 'god'; // the title shows the vale alone
    this.cullWorld(dt);
    this.input.update(dt);
    this.time += dt;
    this.hud.tick(dt);
    // hit-stop: the world holds still for a blink when a blow lands (weight); the camera still eases
    if (this.hitStop > 0 && this.state === 'play') { this.hitStop -= dt; this.updateCamera(dt); return; }
    const I = this.input;
    // the fade screen has no buttons: it ends by itself (before the menu check, which would hold it)
    if (this.state === 'fade') { this.fadeT -= dt; this.idleWorld(dt); if (this.fadeT <= 0) this.afterFade(); return; }
    if (this.hud.menuState) { this.hud.steer(I, sfx); this.idleWorld(dt); return; }
    if (this.state === 'dialog') {
      if (I.pressed('confirm') || I.pressed('use') || I.pressed('cast1')) { sfx('select'); this.dialogNext?.(); }
      this.idleWorld(dt);
      return;
    }
    if (this.state !== 'play') { this.idleWorld(dt); return; }
    if (I.pressed('pause')) { this.pause(); return; }
    this.updatePlayer(dt);
    this.updateFoes(dt);
    this.updateBoss(dt);
    // Quill: up close, the staff first (it keeps her facing while a blow is committed), then her own turn
    const Q = this.quill, qLock = Q.state === 'duel' && this.rivalCombat(Q, dt), qFace = Q.face;
    this.updateQuill(dt);
    if (qLock && Q.state === 'duel') { Q.face = qFace; Q.obj.rotation.y = qFace; }
    this.updateFriends(dt);
    this.updateThird(dt); // (after the friends: amber slows them)
    this.updateShots(dt);
    this.updateSouls(dt);
    this.updateGear(dt);
    this.world.update(dt);
    this.fx.update(dt);
    this.updateCamera(dt);
    this.hud.update(dt, this);
    this.nextTip();
    this.checkPlaces();
    this.placeNotes();
  }

  /** The world keeps breathing behind menus and dialogs (no fighting). */
  idleWorld(dt) {
    this.world.update(dt);
    this.fx.update(dt);
    this.player.model.update(dt, 0);
    this.boss.model.update(dt, 0);
    this.quill.model.update(dt, 0);
    this.third.model.update(dt, 0);
    this.updateCamera(dt);
    if (this.state !== 'title' && this.state !== 'god') this.hud.update(dt, this);
  }

  /** Tests: run the game for s seconds without drawing. */
  simulate(s, dt = 1 / 30) { for (let k = 0; k < s / dt; k++) this.step(dt); }

  camBasis() {
    const f = { x: -Math.sin(this.camYaw), z: -Math.cos(this.camYaw) };
    return { f, r: { x: Math.cos(this.camYaw), z: -Math.sin(this.camYaw) } };
  }

  summon() {
    const g = this.god;
    if (this.friends.length >= MAX_FRIENDS) { this.hud.toast(t('toast.tooMany')); return; }
    if (this.save.souls < SUMMON_COST) { this.hud.toast(t('toast.noSouls', { n: SUMMON_COST })); return; }
    this.save.souls -= SUMMON_COST;
    const P = this.player, d = g.friend;
    const x = P.x + Math.cos(P.face) * 1.4, z = P.z - Math.sin(P.face) * 1.4;
    const obj = d.id === 'pup' ? makePup() : makeShell();
    obj.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    obj.position.set(x, heightAt(x, z), z);
    this.scene.add(obj);
    this.friends.push({ d, obj, x, z, hp: d.hp, max: d.hp, face: P.face, t: 0, target: null, cool: 0, def: { r: d.id === 'pup' ? 0.4 : 0.7 }, alive: true, friend: true });
    this.fx.poof(x, heightAt(x, z) + 0.6, z, d.color, 16, 0.12, 3);
    sfx('summon');
    this.hud.toast(t('toast.summon', { name: t(d.name) }));
    this.store();
  }

  releaseSoul(x, z, n) {
    for (let i = 0; i < n; i++) {
      const obj = makeSoul();
      obj.position.set(x + (Math.random() - 0.5) * n * 0.3, heightAt(x, z) + 1, z + (Math.random() - 0.5) * n * 0.3);
      this.scene.add(obj);
      this.souls.push({ obj, t: 0 });
    }
  }

  updateSouls(dt) {
    const P = this.player;
    for (let i = this.souls.length - 1; i >= 0; i--) {
      const s = this.souls[i];
      s.t += dt;
      const o = s.obj.position;
      if (s.t < 0.5) o.y += dt * 1.2;
      else {
        const tx = P.x - o.x, ty = P.y + 1 - o.y, tz = P.z - o.z, d = Math.hypot(tx, ty, tz);
        const v = Math.min(d, (6 + s.t * 10) * dt);
        o.x += (tx / (d || 1)) * v; o.y += (ty / (d || 1)) * v; o.z += (tz / (d || 1)) * v;
        if (d < 0.5) {
          this.scene.remove(s.obj); this.souls.splice(i, 1);
          this.gainSoul(); // (the Soul Ring gives more)
          sfx('soul');
          if (this.save.souls >= SUMMON_COST && this.friends.length === 0) this.tipOnce('summon', t('tip.summon', { name: t(this.god.friend.name) }));
        }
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
  }

  /** Wind-ups (foes' and the rival's) last this much longer in Gentle mode. */
  get windK() { return this.gentle ? GENTLE.wind : 1; }

  hurtFriend(f, dmg) {
    f.hp -= dmg;
    if (f.hp <= 0) {
      f.alive = false;
      this.scene.remove(f.obj);
      this.fx.poof(f.x, heightAt(f.x, f.z) + 0.5, f.z, f.d.color, 12, 0.1, 2.5);
      this.friends = this.friends.filter((q) => q !== f);
    }
  }

  // ---------- friends ----------

  updateFriends(dt) {
    const P = this.player;
    for (const f of this.friends) {
      const D = f.d;
      f.cool -= dt; f.t += dt;
      // the nearest foe within reach of the player (the boss too)
      let tg = null, bd = 12;
      for (const e of this.targets()) { const d = Math.hypot(e.x - f.x, e.z - f.z); if (d < bd && Math.hypot(e.x - P.x, e.z - P.z) < 16) { bd = d; tg = e; } }
      let gx, gz, near;
      if (tg) { gx = tg.x; gz = tg.z; near = D.reach + tg.def.r; } else { gx = P.x + Math.sin(P.face + 2.3) * 1.8; gz = P.z + Math.cos(P.face + 2.3) * 1.8; near = 0.4; }
      const dx = gx - f.x, dz = gz - f.z, d = Math.hypot(dx, dz);
      if (d > near) { const sp = D.speed * (tg ? 1 : Math.min(1, d / 2)); f.x += (dx / d) * sp * dt; f.z += (dz / d) * sp * dt; f.face = turnTo(f.face, Math.atan2(dx, dz), dt * 8); }
      else if (tg && f.cool <= 0) {
        f.cool = D.rate; f.strike = 1;
        this.hurt(tg, D.dmg, { x: (dx / (d || 1)) * 1.5, z: (dz / (d || 1)) * 1.5 }, false, { poise: D.id === 'shell' ? 7 : 5 });
        this.fx.poof(tg.x, heightAt(tg.x, tg.z) + 0.6, tg.z, D.color, 5, 0.08, 1.5);
      }
      if (Math.hypot(P.x - f.x, P.z - f.z) > 22) { f.x = P.x + 1; f.z = P.z + 1; } // left behind: catches up
      this.world.collide(f, f.def.r);
      f.obj.position.set(f.x, heightAt(f.x, f.z) + (D.id === 'pup' ? Math.abs(Math.sin(f.t * 10)) * 0.12 : 0), f.z);
      f.obj.rotation.y = f.face;
      f.strike = Math.max(0, (f.strike || 0) - dt * 3);
      const fm = Math.min(1, Math.hypot(f.x - (f.px ?? f.x), f.z - (f.pz ?? f.z)) / (dt * D.speed || 1));
      f.move = (f.move || 0) + (fm - (f.move || 0)) * Math.min(1, dt * 8); f.px = f.x; f.pz = f.z;
      f.obj.userData.anim?.({ t: f.t, move: f.move, wind: -1, strike: f.strike });
    }
  }

  // ---------- shrines, souls, fading ----------

  /** Something to use close by: a shrine (light it; once lit, rest at it). */
  nearUse() {
    const P = this.player;
    if (P.rest) return null;
    for (const s of this.world.shrines) {
      if (Math.hypot(P.x - s.x, P.z - s.z) < 2.4) return s.lit ? { label: t('p.rest'), act: () => this.rest(s) } : { label: t('p.light'), act: () => this.light(s) };
    }
    return this.nearGear() || this.nearPlace(); // gear to take, a shortcut's lever (tree, ladder), a secret
  }

  checkPlaces() {
    const n = this.nearUse();
    if (this.player.rest) this.hud.setPrompt(t('p.restMenu'), this.input.usedPad ? 'B' : 'E'); // (by the fire: the shrine's menu)
    else if (n) this.hud.setPrompt(n.label, this.input.usedPad ? 'B' : 'E');
    else this.hud.setPrompt(this.placeHint() || this.gearHint(), false); // a closed shortcut from the hub's side, the sealed door
    // teaching, once each, before the fight starts: the first foe in sight (the staff, the lock), and the first
    // unaware foe with its back to you, close (the backstab)
    const P = this.player;
    if (!this.save.tips.attack && this.foes.some((e) => e.alive && Math.hypot(e.x - P.x, e.z - P.z) < 16)) { this.tipOnce('attack', t('tip.attack')); this.tipOnce('lock', t('tip.lock')); }
    if (!this.save.tips.backstab && this.foes.some((e) => e.alive && e.state === 'idle' && Math.hypot(e.x - P.x, e.z - P.z) < 9 && (P.x - e.x) * Math.sin(e.face) + (P.z - e.z) * Math.cos(e.face) < 0)) this.tipOnce('backstab', t('tip.backstab'));
    // a riposte or a backstab is open: say so where the shrine prompt goes
    if (!n && !this.player.rest) { const c = this.findCrit(); if (c) this.hud.setPrompt(t(c.kind === 'riposte' ? 'p.riposte' : 'p.backstab'), this.input.usedPad ? 'RB' : '🖱'); }
    // the lock-on marker over the locked foe
    if (P.lock) {
      const v = new THREE.Vector3(P.lock.x, heightAt(P.lock.x, P.lock.z) + (P.lock.boss ? 2.6 : 1.6), P.lock.z).project(this.camera);
      const c = this.renderer.domElement;
      this.hud.setLock(v.z < 1 ? { x: ((v.x + 1) / 2) * c.clientWidth, y: ((1 - v.y) / 2) * c.clientHeight } : null);
    } else this.hud.setLock(null);
  }

  /** Light a shrine: the fire burns, and it is where you come back if you fade (saved). Nothing else changes: the
   * foes stay as they are, and health and flasks are not filled (that is resting, a choice of its own). */
  light(s) {
    this.world.setShrineLit(s.id, true); this.save.lit[s.id] = true;
    this.save.respawn = s.id;
    this.hud.banner(t('banner.kindled'), 'kindled', 2.8);
    this.hud.toast(t('toast.lit'), 4.5);
    sfx('shrine');
    this.fx.poof(s.x, heightAt(s.x, s.z) + 1.2, s.z, 0xffd27a, 14, 0.1, 2.2);
    // the first time: what resting does, plainly
    if (!this.save.tips.rest) { this.save.tips.rest = true; this.hud.tip(t('tip.rest'), 9); this.say(`${t('toast.lit')} ${t('tip.rest')}`); }
    else this.say(t('toast.lit'));
    this.store();
  }

  /** Rest at a lit shrine: sit down by the fire; health, magic and flasks fill, the foes come back (the vale wakes
   * again, friends go home), and it is where you come back (saved). Moving gets you up. */
  rest(s) {
    const P = this.player;
    P.rest = { s, t: 0 };
    P.model.seated = true;
    P.lock = null; P.cast = null; P.atk = null; P.block = false; P.buf = null; P.drink = 0;
    this.save.respawn = s.id;
    P.hp = P.maxHp; P.flasks = this.maxFlasks; P.mana = this.stats.maxMana ?? MAGIC.max; P.stam = this.stats.maxStam ?? STAM.max; // resting is how magic fills up
    sfx('shrine');
    this.fx.poof(s.x, heightAt(s.x, s.z) + 1.4, s.z, 0xffd27a, 18, 0.1, 2.5);
    this.resetVale();
    this.save.rested = (this.save.rested || 0) + 1;
    this.hud.toast(t('toast.rested'), 5);
    if (!this.save.tips.rested) { this.save.tips.rested = true; this.say(`${t('toast.rested')} ${this.levelTip?.() ?? ''}`); } // (and, the first time, what levelling is)
    this.store();
  }

  /** Up from resting (moving, a button, a blow); instant: no getting-up moment (coming back after fading). */
  standUp(instant = false) {
    const P = this.player;
    if (!P) return;
    if (P.rest && !instant) P.getUp = 0.3;
    if (instant) { P.getUp = 0; P.model.sitK = 0; }
    P.rest = null;
    P.model.seated = false;
  }

  fadeOut() {
    const P = this.player;
    this.state = 'fade';
    this.fadeT = 2.6;
    this.save.faded++;
    if (!this.gentle) {
      if (this.save.pile) this.hud.toast(t('toast.lostSouls'), 3);
      this.save.pile = this.save.souls > 0 ? { x: P.x, z: P.z, n: this.save.souls } : null;
      this.save.souls = 0;
    }
    sfx('fade');
    this.input.setMouseLook(false);
    this.hud.menu({ cls: 'fade', text: t(this.gentle ? 'fade.gentle' : 'fade.text'), items: [] });
    this.hud.banner(t('banner.faded'), 'faded', 2.6);
    this.say(`${t('fade.title')}. ${t(this.gentle ? 'fade.gentle' : 'fade.text')}`);
    this.store();
  }

  afterFade() {
    const P = this.player;
    this.hud.menu(null);
    P.hp = P.maxHp; P.flasks = this.maxFlasks; P.mana = this.stats.maxMana ?? MAGIC.max; P.stam = this.stats.maxStam ?? STAM.max; P.roll = 0; P.cast = null; P.atk = null; P.drink = 0; P.inv = 1.5;
    P.down = 0; P.getUp = 0; P.stun = 0; P.block = false; P.buf = null;
    this.standUp(true);
    this.resetVale();
    this.placeAtShrine();
    drone('vale');
    this.state = 'play';
    this.input.setMouseLook(true);
  }

  // ---------- view ----------

  updateCamera(dt) {
    const P = this.player;
    if (P.lock) {
      // look past the player at the locked foe
      const want = Math.atan2(-(P.lock.x - P.x), -(P.lock.z - P.z));
      this.camYaw = turnTo(this.camYaw, want, dt * 5);
    }
    if (this.state === 'title' || this.state === 'god') {
      // the title: a slow look across the vale up at the spire
      this.camYaw = 0.15 * Math.sin(this.time * 0.1);
      this.camPos.set(-9 + Math.sin(this.time * 0.1) * 1.5, 3.6, 31); // beside the landing shrine, so nothing stands in front
      this.camLook.set(SPIRE.x, 30, SPIRE.z);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      this.sun.position.set(SUN_DIR.x * 60, SUN_DIR.y * 60, 20 + SUN_DIR.z * 60);
      this.sun.target.position.set(0, 0, 20);
      return;
    }
    const { f } = this.camBasis();
    // look a little ahead of and above the wizard (over the shoulder), so the way ahead shows
    const head = new THREE.Vector3(P.x + f.x * 1.6, P.y + 1.55, P.z + f.z * 1.6);
    const dist = this.camDist, up = Math.sin(this.camPitch) * dist, back = Math.cos(this.camPitch) * dist;
    const want = new THREE.Vector3(P.x - f.x * back, P.y + 1.3 + up, P.z - f.z * back);
    // keep the camera inside the walkable space: the columns, walls and cliffs stand at its edge, and the camera
    // behind one of them would hide the fight
    let reach = 1;
    for (let i = 1; i <= 12; i++) {
      const s = i / 12, x = P.x + (want.x - P.x) * s, z = P.z + (want.z - P.z) * s;
      if (this.world.camBlocked(x, z)) { reach = Math.max(0.45, (i - 1) / 12); break; }
    }
    // pulled in at the edge: rise instead, so the view stays wide and looks down over the wizard's shoulder
    if (reach < 1) { want.x = P.x + (want.x - P.x) * reach; want.z = P.z + (want.z - P.z) * reach; want.y += (1 - reach) * 2.6; }
    want.y = Math.max(want.y, heightAt(want.x, want.z) + 0.8);
    const k = Math.min(1, dt * 10);
    this.camPos.lerp(want, k);
    this.camLook.lerp(head, k);
    this.camera.position.copy(this.camPos);
    this.camera.lookAt(this.camLook);
    // a shake when a heavy blow lands
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt);
      const k = this.shake * 0.5;
      this.camera.position.x += (Math.random() - 0.5) * k; this.camera.position.y += (Math.random() - 0.5) * k;
    }
    // the sun's shadow follows the player
    this.sun.position.set(P.x + SUN_DIR.x * 60, P.y + SUN_DIR.y * 60, P.z + SUN_DIR.z * 60);
    this.sun.target.position.set(P.x + f.x * 6, P.y, P.z + f.z * 6);
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  render() {
    this.sky.position.copy(this.camera.position);
    this.motes.update(this.lastDt || 0.016, this.camLook);
    const g = this.composer.grade.uniforms;
    g.hurt.value = Math.max(0, g.hurt.value - (this.lastDt || 0.016) * 1.8);
    if (this.gfx === 'high') this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }

  /** Graphics: 'high' or 'low' (saved when chosen in a menu; auto otherwise). */
  setGfx(q, remember = false) {
    this.gfx = q;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, q === 'low' ? 1 : 1.5));
    this.resize();
    this.world.setQuality(q);
    // no bloom and no shadow lift on low: a brighter exposure keeps the vale readable
    this.renderer.toneMappingExposure = q === 'low' ? 1.3 : 1.15;
    if (this.hemi) this.hemi.intensity = q === 'low' ? 2.3 : 1.25;
    this.motes.points.geometry.setDrawRange(0, q === 'low' ? 110 : this.motes.n);
    if (remember) { this.gfxPinned = true; try { localStorage.setItem('soulspire.gfx', q); } catch { /* none */ } }
  }

  /** The first seconds of play: if frames are slow on high, step down once (unless a setting was chosen). */
  watchSpeed(dt) {
    if (this.gfxPinned || this.gfx === 'low' || this.state !== 'play' || this.frameTimes === null) return;
    this.frameTimes.push(dt);
    if (this.frameTimes.length < 120) return;
    const sorted = [...this.frameTimes].sort((a, b) => a - b), med = sorted[60];
    this.frameTimes = null;
    if (med > 0.045) { this.setGfx('low'); this.hud.toast(t('toast.gfxLow'), 4); }
  }
}

Object.assign(Game.prototype, LibraryMixin, CombatMixin, FoesMixin, BossMixin, PlacesMixin, GearMixin, ThirdMixin);
