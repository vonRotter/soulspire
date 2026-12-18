import * as THREE from 'three';
import { Input } from '../core/input.js';
import { t, getLang, setLang } from '../core/i18n.js';
import { sfx, drone, setMuted } from '../core/audio.js';
import { PLAYER_COLORS, toon } from '../core/palette.js';
import { Wizard } from '../core/bean.js';
import { couch, couchProfile, profileKey } from '../couch.js';
import { World, heightAt, pathX, inArena, inWater, outside, SHRINES, shrineSeat, ARENA, STREAM, LIB } from './world.js';
import { LibraryMixin, WISP, LIB_FOES } from './library.js';
import { GODS, SUMMON_COST, MAX_FRIENDS } from './strings.js';
import { makeMossling, makeSpitter, makeWarden, makePup, makeShell, makeSoul, makeSoulPile, setGlow } from './models.js';
import { Fx } from './fx.js';
import { Hud, controlsHtml } from './hud.js';
import { makeSky, makeComposer, Motes, SUN_DIR, FOG } from './look.js';

// Soulspire, milestone 1: the Hollow Vale. A bean wizard walks the vale with the spells of the god they chose,
// turns foes into souls (no gore: they poof into sparkles), calls a friend for 3 souls, rests at shrines and duels
// the rival wizard Morrow in the ring at the end. Fade (lose all health) and you come back at the last shrine; your
// souls wait where you fell. Milestone 2 (library.js): past the ring, the Drowned Library and the rival Quill.

const SAVE_KEY = 'soulspire.v1';
// one Mossling alone to learn on, then pairs, and Thornbulbs with a Mossling in front of them
const FOES = [
  { kind: 'moss', dx: -3, z: -24 },
  { kind: 'moss', dx: 2.5, z: -33 }, { kind: 'moss', dx: -1, z: -35.5 },
  { kind: 'moss', dx: -1.5, z: -54 }, { kind: 'spit', dx: -5, z: -58 },
  { kind: 'spit', dx: 5.2, z: -68 }, { kind: 'moss', dx: 1.5, z: -66 },
  { kind: 'moss', dx: -2.5, z: -78 }, { kind: 'moss', dx: 1.5, z: -80.5 },
  { kind: 'warden', dx: 1, z: -84.5 }, // the Stonewarden in the chapel's broken arch, before the ruins shrine
];
const FOE = {
  moss: { hp: 40, speed: 3.6, aggro: 11, leash: 20, wind: 0.65, reach: 1.75, dmg: 14, rest: 0.8, r: 0.55, make: makeMossling },
  spit: { hp: 30, speed: 0, aggro: 16, leash: 24, wind: 0.9, reach: 16, dmg: 11, rest: 1.8, r: 0.5, make: makeSpitter },
  // the Stonewarden: slow, a long wind-up, a heavy blow; its shield stops bolts from the front
  warden: { hp: 110, speed: 2.5, aggro: 12, leash: 14, wind: 1.05, reach: 2.5, dmg: 26, rest: 1.3, r: 0.75, make: makeWarden, shield: true },
  wisp: WISP, // the Inkwisp (the Drowned Library): it hops
};
const BOSS = { hp: 760, speed: 3.8, r: 0.6 };
const PLAYER = { hp: 100, speed: 5.4, r: 0.4, roll: 0.42, rollSpeed: 10, rollCost: 25, flasks: 3, heal: 38 };

const freshSave = () => ({ god: null, souls: 3, lit: {}, respawn: 'landing', beaten: false, faded: 0, collected: 0, tips: {}, pile: null, voice: true, gentle: false, quill: false });
/** Gentle mode (pause menu or title): softer blows, slower wind-ups, one more flask, and no souls lost on fading. */
const GENTLE = { dmg: 0.6, wind: 1.5, flasks: 1 };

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
    this.scene.add(this.player.model.group);
    this.foes = []; this.friends = []; this.shots = []; this.souls = []; this.pileObj = null;
    this.camYaw = 0; this.camPitch = 0.32; this.camDist = 6.4;
    this.camPos = new THREE.Vector3(0, 6, 10); this.camLook = new THREE.Vector3();
    this.time = 0;
    this.makeBoss();
    this.makeQuill();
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
    try { return { ...freshSave(), ...(JSON.parse(localStorage.getItem(profileKey(SAVE_KEY))) || {}) }; } catch { return freshSave(); }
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
  get maxFlasks() { return PLAYER.flasks + (this.gentle ? GENTLE.flasks : 0); }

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
    this.resetVale();
    this.placeAtShrine();
    this.state = 'play';
    this.input.setMouseLook(true);
    drone('vale');
    if (!this.save.tips.move) this.tipOnce('move', t('tip.move'));
  }

  tipOnce(id, text) {
    if (this.save.tips[id]) return;
    this.save.tips[id] = true;
    this.hud.tip(text, 8);
    this.say(text);
    this.store();
  }

  makePlayer() {
    const model = new Wizard(this.color);
    return { model, x: 0, z: 0, y: 0, face: Math.PI, vx: 0, vz: 0, hp: PLAYER.hp, maxHp: PLAYER.hp, mana: 100, stam: 100, stamWait: 0, flasks: this.maxFlasks,
      roll: 0, rollDir: { x: 0, z: 1 }, inv: 0, stun: 0, cd: [0, 0], wind: null, drink: 0, lock: null, speed: 0, manaToast: 0, rest: null, getUp: 0 };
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
    this.foes = FOES.map((d) => this.makeFoe(d.kind, pathX(d.z) + d.dx, d.z));
    // the library's foes wake once the north gate is open
    if (this.save.beaten) for (const d of LIB_FOES) this.foes.push(this.makeFoe(d.kind, d.x, d.z));
    this.libNear = null; // (re-applied next step)
  }

  makeFoe(kind, x, z, extra = {}) {
    const def = FOE[kind];
    const obj = def.make();
    obj.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    obj.position.set(x, heightAt(x, z), z);
    this.scene.add(obj);
    return { kind, def, obj, x, z, hx: x, hz: z, hp: def.hp, max: def.hp, state: 'idle', t: Math.random() * 2, face: Math.PI * Math.random() * 2, slow: 0, flash: 0, alive: true, push: { x: 0, z: 0 }, ...extra };
  }

  makeBoss() {
    const m = new Wizard(0xb8a9d9, { hat: 0x2b2340, band: 0xd9d4ee, cape: 0x4a2c6b, orb: 0x9cffb0, scale: 1.3, rival: true });
    this.scene.add(m.group);
    this.boss = { model: m, obj: m.group, x: ARENA.x, z: ARENA.z - 6, face: 0, hp: BOSS.hp, max: BOSS.hp, state: 'wait', t: 0, cool: 2, phase: 1, recent: 0, slow: 0, flash: 0, push: { x: 0, z: 0 }, alive: true, boss: true, def: { r: BOSS.r }, dodge: 0, dodgeV: { x: 0, z: 0 } };
    this.bossGlow = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), new THREE.MeshBasicMaterial({ color: 0x9cffb0, transparent: true, opacity: 0, depthWrite: false }));
    this.scene.add(this.bossGlow);
  }

  /** The vale wakes again: foes back home and whole, the duel reset (shrine rest, coming back after fading). */
  resetVale() {
    this.spawnFoes();
    for (const f of this.friends) this.scene.remove(f.obj);
    this.friends = [];
    for (const s of this.shots) this.scene.remove(s.obj);
    this.shots = [];
    this.fx.clear();
    const B = this.boss;
    B.hp = B.max; B.phase = 1; B.state = this.save.beaten ? 'yielded' : 'wait'; B.x = ARENA.x; B.z = ARENA.z - 6; B.face = 0; B.cool = 2; B.minions = false; B.dodge = 0; B.mode = null;
    B.model.kneel = this.save.beaten;
    this.world.setGate(false);
    this.world.setDuel(false);
    this.world.setFogWall(!this.save.beaten);
    this.world.setNorthGate(this.save.beaten, true);
    this.resetQuill();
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
    this.cullLibrary();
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
    this.updateQuill(dt);
    this.updateFriends(dt);
    this.updateShots(dt);
    this.updateSouls(dt);
    this.world.update(dt);
    this.fx.update(dt);
    this.updateCamera(dt);
    this.hud.update(dt, this);
    this.checkPlaces();
    this.libraryNotes();
  }

  /** The world keeps breathing behind menus and dialogs (no fighting). */
  idleWorld(dt) {
    this.world.update(dt);
    this.fx.update(dt);
    this.player.model.update(dt, 0);
    this.boss.model.update(dt, 0);
    this.quill.model.update(dt, 0);
    this.updateCamera(dt);
    if (this.state !== 'title' && this.state !== 'god') this.hud.update(dt, this);
  }

  /** Tests: run the game for s seconds without drawing. */
  simulate(s, dt = 1 / 30) { for (let k = 0; k < s / dt; k++) this.step(dt); }

  camBasis() {
    const f = { x: -Math.sin(this.camYaw), z: -Math.cos(this.camYaw) };
    return { f, r: { x: Math.cos(this.camYaw), z: -Math.sin(this.camYaw) } };
  }

  updatePlayer(dt) {
    const P = this.player, I = this.input, g = this.god;
    // camera turn (mouse / right stick), except while locked on (the lock steers it)
    if (!P.lock) this.camYaw -= I.look.x;
    this.camPitch = Math.min(0.95, Math.max(0.12, this.camPitch + I.look.y));
    const { f, r } = this.camBasis();
    let mx = r.x * I.move.x + f.x * I.move.y, mz = r.z * I.move.x + f.z * I.move.y;
    const ml = Math.hypot(mx, mz);
    P.stun = Math.max(0, P.stun - dt);
    P.inv = Math.max(0, P.inv - dt);
    P.cd = P.cd.map((c) => Math.max(0, c - dt));
    P.mana = Math.min(100, P.mana + 11 * dt);
    P.stamWait -= dt;
    if (P.stamWait <= 0) P.stam = Math.min(100, P.stam + 34 * dt);
    P.manaToast -= dt;
    if (P.lock && (!P.lock.alive || Math.hypot(P.lock.x - P.x, P.lock.z - P.z) > 24 || (P.lock.boss && P.lock.state === 'yielded'))) P.lock = null;
    if (I.pressed('lock')) this.toggleLock();
    // a roll: quick, through attacks (the middle of it), costs stamina
    if (P.roll > 0) {
      P.roll -= dt;
      if (P.roll <= 0) this.fx.poof(P.x, P.y + 0.1, P.z, 0xb8a88a, 7, 0.1, 1.6); // landing: a puff of dust
      const k = P.roll / PLAYER.roll;
      const wade = inWater(P.x, P.z) ? 0.8 : 1;
      P.x += P.rollDir.x * PLAYER.rollSpeed * (0.4 + k) * wade * dt;
      P.z += P.rollDir.z * PLAYER.rollSpeed * (0.4 + k) * wade * dt;
    } else if (P.rest) {
      // resting by the fire: sit down at the seat facing it; moving (or any button) gets you up again
      P.rest.t += dt;
      const seat = shrineSeat(P.rest.s), k = Math.min(1, dt * 5);
      P.x += (seat.x - P.x) * k; P.z += (seat.z - P.z) * k; P.vx = P.vz = 0;
      P.face = turnTo(P.face, seat.face, dt * 8);
      this.camYaw = turnTo(this.camYaw, seat.face + Math.PI + 0.75, dt * 1.5); // round to the side: you, and the fire
      const act = ['dodge', 'cast1', 'cast2', 'summon', 'flask', 'lock', 'use'].some((b) => I.pressed(b));
      if (P.rest.t > 0.6 && (ml > 0.3 || act)) this.standUp();
    } else if (P.stun <= 0 && P.getUp > 0) {
      P.getUp -= dt; // getting up off the ground: a moment before you walk
    } else if (P.stun <= 0) {
      if (I.pressed('dodge') && !P.wind && !P.drink) {
        if (P.stam >= 8) {
          const d = ml > 0.1 ? { x: mx / ml, z: mz / ml } : { x: -Math.sin(P.face), z: -Math.cos(P.face) };
          P.rollDir = d; P.roll = PLAYER.roll; P.inv = Math.max(P.inv, 0.32);
          P.stam -= PLAYER.rollCost; P.stamWait = 0.6;
          if (ml > 0.1) P.face = Math.atan2(d.x, d.z);
          P.model.roll(PLAYER.roll, ml <= 0.1); // no direction: a roll backwards, away from what is in front
          this.fx.poof(P.x, P.y + 0.1, P.z, 0xb8a88a, 6, 0.1, 1.4);
          sfx('dodge');
        }
      }
      const slowK = (P.wind ? 0.25 : P.drink ? 0.45 : 1) * (inWater(P.x, P.z) ? 0.62 : 1); // wading is slow
      const sp = PLAYER.speed * slowK;
      P.vx = mx * sp; P.vz = mz * sp;
      P.x += P.vx * dt; P.z += P.vz * dt;
      if (P.lock) P.face = Math.atan2(P.lock.x - P.x, P.lock.z - P.z);
      else if (ml > 0.1) P.face = turnTo(P.face, Math.atan2(mx, mz), dt * 12);
      // spells and the friend (X near a shrine or souls is "use", not a spell)
      const near = this.nearUse();
      if (I.pressed('use') && near) near.act();
      else if (!P.wind && !P.drink) {
        if (I.held('cast1') && !(near && I.usedPad)) this.cast(0);
        else if (I.held('cast2')) this.cast(1);
        else if (I.pressed('summon')) this.summon();
        else if (I.pressed('flask')) this.drinkFlask();
      }
    }
    // a spell's wind-up (Flame Ring, Tide Wave): it goes off at the end
    if (P.wind) { P.wind.t -= dt; if (P.wind.t <= 0) { const w = P.wind; P.wind = null; this.release(w.spell); } }
    if (P.drink) { P.drink -= dt; if (P.drink <= 0) { P.drink = 0; P.hp = Math.min(P.maxHp, P.hp + PLAYER.heal); this.fx.poof(P.x, P.y + 1, P.z, 0xffe08a, 12, 0.1, 2); sfx('soul'); } }
    this.world.collide(P, PLAYER.r);
    P.y = heightAt(P.x, P.z);
    // rolling, the ball is as long as you are tall: it rides over the ground just ahead and behind, not into a slope
    if (P.roll > 0) for (const o of [-0.55, 0.55]) P.y = Math.max(P.y, heightAt(P.x + P.rollDir.x * o, P.z + P.rollDir.z * o));
    if (Math.abs(P.z - STREAM.z) < STREAM.w) P.y = Math.max(P.y, -0.2);
    P.speed = P.roll > 0 ? 0 : Math.hypot(P.vx, P.vz);
    const M = P.model;
    M.group.position.set(P.x, P.y, P.z);
    M.group.rotation.y = P.face;
    // ripples round your legs as you wade
    this.rippleT = (this.rippleT || 0) - dt;
    if (P.speed > 0.5 && this.rippleT <= 0 && inWater(P.x, P.z)) { this.fx.ring(P.x, LIB.water - 0.05, P.z, 0.8, 0xbfe6f0, 0.55); this.rippleT = 0.3; }
    M.drinkT = P.drink; // the flask goes to the face (and away again if a hit stops the drink)
    M.update(dt, P.speed);
    if (P.hp < 60 && P.flasks > 0) this.tipOnce('flask', t('tip.flask'));
  }

  toggleLock() {
    const P = this.player;
    if (P.lock) { P.lock = null; return; }
    const { f } = this.camBasis();
    let best = null, bs = Infinity;
    for (const e of this.targets()) {
      const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz);
      if (d > 20) continue;
      const ang = Math.acos(Math.max(-1, Math.min(1, (dx * f.x + dz * f.z) / (d || 1))));
      const s = d + ang * 8;
      if (s < bs) { bs = s; best = e; }
    }
    P.lock = best;
    if (best) sfx('select');
  }

  /** Foes you can fight now (and the boss, when the duel is on). */
  targets() {
    const list = this.foes.filter((f) => f.alive);
    if (this.boss.state === 'duel') list.push(this.boss);
    if (this.quill.state === 'duel') list.push(this.quill);
    return list;
  }

  /** Where a spell aims: the locked foe, else a foe close to straight ahead (a little help), else straight ahead. */
  aim() {
    const P = this.player;
    if (P.lock) return { x: P.lock.x - P.x, z: P.lock.z - P.z, target: P.lock };
    const fx = Math.sin(P.face), fz = Math.cos(P.face);
    let best = null, bd = Infinity;
    for (const e of this.targets()) {
      const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz);
      if (d > 22) continue;
      const cos = (dx * fx + dz * fz) / (d || 1);
      if (cos > Math.cos(0.45) && d < bd) { bd = d; best = e; }
    }
    return best ? { x: best.x - P.x, z: best.z - P.z, target: best } : { x: fx, z: fz, target: null };
  }

  cast(i) {
    const P = this.player, sp = this.god.spells[i];
    if (P.cd[i] > 0) return;
    if (P.mana < sp.mana) { if (P.manaToast <= 0) { this.hud.toast(t('toast.noMana'), 1.4); P.manaToast = 2; } return; }
    P.mana -= sp.mana;
    P.cd[i] = sp.cd;
    this.lastSpell = sp; // (Quill reads it)
    P.model.cast();
    const a = this.aim(), l = Math.hypot(a.x, a.z) || 1;
    P.face = Math.atan2(a.x, a.z);
    if (sp.kind === 'bolt') {
      this.shoot({ from: 'player', x: P.x + (a.x / l) * 0.7, z: P.z + (a.z / l) * 0.7, y: P.y + 1.1, vx: (a.x / l) * sp.speed, vz: (a.z / l) * sp.speed, dmg: sp.dmg, r: sp.r, color: sp.color, slow: sp.slow || 0, life: 1.3, home: a.target });
      sfx(sp.id === 'ember' ? 'ember' : 'bubble');
    } else {
      P.wind = { t: sp.wind, spell: sp };
    }
    if (i === 0 && !this.save.tips.lock) setTimeout(() => this.tipOnce('lock', t('tip.lock')), 2500);
  }

  /** Flame Ring / Tide Wave go off. */
  release(sp) {
    const P = this.player;
    if (sp.kind === 'ring') {
      this.fx.ring(P.x, P.y, P.z, sp.radius, sp.color, 0.4);
      sfx('ring');
      for (const e of this.targets()) {
        const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz);
        if (d < sp.radius + e.def.r) this.hurt(e, sp.dmg, { x: dx / (d || 1) * sp.push, z: dz / (d || 1) * sp.push }, true);
      }
    } else {
      const a = this.aim(), yaw = Math.atan2(a.x, a.z);
      P.face = yaw;
      this.fx.wave(P.x, P.y, P.z, yaw, sp.radius, sp.cone, sp.color);
      sfx('wave');
      for (const e of this.targets()) {
        const dx = e.x - P.x, dz = e.z - P.z, d = Math.hypot(dx, dz);
        const da = Math.abs(angDiff(Math.atan2(dx, dz), yaw));
        if (d < sp.radius + e.def.r && da < sp.cone + 0.15) this.hurt(e, sp.dmg, { x: dx / (d || 1) * sp.push, z: dz / (d || 1) * sp.push }, true);
      }
      // the wave also knocks the boss's seeds and bolts away
      for (const s of this.shots) if (s.from !== 'player' && Math.hypot(s.x - P.x, s.z - P.z) < sp.radius) s.life = 0;
    }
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

  drinkFlask() {
    const P = this.player;
    if (P.flasks <= 0) { this.hud.toast(t('toast.noFlask')); return; }
    if (P.hp >= P.maxHp) return;
    P.flasks--; P.drink = 1.05;
  }

  shoot(s) {
    const obj = new THREE.Mesh(new THREE.SphereGeometry(s.r, 10, 8), toon(s.color, { emissive: s.color }));
    obj.position.set(s.x, s.y, s.z);
    this.scene.add(obj);
    this.shots.push({ ...s, obj });
  }

  /** Damage a foe, the boss, a friend or the player. push: a shove; big: it breaks a wind-up. */
  hurt(e, dmg, push = null, big = false) {
    if (!e.alive) return;
    e.hp -= dmg;
    e.flash = 0.12;
    if (push) { e.push.x += push.x; e.push.z += push.z; }
    sfx('hit');
    if (big || e.boss) { this.hitStop = Math.max(this.hitStop, big ? 0.07 : 0.035); this.shake = Math.max(this.shake, big ? 0.18 : 0.08); }
    if (e.boss) {
      e.recent += dmg;
      if (e.hp <= 0) (e === this.quill ? this.quillYields() : this.bossYields());
      return;
    }
    if (big && e.def.shield) e.guardOff = 3; // the burst knocks the shield aside (the warden's pose shows it)
    if (big && e.state === 'wind' && !e.def.shield) { e.state = 'rest'; e.t = 0.6; setGlow(e.obj, 0); }
    if (e.state === 'idle' || e.state === 'home') e.state = 'chase';
    if (e.hp <= 0) this.foeDown(e);
  }

  foeDown(e) {
    e.alive = false;
    this.scene.remove(e.obj);
    this.fx.poof(e.x, heightAt(e.x, e.z) + 0.7, e.z, e.kind === 'moss' ? 0x8ac926 : e.kind === 'wisp' ? 0xb8a8ff : 0xc06ad8, 14, 0.12, 3);
    sfx('poof');
    if (this.player.lock === e) this.player.lock = null;
    if (!e.minion) this.releaseSoul(e.x, e.z, 1);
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
          this.save.souls++; this.save.collected++;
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

  updateShots(dt) {
    const P = this.player, list = this.shots;
    for (let i = list.length - 1; i >= 0; i--) {
      if (this.shots !== list) return; // the duel ended mid-loop (the rival yielded and the bolts were cleared)
      const s = list[i];
      // the player's bolts curve gently towards their target
      if (s.home?.alive && s.from === 'player') {
        const dx = s.home.x - s.x, dz = s.home.z - s.z, d = Math.hypot(dx, dz) || 1, sp = Math.hypot(s.vx, s.vz);
        s.vx += ((dx / d) * sp - s.vx) * Math.min(1, dt * 1.6); s.vz += ((dz / d) * sp - s.vz) * Math.min(1, dt * 1.6);
      }
      s.x += s.vx * dt; s.z += s.vz * dt; s.life -= dt;
      s.obj.position.set(s.x, s.y, s.z);
      let hit = false;
      if (s.from === 'player') {
        // the rival sometimes sidesteps a bolt he sees coming (shoot when he is busy casting)
        for (const B of [this.boss, this.quill]) if (B.state === 'duel' && B.mode === 'duel' && !s.seen && Math.hypot(B.x - s.x, B.z - s.z) < 5) {
          s.seen = true;
          if (Math.random() < 0.3 && B.dodge <= 0) { const k = Math.random() < 0.5 ? 1 : -1, l = Math.hypot(s.vx, s.vz) || 1; B.dodge = 0.28; B.dodgeV = { x: (-s.vz / l) * k * 10, z: (s.vx / l) * k * 10 }; }
        }
        for (const e of this.targets()) if (Math.hypot(e.x - s.x, e.z - s.z) < e.def.r + s.r + 0.2) {
          if (e.def.shield && !(e.guardOff > 0) && this.facesShot(e, s)) {
            // the shield: a spark and a clang, no harm
            this.fx.poof(s.x, s.y, s.z, 0xfff0c0, 8, 0.06, 3); sfx('block'); hit = true; break;
          }
          this.hurt(e, s.dmg, { x: s.vx * 0.05, z: s.vz * 0.05 });
          if (s.slow) e.slow = s.slow;
          hit = true; break;
        }
      } else {
        const hitsP = Math.hypot(P.x - s.x, P.z - s.z) < PLAYER.r + s.r + 0.15;
        if (hitsP) { this.hurtPlayer(s.dmg, { x: s.vx * 0.04, z: s.vz * 0.04 }); hit = true; }
        else for (const f of this.friends) if (Math.hypot(f.x - s.x, f.z - s.z) < f.def.r + s.r) { this.hurtFriend(f, s.dmg); hit = true; break; }
      }
      if (heightAt(s.x, s.z) > s.y) hit = true; // into a slope
      if (hit || s.life <= 0) {
        if (hit) this.fx.poof(s.x, s.y, s.z, s.color, 6, 0.08, 2);
        this.scene.remove(s.obj); s.obj.geometry.dispose();
        list.splice(i, 1);
      }
    }
  }

  /** Is the shot coming at the foe's front (where its shield is)? */
  facesShot(e, s) {
    const fx = Math.sin(e.face), fz = Math.cos(e.face), dx = s.x - s.vx * 0.05 - e.x, dz = s.z - s.vz * 0.05 - e.z, d = Math.hypot(dx, dz) || 1;
    return (dx * fx + dz * fz) / d > 0.35;
  }

  hurtPlayer(dmg, push) {
    const P = this.player;
    if (P.inv > 0 || this.state !== 'play') return;
    this.standUp(true);
    if (this.gentle) dmg = Math.round(dmg * GENTLE.dmg);
    P.hp -= dmg;
    this.hits = (this.hits || 0) + 1; // tests: how often the wizard was hit
    this.composer.grade.uniforms.hurt.value = 1;
    this.shake = Math.max(this.shake, 0.22 + dmg / 80);
    this.hitStop = 0.06;
    P.inv = 0.55; P.stun = 0.22; P.wind = null; P.drink = 0;
    if (push) { P.x += push.x; P.z += push.z; }
    P.model.hurt();
    sfx('hurt');
    if (P.hp <= 0) this.fadeOut();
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

  // ---------- foes ----------

  /** Who a foe goes for: a Shellguard close by draws them, else the nearer of the player and a friend. */
  foeTarget(e) {
    const P = this.player;
    let best = { x: P.x, z: P.z, who: P, d: Math.hypot(P.x - e.x, P.z - e.z) };
    for (const f of this.friends) {
      const d = Math.hypot(f.x - e.x, f.z - e.z);
      if (f.d.taunt && d < f.d.taunt) return { x: f.x, z: f.z, who: f, d };
      if (d < best.d - 1) best = { x: f.x, z: f.z, who: f, d };
    }
    return best;
  }

  updateFoes(dt) {
    const P = this.player;
    for (const e of this.foes) {
      if (!e.alive) continue;
      const D = e.def;
      e.t -= dt; e.slow = Math.max(0, e.slow - dt);
      const slowK = e.slow > 0 ? 0.55 : 1;
      const tg = this.foeTarget(e);
      const distP = Math.hypot(P.x - e.x, P.z - e.z), fromHome = Math.hypot(e.x - e.hx, e.z - e.hz);
      if (D.blink) this.updateWisp(e, dt, tg, distP);
      else if (e.state === 'idle') {
        if (distP < D.aggro || tg.d < D.aggro) e.state = 'chase';
      } else if (e.state === 'chase') {
        if (fromHome > D.leash && distP > 8) e.state = 'home';
        else if (tg.d < D.reach + (e.kind === 'moss' ? 0.2 : 0) && e.t <= 0) {
          e.state = 'wind'; e.wind = e.t = D.wind * this.windK; e.aimAt = tg; sfx('warn');
          if (!this.save.tips.dodge) { this.tipOnce('dodge', `${t('tip.watch')} ${t('tip.dodge')}`); }
        } else if (D.speed > 0) {
          const dx = tg.x - e.x, dz = tg.z - e.z, d = Math.hypot(dx, dz) || 1, wade = inWater(e.x, e.z) ? 0.7 : 1;
          e.x += (dx / d) * D.speed * slowK * wade * dt; e.z += (dz / d) * D.speed * slowK * wade * dt;
        }
        e.face = turnTo(e.face, Math.atan2(tg.x - e.x, tg.z - e.z), dt * 6);
      } else if (e.state === 'home') {
        const dx = e.hx - e.x, dz = e.hz - e.z, d = Math.hypot(dx, dz);
        if (d < 0.5) { e.state = 'idle'; e.hp = e.max; } else { e.x += (dx / d) * D.speed * dt; e.z += (dz / d) * D.speed * dt; e.face = Math.atan2(dx, dz); }
        if (distP < D.aggro * 0.6) e.state = 'chase';
      } else if (e.state === 'wind') {
        const k = 1 - e.t / e.wind;
        setGlow(e.obj, k); // (the club or maul goes up, the bulb pulls back: the model's pose, below)
        e.face = turnTo(e.face, Math.atan2(tg.x - e.x, tg.z - e.z), dt * (e.kind === 'moss' ? 2.5 : 5));
        if (e.t <= 0) this.foeAttack(e, tg);
      } else if (e.state === 'rest') {
        if (e.t <= 0) e.state = 'chase';
      }
      if (e.def.shield) {
        e.guardOff = Math.max(0, (e.guardOff || 0) - dt);
        if (e.state === 'chase' && distP < 15) this.tipOnce('warden', t('tip.warden'));
      }
      // shoves (spells) and keeping apart
      e.x += e.push.x * dt; e.z += e.push.z * dt;
      const k = Math.max(0, 1 - dt * 6); e.push.x *= k; e.push.z *= k;
      for (const o of this.foes) if (o !== e && o.alive) { const dx = e.x - o.x, dz = e.z - o.z, d = Math.hypot(dx, dz); if (d < 1.1 && d > 0.01) { e.x += (dx / d) * (1.1 - d) * 0.5; e.z += (dz / d) * (1.1 - d) * 0.5; } }
      this.world.collide(e, D.r);
      e.flash -= dt;
      if (e.state !== 'wind') setGlow(e.obj, e.flash > 0 ? 0.9 : 0, e.flash > 0 ? 0xffffff : 0xfff0a0);
      e.obj.position.set(e.x, heightAt(e.x, e.z), e.z);
      e.obj.rotation.y = e.face;
      // the pose: walking, the wind-up, the blow just struck, the warden's guard
      e.strike = Math.max(0, (e.strike || 0) - dt * 2.2);
      const moving = D.speed > 0 && (e.state === 'chase' || e.state === 'home') ? 1 : 0;
      e.move = (e.move || 0) + (moving - (e.move || 0)) * Math.min(1, dt * 8);
      e.obj.userData.anim?.({ t: this.time + e.hx, move: e.move, wind: e.state === 'wind' ? 1 - e.t / e.wind : -1, strike: e.strike, guardOff: e.guardOff, fade: e.fade || 0 });
    }
  }

  foeAttack(e, tg) {
    const D = e.def;
    setGlow(e.obj, 0);
    if (e.kind === 'moss' || e.kind === 'warden') {
      e.strike = 1;
      // a lunge and a blow in front: whoever is in the arc gets hit
      const fx = Math.sin(e.face), fz = Math.cos(e.face);
      const lunge = e.kind === 'moss' ? 0.9 : 0.5;
      e.x += fx * lunge; e.z += fz * lunge;
      if (e.kind === 'warden') { this.shake = Math.max(this.shake, 0.25); sfx('boom'); this.fx.ring(e.x + fx * 1.6, heightAt(e.x, e.z), e.z + fz * 1.6, 2.2, 0xd8c8a8, 0.35); }
      this.fx.ring(e.x + fx * 0.9, heightAt(e.x, e.z), e.z + fz * 0.9, 1.1, 0xfff0a0, 0.25);
      const P = this.player;
      const hit = (x, z) => { const dx = x - e.x, dz = z - e.z, d = Math.hypot(dx, dz); return d < D.reach + 0.3 && (dx * fx + dz * fz) / (d || 1) > 0.3; };
      if (hit(P.x, P.z)) this.hurtPlayer(D.dmg, { x: fx * 0.8, z: fz * 0.8 });
      for (const f of [...this.friends]) if (hit(f.x, f.z)) this.hurtFriend(f, D.dmg);
      // a Mossling sometimes swings again straight away (it glows again first)
      if (e.kind === 'moss' && !e.combo && Math.random() < 0.45) { e.combo = true; e.state = 'wind'; e.wind = e.t = 0.4 * this.windK; e.aimAt = tg; sfx('warn'); return; }
      e.combo = false;
    } else {
      e.strike = 1;
      // a little ahead of a walking target
      const lead = (Math.hypot(tg.x - e.x, tg.z - e.z) / (D.shot || 13)) * 0.5, mv = tg.who === this.player ? this.player : { vx: 0, vz: 0 };
      const dx = tg.x + mv.vx * lead - e.x, dz = tg.z + mv.vz * lead - e.z, d = Math.hypot(dx, dz) || 1, y = heightAt(e.x, e.z) + 1.0;
      const v = D.shot || 13, life = 23 / v; // (Inkwisps' ink is slower: it flies as far)
      this.shoot({ from: 'foe', x: e.x + (dx / d) * 0.5, z: e.z + (dz / d) * 0.5, y, vx: (dx / d) * v, vz: (dz / d) * v, dmg: D.dmg, r: D.blink ? 0.26 : 0.2, color: D.color || 0xffb050, life });
      sfx('bubble');
    }
    e.state = 'rest'; e.t = D.rest;
  }

  // ---------- the duel ----------

  updateBoss(dt) {
    const B = this.boss, P = this.player;
    B.t -= dt; B.cool -= dt; B.recent = Math.max(0, B.recent - dt * 12); B.flash -= dt;
    // the duel starts when you walk into the ring
    if (B.state === 'wait' && inArena(P.x, P.z) && Math.hypot(P.x - ARENA.x, P.z - ARENA.z) < ARENA.r - 2) {
      B.state = 'intro';
      this.world.setGate(true);
      this.world.setDuel(true);
      sfx('gate');
      drone('duel');
      this.dialog(t('boss.name'), [t('boss.intro1'), t('boss.intro2')], () => { B.state = 'duel'; B.mode = 'duel'; B.cool = 1.2; P.lock = B; });
    }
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
          const pick = r < (p2 ? 0.4 : 0.45) ? 'volley' : r < (p2 ? 0.7 : 0.75) ? 'slam' : 'charge';
          B.mode = pick; B.wind = B.t = (pick === 'volley' ? 0.9 : pick === 'slam' ? 0.35 : 0.85) * this.windK;
          sfx('warn');
          if (pick === 'charge') {
            // a strip on the ground shows where he will rush: step out of it (or roll through as he comes)
            const yaw = Math.atan2(dx, dz), len = Math.min(16, d + 4);
            B.chargeYaw = yaw;
            this.bossGlow.material.color.setHex(0xff8070);
            this.fx.warnLine(B.x, heightAt(B.x, B.z), B.z, yaw, len, 2.2, B.wind, () => {
              if (this.state !== 'play' || B.state !== 'duel') return;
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
      } else if (B.mode === 'slam') {
        if (B.t <= 0) {
          B.model.cast();
          const spots = [[P.x, P.z]];
          if (B.phase === 2) for (const a of [0, 2.1, 4.2]) spots.push([P.x + Math.cos(a + this.time) * 3.2, P.z + Math.sin(a + this.time) * 3.2]);
          for (const [x, z] of spots) {
            this.fx.warn(x, heightAt(x, z), z, 2.4, 1.25 * this.windK, () => {
              if (this.state !== 'play' || B.state !== 'duel') return;
              this.fx.ring(x, heightAt(x, z), z, 2.6, 0x9cffb0, 0.35);
              sfx('boom');
              this.shake = Math.max(this.shake, 0.15);
              if (Math.hypot(this.player.x - x, this.player.z - z) < 2.4 + PLAYER.r) this.hurtPlayer(22, null);
              for (const f of [...this.friends]) if (Math.hypot(f.x - x, f.z - z) < 2.6) this.hurtFriend(f, 22);
            });
          }
          B.mode = 'duel'; B.cool = B.phase === 2 ? 1.8 : 2.8;
        }
      } else if (B.mode === 'charge') {
        this.bossGlow.material.opacity = 0.8 * Math.min(1, 1 - B.t / B.wind);
      } else if (B.mode === 'dash') {
        // the rush: fast along the strip; touching him hurts
        const vx = Math.sin(B.chargeYaw) * 24, vz = Math.cos(B.chargeYaw) * 24;
        B.x += vx * dt; B.z += vz * dt;
        if (Math.hypot(P.x - B.x, P.z - B.z) < 1.3) this.hurtPlayer(22, { x: Math.sin(B.chargeYaw) * 1.5, z: Math.cos(B.chargeYaw) * 1.5 });
        for (const f of [...this.friends]) if (Math.hypot(f.x - B.x, f.z - B.z) < 1.4) this.hurtFriend(f, 22);
        if (B.t <= 0) { B.mode = 'duel'; B.cool = B.phase === 2 ? 1.4 : 1.9; this.bossGlow.material.opacity = 0; this.bossGlow.material.color.setHex(0x9cffb0); this.shake = Math.max(this.shake, 0.12); }
      }
      B.x += B.push.x * dt * 0.3; B.z += B.push.z * dt * 0.3;
      const k = Math.max(0, 1 - dt * 6); B.push.x *= k; B.push.z *= k;
      const ad = Math.hypot(B.x - ARENA.x, B.z - ARENA.z);
      if (ad > ARENA.r - 1.5) { B.x = ARENA.x + ((B.x - ARENA.x) / ad) * (ARENA.r - 1.5); B.z = ARENA.z + ((B.z - ARENA.z) / ad) * (ARENA.r - 1.5); }
      B.face = Math.atan2(dx, dz);
      B.slow = Math.max(0, B.slow - dt);
    }
    const y = heightAt(B.x, B.z);
    B.obj.position.set(B.x, y, B.z);
    B.obj.rotation.y = B.face;
    B.model.update(dt, B.state === 'duel' && B.mode === 'duel' ? 2.5 : 0);
    if (B.flash > 0) B.model.hurt();
    this.bossGlow.position.set(B.x, y + 2.2, B.z);
    if (B.state !== 'duel') this.bossGlow.material.opacity = 0;
  }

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
    B.mode = 'duel'; B.cool = 1.0;
  }

  bossYields() {
    const B = this.boss;
    B.state = 'yielded'; B.mode = null; B.hp = 0;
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
      this.world.setGate(false);
      this.world.setNorthGate(true); // the bars rise: the Drowned Library is open
      for (const d of LIB_FOES) this.foes.push(this.makeFoe(d.kind, d.x, d.z));
      this.libNear = null;
      this.world.setDuel(false);
      this.world.setFogWall(false);
      drone('vale');
      this.store();
      this.state = 'win';
      this.input.setMouseLook(false);
      this.hud.menu({ cls: 'win', title: t('win.title'), text: `${t('win.text')}<br><br>${t('win.stats', { s: this.save.collected, f: this.save.faded })}`,
        items: [{ label: t('win.ok'), cls: 'primary', act: () => this.resume() }, ...(couch?.back ? [{ label: t('pause.back'), act: () => this.backToIsland() }] : [])] });
      this.say(`${t('win.title')} ${t('win.text')}`);
    });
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
        this.hurt(tg, D.dmg, { x: (dx / (d || 1)) * 1.5, z: (dz / (d || 1)) * 1.5 });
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
    return null;
  }

  checkPlaces() {
    const n = this.nearUse();
    if (this.player.rest) this.hud.setPrompt(t('p.resting'), false);
    else this.hud.setPrompt(n ? n.label : '');
    // the first foe in sight: how to cast
    const P = this.player;
    if (!this.save.tips.cast && this.foes.some((e) => e.alive && Math.hypot(e.x - P.x, e.z - P.z) < 15)) {
      this.tipOnce('cast', `${t('tip.cast', { sp: t(this.god.spells[0].name) })} ${t('tip.cast2', { sp: t(this.god.spells[1].name) })}`);
    }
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
    P.lock = null; P.wind = null; P.drink = 0;
    this.save.respawn = s.id;
    P.hp = P.maxHp; P.flasks = this.maxFlasks; P.mana = 100; P.stam = 100;
    sfx('shrine');
    this.fx.poof(s.x, heightAt(s.x, s.z) + 1.4, s.z, 0xffd27a, 18, 0.1, 2.5);
    this.resetVale();
    this.save.rested = (this.save.rested || 0) + 1;
    this.hud.toast(t('toast.rested'), 5);
    if (!this.save.tips.rested) { this.save.tips.rested = true; this.say(t('toast.rested')); }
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
    P.hp = P.maxHp; P.flasks = this.maxFlasks; P.mana = 100; P.stam = 100; P.roll = 0; P.wind = null; P.drink = 0; P.inv = 1.5;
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
      // the title: a slow look up the vale towards the spire
      this.camYaw = 0.15 * Math.sin(this.time * 0.1);
      this.camPos.set(Math.sin(this.time * 0.1) * 1.5, 3.6, -9); // past the landing shrine, so nothing stands in front
      this.camLook.set(0, 15, -60);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camLook);
      this.sun.position.set(SUN_DIR.x * 60, SUN_DIR.y * 60, -20 + SUN_DIR.z * 60);
      this.sun.target.position.set(0, 0, -20);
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

function angDiff(a, b) { let d = a - b; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return d; }
function turnTo(a, b, k) { return a + angDiff(b, a) * Math.min(1, k); }

Object.assign(Game.prototype, LibraryMixin);
