import { quiet, speak, voiceState } from '../core/voice.js';
import * as THREE from 'three';
import { Input } from '../core/input.js';
import { t, getLang, setLang } from '../core/i18n.js';
import { sfx, talk, hush } from '../core/audio.js';
import { PLAYER_COLORS, toon } from '../core/palette.js';
import { Wizard } from '../core/bean.js';
import { couch, couchProfile, profileKey } from '../couch.js';
import { inTower, stairWay } from './towermap.js';
import { World, heightAt, SHRINES, shrineSeat } from './world.js';
import { CameraMixin } from './camera.js';
import { PracticeMixin } from './practice.js';
import { LibraryMixin } from './library.js';
import { SPIRE } from './layout.js';
import { PlacesMixin, migrateSave, WORLD_VERSION } from './places.js';
import { GODS } from './strings.js';
import './strings-spire.js';
import { makeSoulPile } from './models.js';
import { ArmyMixin, costOf } from './army.js';
import { SacrificeMixin, wellStart } from './sacrifice.js';
import { CombatMixin, PLAYER, MAGIC, STAM, GENTLE, turnTo } from './combat.js';
import { FoesMixin } from './foes.js';
import { BossMixin } from './bosses.js';
import { GearMixin } from './gear.js';
import { ThirdMixin } from './rival3.js';
import { IslandMixin } from './island.js';
import { SpireMixin, freshSpire } from './spire.js';
import { KeeperMixin } from './keeper.js';
import { SoundMixin } from './soundscape.js';
import { LessonsMixin } from './lessons.js';
import { EndingMixin } from './ending.js';
import { NightMixin } from './night.js';
import { BeastMixin } from './beasts.js';
import { Fx } from './fx.js';
import { Hud, controlsHtml } from './hud.js';
import { makeSky, makeComposer, Motes, SUN_DIR, FOG } from './look.js';

// Soulspire, milestone 1: the Hollow Vale. A bean wizard walks the vale with the spells of the god they chose,
// turns foes into souls (no gore: they poof into sparkles), rests at shrines and duels the rival wizard Morrow in the
// ring at the end. Fade (lose all health) and you come back at the last shrine; your souls wait where you fell.
// Milestone 2 (library.js): past the ring, the Drowned Library and the rival Quill. The rework's army (army.js: up to
// six creatures called with souls and magic, given orders) and its wells, altars, seals and ending (sacrifice.js).
// The rework's combat (phase 1a) lives in combat.js (the wizard: stamina, staff, guard, spells, lock-on), foes.js (the
// foes' moves, awareness and poise) and bosses.js (Morrow's duel, and both rivals up close).

const SAVE_KEY = 'soulspire.v1';
// the foes stand in camps (layout.js): a few that belong together in a spot that suits them, in every region (face:
// optional, which way one stands guard; else at random)
// (the army and Sacrifice, phase 2a: army (the kinds you lead), pick (the kind the button calls), order, wells (who
// holds each: 'me' or a rival), altars (each rival: 'yielded' or 'banished'), seals, loose (souls on the ground), called)
// who speaks: a name's text key -> [the voice in core/talk.js, an echo of them?]
const WHO = {
  'boss.name': ['morrow'], 'quill.name': ['quill'], 'third.name': ['third'], 'keeper.name': ['alma'],
  'echo.morrow': ['morrow', true], 'echo.quill': ['quill', true], 'echo.third': ['third', true],
};

export const freshSave = () => ({ god: null, souls: 3, lit: {}, respawn: 'landing', beaten: false, faded: 0, collected: 0, tips: {}, pile: null, voice: true, gentle: false, quill: false, third: false,
  world: WORLD_VERSION, open: {}, secrets: {}, flasksFound: 0,
  army: [], pick: 0, order: 'follow', wells: wellStart(), altars: {}, seals: {}, loose: [], called: 0, ended: false, spire: freshSpire(), beasts: {} });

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
    this.makePractice();
    this.makeSolids();
    this.motes = new Motes(this.scene, this.gfx === 'low' ? 110 : 300);
    this.composer = makeComposer(this.renderer, this.scene, this.camera);
    this.setGfx(this.gfx);
    this.shake = 0; this.hitStop = 0; this.frameTimes = [];
    this.stats = { blocks: 0, parries: 0, ripostes: 0, backstabs: 0, guardBreaks: 0 }; // (tests and curious grown-ups)
    this.armyStats = { summoned: 0, fallen: 0, given: 0, fetched: 0, blows: 0, taken: 0, healed: 0, broken: 0, spent: 0, orders: {} }; // (the same)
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
    this.islandCatchUp(); // (what an older save shows was already done)
    this.scene.add(this.player.model.group);
    this.foes = []; this.friends = []; this.shots = []; this.souls = []; this.pileObj = null;
    this.camYaw = 0; this.camPitch = 0.32; this.camDist = 6.4;
    this.camPos = new THREE.Vector3(0, 6, 10); this.camLook = new THREE.Vector3();
    this.time = 0;
    this.makeBoss();
    this.makeQuill();
    this.makeThird(); // (the terraces' rival: rival3.js)
    this.makeSpire(); // (inside the Soulspire: spire.js)
    this.makeBeasts(); // (the great beasts, asleep: beasts.js)
    this.buildAltarBeams();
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
      this.soundFrame(dt);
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
  store() {
    if (this.souls) this.save.loose = this.looseSouls();
    try { localStorage.setItem(profileKey(SAVE_KEY), JSON.stringify({ ...this.save, voice: this.voice })); } catch { /* storage unavailable */ }
  }
  get god() { return this.save.god ? GODS[this.save.god] : null; }

  // ---------- menus ----------

  showTitle() {
    this.state = 'title';
    this.input.setMouseLook(false);
    this.hud.show(false);
    const has = !!this.save.god;
    const items = [];
    if (has) items.push({ label: t('title.continue'), cls: 'primary', act: () => this.begin() });
    if (has && this.nightReady()) items.push({ label: t('night.item'), act: () => this.askNight(() => this.showTitle()) });
    items.push({ label: t('title.new'), cls: has ? '' : 'primary', act: () => (has ? this.confirmNew() : this.chooseGod()) });
    items.push({ label: t('title.controls'), act: () => this.showControls(() => this.showTitle()) });
    items.push({ label: t('snd.title'), act: () => this.showSound(() => this.showTitle()) });
    items.push({ label: this.voiceLabel(), cls: 'small', act: () => { this.voice = !this.voice; this.store(); this.showTitle(); } });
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
      { label: t('snd.title'), act: () => this.showSound(() => this.pause()) },
      { label: this.voiceLabel(), cls: 'small', act: () => { this.voice = !this.voice; this.store(); this.pause(); } },
      { label: t('lang'), cls: 'small', act: () => { setLang(getLang() === 'en' ? 'no' : 'en'); this.hud.slotsHtml = null; this.pause(); } },
      { label: t(this.gfx === 'high' ? 'gfx.high' : 'gfx.low'), cls: 'small', act: () => { this.setGfx(this.gfx === 'high' ? 'low' : 'high', true); this.pause(); } },
      this.gentleItem(() => this.pause()),
    ];
    if (couch?.back) items.push({ label: t('pause.back'), act: () => this.backToIsland() });
    items.push({ label: t('pause.title2'), act: () => { this.store(); this.showTitle(); } });
    this.hud.menu({ title: t('pause.title'), text: this.save.night ? t('night.count', { n: this.save.night + 1 }) : undefined, items, back: () => this.resume() });
  }

  resume() { this.hud.menu(null); this.state = 'play'; this.input.setMouseLook(true); }

  backToIsland() { this.store(); location.href = couch.back; }

  /** The menu line for read-aloud: on, off, or that this device has no voice for the language. */
  voiceLabel() { return t(!this.voice ? 'title.voice.off' : voiceState() === 'ok' ? 'title.voice.on' : 'title.voice.none'); }

  /**
   * Read a line aloud. who: whose words they are (a name's text key, WHO): when nobody reads (read-aloud is off, or
   * the device has no voice for the language), they say it in their own wordless voice (core/talk.js) instead.
   */
  say(text, who = null) {
    hush();
    if (this.voice && speak(text)) return;
    const w = WHO[who]; if (w) talk(w[0], text, w[1]);
  }

  /** A line of dialog (the game waits for A / Enter), then next(). */
  dialog(who, lines, next) {
    this.state = 'dialog';
    this.hud.setPrompt('', false); // (no button prompt left under the words)
    this.input.setMouseLook(false);
    let i = 0;
    const key = Object.keys(WHO).find((k) => t(k) === who);
    const show = () => { this.hud.say(who, lines[i]); this.say(lines[i], key); };
    this.dialogNext = () => {
      i++;
      if (i < lines.length) { show(); return; }
      this.hud.say(null, null);
      hush(); quiet(); // (skipped: the rest of the line is not said over the fight)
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
    this.applyWells();
    this.applySeals();
    this.recomputeStats();
    this.applyGear();
    this.setMood(this.save.spire?.choice, true); // (how the ending left the vale)
    this.resetVale();
    this.placeAtShrine();
    this.loadArmy();
    this.loadSouls();
    this.state = 'play';
    this.input.setMouseLook(true);
    if (!this.save.tips.move) this.tipOnce('move', t('tip.move'));
    this.nightBegins(); // (a later night: what is new; and the golden band)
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
    this.openView(s);
    P.y = heightAt(P.x, P.z); P.face = Math.atan2(s.ahead[0] - P.x, s.ahead[1] - P.z); P.vx = P.vz = 0;
    this.standUp(true);
  }

  /**
   * Where you stand at a shrine, and the first look from there (a new game, back after fading, a loaded game): low
   * beside the fire, with the wizard, the fire and what lies ahead (at the landing: the spire) in the frame. It holds
   * until you move or turn the view, then eases into the view behind you. Of a few places to stand and the places
   * round them for the camera, the pair is taken that has a free line to all three and keeps them nearest the middle
   * of the picture (the straight view behind you would stand in the nook's back wall, over the fire).
   */
  openView(s) {
    const P = this.player, W = this.world, D = this.camDist, fy = heightAt(s.x, s.z), list = [];
    const dirTo = (c, x, z) => Math.atan2(x - c.x, z - c.z), off = (a, b) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
    const rot = Math.atan2(s.ox, s.oz), side = [-s.side * Math.cos(rot), s.side * Math.sin(rot)]; // (away from the nook's side wall)
    for (const [ahead, aside] of [[2.4, 1.2], [2.4, 2.4], [1.2, 2.8], [2.4, 0]]) {
      const q = shrineSeat(s, ahead), p = { x: q.x + side[0] * aside, z: q.z + side[1] * aside };
      W.collide(p, 0.45);
      const back = dirTo(p, s.ahead[0], s.ahead[1]) + Math.PI;
      let on = 0; // (you should be able to walk straight on from here)
      for (let j = 1; j <= 14 && !on; j++) if (W.camBlocked(p.x - Math.sin(back) * j * 0.5, p.z - Math.cos(back) * j * 0.5)) on = 0.5;
      for (let i = -11; i <= 11; i++) for (const d of [D * 0.75, D, D * 1.25]) {
        const yaw = back + i * 0.12, c = { x: p.x + Math.sin(yaw) * d, z: p.z + Math.cos(yaw) * d };
        if (W.camBlocked(c.x, c.z) || Math.hypot(s.x - c.x, s.z - c.z) < 3.6) continue; // (and not on top of the fire)
        if (this.tellers?.some((q) => Math.hypot(q.model.group.position.x - c.x, q.model.group.position.z - c.z) < 3)) continue; // (nor in one of the tower's echoes)
        c.y = Math.max(heightAt(p.x, p.z) + 1.5, heightAt(c.x, c.z) + 0.8);
        // look at the middle of the three
        const w = dirTo(c, p.x, p.z), rel = [0, off(dirTo(c, s.x, s.z), w), off(dirTo(c, s.ahead[0], s.ahead[1]), w)];
        const lo = Math.min(...rel), hi = Math.max(...rel);
        list.push({ p, c, look: w + (lo + hi) / 2, bad: (hi - lo) / 2 + Math.abs(d / D - 1) * 0.15 + on });
      }
    }
    list.sort((a, b) => a.bad - b.bad);
    // (the walls and rocks round the shrine as they are drawn)
    const A = [s.ahead[0], heightAt(s.ahead[0], s.ahead[1]) + 3, s.ahead[1]];
    const clear = ({ c, p, look }, fire) => {
      for (const u of [-0.5, 0, 0.5]) if (!W.seen(c.x, c.y, c.z, c.x + Math.sin(look + u) * 6, c.y + 3, c.z + Math.cos(look + u) * 6)) return false; // (not under a roof)
      const l = Math.hypot(p.x - c.x, p.z - c.z), px = ((p.z - c.z) / l) * 0.6, pz = (-(p.x - c.x) / l) * 0.6, y = heightAt(p.x, p.z);
      const to = [[p.x + px, y + 1.2, p.z + pz], [p.x - px, y + 1.2, p.z - pz], [p.x + px, y + 0.3, p.z + pz], [p.x - px, y + 0.3, p.z - pz]];
      if (fire) to.push([s.x, fy + 0.5, s.z], [s.x, fy + 1.1, s.z]);
      return to.every((q) => W.seen(c.x, c.y, c.z, ...q)) && W.seen(c.x, c.y, c.z, ...A, 14);
    };
    // (and no rock close by over more than a little of the picture)
    const open = ({ c, look }) => { let n = 0; for (let u = -0.75; u <= 0.76; u += 0.25) if (!W.seen(c.x, c.y, c.z, c.x + Math.sin(look + u) * 7, c.y, c.z + Math.cos(look + u) * 7)) n++; return n < 2; };
    const best = list.find((o) => o.bad < 0.66 && clear(o, true) && open(o)) || list.find((o) => clear(o, false) && open(o)) || list.find((o) => o.bad < 0.66 && clear(o, true)) || list.find((o) => clear(o, false)) || null;
    const seat = best ? best.p : shrineSeat(s, 2.4);
    P.x = seat.x; P.z = seat.z;
    this.camYaw = dirTo(P, s.ahead[0], s.ahead[1]) + Math.PI; // (forward is the way ahead, also while the first look holds)
    this.opening = null;
    if (best) {
      const { c, look } = best, l = Math.hypot(P.x - c.x, P.z - c.z);
      this.opening = { k: 1, go: false, fire: best.bad < 0.66, pos: new THREE.Vector3(c.x, c.y, c.z), look: new THREE.Vector3(c.x + Math.sin(look) * l, c.y + l * 0.16, c.z + Math.cos(look) * l) };
    }
    this.camSnap = true;
  }

  spawnFoes() {
    for (const f of this.foes) this.scene.remove(f.obj);
    this.foes = this.campsNow().filter((c) => !this.campAsleep?.(c)).flatMap((c) => c.foes.map((d) => this.makeFoe(d.kind, d.x, d.z, d.face === undefined ? { camp: c.id } : { camp: c.id, face: d.face })));
    this.foes.push(...this.wellGuards()); // (the small guards of the wells a rival holds)
  }

  /** The vale wakes again: foes back home and whole, the duel reset (shrine rest, coming back after fading). The army
   * stays with you (it is placed beside you by the caller). */
  resetVale() {
    this.spawnFoes();
    this.stirred = new Set(); this.guarded = {};
    if (this.player.ritual) this.stopRitual('moved');
    this.player.channel = null;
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
    this.resetSpire();
    this.resetBeasts();
    this.placeRivals();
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
    if (this.state === 'fade') { this.fadeT -= dt; this.fadeAge = (this.fadeAge || 0) + dt; if (this.fadeAge > 1.4 && I.pressed('confirm')) this.fadeT = 0; this.idleWorld(dt); if (this.fadeT <= 0) this.afterFade(); return; }
    if (this.hud.menuState) { this.hud.steer(I, sfx); this.idleWorld(dt); return; }
    if (this.state === 'dialog') {
      if (I.pressed('confirm') || I.pressed('use') || I.pressed('cast1')) { sfx('select'); this.dialogNext?.(); }
      this.idleWorld(dt);
      return;
    }
    if (this.state === 'pass') { this.updatePass(dt); this.idleWorld(dt); return; } // (through the Soulspire's door)
    if (this.state !== 'play') { this.idleWorld(dt); return; }
    if (I.pressed('pause')) { this.pause(); return; }
    this.updatePlayer(dt);
    this.updateFoes(dt);
    this.updateBeasts(dt);
    this.updateBoss(dt);
    // Quill: up close, the staff first (it keeps her facing while a blow is committed), then her own turn
    const Q = this.quill, qLock = Q.state === 'duel' && this.rivalCombat(Q, dt), qFace = Q.face;
    this.updateQuill(dt);
    if (qLock && Q.state === 'duel') { Q.face = qFace; Q.obj.rotation.y = qFace; }
    this.updateArmy(dt);
    this.updateThird(dt); // (after the army: amber slows the creatures)
    this.updateSpire(dt);
    this.updateShots(dt);
    this.updateSouls(dt);
    this.updateSites(dt);
    this.updateGear(dt);
    this.updatePractice(dt);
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
    this.towerIdle(dt);
    this.beastsIdle(dt);
    this.updateCamera(dt);
    if (this.state !== 'title' && this.state !== 'god') this.hud.update(dt, this);
  }

  /** Tests: run the game for s seconds without drawing. */
  simulate(s, dt = 1 / 30) { for (let k = 0; k < s / dt; k++) this.step(dt); }

  camBasis() {
    const f = { x: -Math.sin(this.camYaw), z: -Math.cos(this.camYaw) };
    return { f, r: { x: Math.cos(this.camYaw), z: -Math.sin(this.camYaw) } };
  }

  /** Wind-ups (foes' and the rival's) last this much longer in Gentle mode. */
  get windK() { return this.gentle ? GENTLE.wind : 1; }

  // ---------- shrines, souls, fading ----------

  /** Something to use close by: a shrine (light it; once lit, rest at it). */
  nearUse() {
    const P = this.player;
    if (P.rest) return null;
    for (const s of this.world.shrines) {
      if (Math.hypot(P.x - s.x, P.z - s.z) < 2.4) return s.lit ? { label: t('p.rest'), act: () => this.rest(s) } : { label: t('p.light'), act: () => this.light(s) };
    }
    return this.nearSpire() || this.nearAlma() || this.nearGear() || this.nearPlace() || this.nearSite() || this.nearPractice(); // gear to take, a shortcut's lever (tree, ladder), a secret; a well, an altar, the spire's door
  }

  checkPlaces() {
    const n = this.nearUse();
    const R = this.player.ritual;
    if (this.player.rest) this.hud.setPrompt(t('p.restMenu'), this.input.usedPad ? 'B' : 'E'); // (by the fire: the shrine's menu)
    else if (R) this.hud.setPrompt(t(R.kind === 'well' ? 'p.wellRitual' : (this.altarCreature(R.site) ? 'p.altarRitual' : 'p.altarNeed')), false);
    else if (n) this.hud.setPrompt(n.label, this.input.usedPad ? 'B' : 'E');
    else if ((this.practice = this.practiceHint())) this.hud.setPrompt(this.practice.text, this.practice.key);
    else this.hud.setPrompt(this.spireHint() || this.siteHint() || this.placeHint() || this.gearHint() || this.beastHint(), false); // a closed shortcut from the hub's side, the sealed door
    // teaching, once each, before the fight starts: the first foe in sight (the staff, the lock), and the first
    // unaware foe with its back to you, close (the backstab)
    const P = this.player;
    if (!this.save.tips.attack && this.foes.some((e) => e.alive && Math.hypot(e.x - P.x, e.z - P.z) < 16)) { this.tipOnce('attack', t('tip.attack')); this.tipOnce('lock', t('tip.lock')); }
    if (!this.save.tips.backstab && this.foes.some((e) => e.alive && e.state === 'idle' && !e.def.hides && Math.hypot(e.x - P.x, e.z - P.z) < 9 && (P.x - e.x) * Math.sin(e.face) + (P.z - e.z) * Math.cos(e.face) < 0)) this.tipOnce('backstab', t('tip.backstab'));
    // a riposte or a backstab is open: say so where the shrine prompt goes
    if (!n && !this.player.rest && !R) { const c = this.findCrit(); if (c && !this.hiding(c.e)) this.hud.setPrompt(t(c.kind === 'riposte' ? 'p.riposte' : 'p.backstab'), this.input.usedPad ? 'RB' : '🖱'); }
    // the lock-on marker over the locked foe
    if (P.lock) {
      const v = new THREE.Vector3(P.lock.x, heightAt(P.lock.x, P.lock.z) + (P.lock.markY ?? (P.lock.boss ? 2.6 : 1.6)), P.lock.z).project(this.camera);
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
    this.armyHome(); // (the creatures rest too: whole again, beside you)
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
    this.state = 'fade'; this.fadeAge = 0;
    this.fadeT = 2.6;
    this.save.faded++;
    if (!this.gentle) {
      // the army fades with you: its souls (what it cost) wait in the pile with yours
      const army = this.friends.reduce((n, c) => n + costOf(c.kind).souls, 0);
      for (const c of [...this.friends]) { this.fx.poof(c.x, heightAt(c.x, c.z) + 0.5, c.z, c.d.color, 10, 0.1, 2); this.scene.remove(c.obj); }
      this.friends = []; this.save.army = [];
      if (this.save.pile) this.hud.toast(t('toast.lostSouls'), 3);
      const n = this.save.souls + army;
      this.save.pile = n > 0 ? { x: P.x, z: P.z, n } : null;
      this.save.souls = 0;
    }
    if (P.ritual) this.stopRitual('moved');
    P.channel = null;
    sfx('fade');
    this.input.setMouseLook(false);
    // what felled you and what answers it, once per cause per fight (time to read it; A goes on)
    const why = this.fadeLesson();
    if (why) this.fadeT = 6;
    this.hud.menu({ cls: 'fade', text: `${why ? `<b class="why">${why}</b><br>` : ''}${t(this.gentle ? 'fade.gentle' : 'fade.text')}`, items: [] });
    this.hud.banner(t('banner.faded'), 'faded', this.fadeT);
    this.say(`${t('fade.title')}. ${why} ${t(this.gentle ? 'fade.gentle' : 'fade.text')}`);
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
    this.armyHome(); // (Gentle: your creatures come back with you)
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
    // on the tower's winding stair the view turns with the way you walk, unless you turn it yourself
    this.lookT = Math.abs(this.input.look?.x || 0) > 0.0005 ? 1.2 : Math.max(0, (this.lookT || 0) - dt);
    const way = !P.lock && !this.lookT && inTower(P.x) ? stairWay(P.x, P.z) : null, along = way ? P.vx * way.x + P.vz * way.z : 0;
    if (Math.abs(along) > 1) {
      const s = Math.sign(along), wx = way.x * s, wz = way.z * s, ahead = -Math.sin(this.camYaw) * wx - Math.cos(this.camYaw) * wz;
      if (ahead > -0.6) this.camYaw = turnTo(this.camYaw, Math.atan2(-wx, -wz), dt * (1.5 + 2 * Math.max(0, ahead))); // (not while you walk towards the view)
    }
    if (this.viewCam) { this.towerCamera(dt); return; }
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
    // the first look from a shrine: low and a little to the side, until you move or turn the view
    const O = this.opening;
    if (O) {
      const L = this.input.look;
      if (P.rest || P.lock || P.roll > 0 || P.atk || Math.hypot(P.vx, P.vz) > 0.4 || Math.abs(L?.x || 0) + Math.abs(L?.y || 0) > 0.002) O.go = true;
      if (O.go) O.k -= dt / 1.4;
      if (O.k <= 0) this.opening = null;
    }
    // the view behind him (camera.js); the first look eases into it
    this.follow(dt);
    if (this.opening) { const k = O.k * O.k * (3 - 2 * O.k); this.camPos.lerp(O.pos, k); this.camLook.lerp(O.look, k); }
    this.camSnap = false;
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
    this.seeWho();
    this.walkGrass(this.lastDt || 0.016);
    this.motes.update(this.lastDt || 0.016, this.camLook);
    const g = this.composer.grade.uniforms;
    g.hurt.value = Math.max(0, g.hurt.value - (this.lastDt || 0.016) * 1.8);
    if (this.gfx === 'high') this.composer.render(); else this.renderer.render(this.scene, this.camera);
  }

  /** The grass round the view, bending away from whoever is nearest in it. */
  walkGrass(dt) {
    const c = this.camera.position, M = this.world.meadow; M.group.visible = !this.world.towerFloor; if (!M.group.visible) return;
    const f = this.camera.getWorldDirection(this.fwd ??= new THREE.Vector3()), l = Math.hypot(f.x, f.z) || 1, P = this.player, w = [[P.x, P.z, P.roll > 0 ? 1.5 : 1.1]];
    const others = [...this.foes.filter((e) => e.alive), ...this.friends].map((e) => [e.x, e.z, 1.2, (e.x - P.x) ** 2 + (e.z - P.z) ** 2]).sort((a, b) => a[3] - b[3]);
    M.update(this.state === 'pause' ? 0 : dt, c.x, c.z, { x: f.x / l, z: f.z / l }, [...w, ...others.slice(0, 7)]);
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
    // a little slow: thinner grass first, then see how that goes
    if (med > 0.024 && !this.thinned) { this.thinned = true; this.world.meadow.thin(); this.frameTimes = []; return; }
    this.frameTimes = null;
    if (med > 0.045) { this.setGfx('low'); this.hud.toast(t('toast.gfxLow'), 4); }
  }
}

Object.assign(Game.prototype, BeastMixin, CameraMixin, LibraryMixin, CombatMixin, FoesMixin, BossMixin, PlacesMixin, ArmyMixin, SacrificeMixin, GearMixin, ThirdMixin, IslandMixin, SpireMixin, KeeperMixin, EndingMixin, LessonsMixin, PracticeMixin, SoundMixin);
// (the night's mixin has a getter: copied as one)
Object.defineProperties(Game.prototype, Object.getOwnPropertyDescriptors(NightMixin));
