import * as THREE from 'three';
import { t, addStrings } from '../core/i18n.js';
import { sfx } from '../core/audio.js';
import { toon, sharedGeo } from '../core/palette.js';
import { couch } from '../couch.js';
import { heightAt } from './world.js';
import { SUMMIT } from './layout.js';
import { makeFogWall, lightPool } from './look.js';
import { PLAYER, turnTo, angDiff } from './combat.js';
import { HiveWizard } from './rival3model.js';

// The third rival (rework phase 2c): Tansy, Keeper of the Amber Queen, waits in the ring of standing stones on the
// summit of the Amber Terraces. Morrow teaches the basics (parry the gold, roll from the red, step out of circles);
// Quill teaches that what you cast comes back. Tansy teaches the ground: she sets sticky AMBER on it, which holds your
// feet (you walk at half speed and roll short in it), and her bees go for whoever stands in amber. Keep moving, fight
// on clean ground, and clear the amber (Flame Ring melts it, Tide Wave washes it away). She also punishes a crowd: her
// honey burst lands where most of you (you and your creatures) stand together, and a swarm that reaches a creature
// stings every creature round it.
//
// Up close (bosses.js: rivalCombat) she fights with her crook: two gold sweeps (parry them; a third at half health,
// and, met later, the second sometimes held a moment) and a red lantern slam all round her that leaves amber at her feet (roll
// away). Pressed hard, she hardens in a shell of amber: quick blows bounce off it, a heavy blow (or a parry) cracks it
// and she reels, open to a riposte. From afar: amber globs lobbed where you stand (circles show where they land), a
// swarm that follows its target slowly (swat it with the staff, block it, or roll and it loses you a moment), and the
// honey burst. At half health the hive wakes: four amber pools that stay, more globs and swarms, two bursts, the third
// sweep, and a shell at once. Beaten, she kneels and yields (no gore).

export const THIRD = { hp: 700, speed: 3.5, r: 0.6, scale: 1.28, wait: { x: 207.5, z: 62.6, face: -Math.PI / 2 } };
/** Amber on the ground: walking (slow) and rolling (short) in it; how big and how long a pool lasts, how many at once. */
export const AMBER = { slow: 0.5, roll: 0.72, r: 2.2, life: 14, life2: 20, max: 10 };
/** Her moves from afar, and the shell. wind: the wind-up (s; Gentle makes it 1.5 times as long). */
export const MOVES3 = {
  lob: { wind: 0.8, n: 3, n2: 5, fall: 1.1, r: 1.7, dmg: 12 },
  swarm: { wind: 1.0, n: 1, n2: 2, speed: 4.2, speed2: 4.8, turn: 2.0, life: 7, dmg: 10, creature: 14, splash: 2.5, r: 0.6, lost: 1.0 },
  burst: { wind: 0.5, fill: 1.4, r: 3.4, dmg: 18 },
  shell: { wind: 0.55, t: 6, cd: 10, pressed: 45 },
};
/** The camps that guard the way up to her (they stay away once she has yielded). */
export const THIRD_CAMPS = ['t-climb'];
const Y = 14; // the summit's floor
const GOLD = 0xffc23a, AMBER_C = 0xf0a020;

// her close moves (rivalCombat): as the other rivals' (wind, parry, dmg, reach, arc, lunge, ring, push, rest, next,
// delay / hold); land: what happens when the move lands (the slam leaves amber at her feet)
const CLOSE1 = {
  crook: { w: 3, wind: 0.55, parry: true, dmg: 12, reach: 2.5, arc: 0.3, lunge: 1.1, next: 'crook2', pose: 'l1' },
  crook2: { combo: true, wind: 0.42, parry: true, dmg: 13, reach: 2.5, arc: 0.3, lunge: 0.9, rest: 1.0, delay: 0.45, hold: 0.4, heldRank: 1, next: ['', 'slam2'], pose: 'l2' },
  slam: { w: 2, wind: 1.0, parry: false, dmg: 19, ring: 3.0, push: 3.5, rest: 1.4, quake: true, delay: 0.4, hold: 0.45, heldRank: 1, pose: 'heavy', land: (g, B) => g.amberPool(B.x, B.z, 2.4) },
  slam2: { combo: true, rank: 1, wind: 0.8, parry: false, dmg: 18, ring: 3.0, push: 3.5, rest: 1.4, quake: true, pose: 'heavy', land: (g, B) => g.amberPool(B.x, B.z, 2.4) },
};
const CLOSE2 = {
  ...CLOSE1,
  crook2: { combo: true, wind: 0.4, parry: true, dmg: 13, reach: 2.5, arc: 0.3, lunge: 0.9, next: ['crook3', 'slam2'], pose: 'l2' },
  crook3: { combo: true, wind: 0.45, parry: true, dmg: 14, reach: 2.7, arc: -0.1, lunge: 0.8, rest: 1.1, delay: 0.45, hold: 0.4, pose: 'l3' },
};
export const RIVAL3 = {
  // (quick: she is the slowest of the three when met first, and winds up faster when met later: by rank)
  p1: { poise: 60, quick: [1, 0.92, 0.84], counter: 'slam', stagger: 1.7, guard: 0, press: 0.35, glow: 'thirdGlow', moves: CLOSE1 },
  p2: { poise: 60, quick: [1, 0.92, 0.84], counter: 'slam', stagger: 1.5, guard: 0, press: 0.45, glow: 'thirdGlow', moves: CLOSE2 },
};

addStrings({
  en: {
    'third.name': 'Tansy, Keeper of the Amber Queen',
    'third.intro1': 'Mind your feet up here, little wizard. Everything on this hill is sticky.',
    'third.intro2': 'The Amber Queen taught me patience. I set the honey, and I wait. Let us see how long you can keep moving!',
    'third.introM': 'So Morrow\'s temper did not stop you. Temper melts in honey.',
    'third.introQ': 'Quill\'s books did not hold you? Honey holds better than ink.',
    'third.introMQ': 'Morrow and Quill have both knelt to you? Then the Queen will want to watch this.',
    'third.half': 'Bzzz! You woke the hive. Now we all fight!',
    'third.end1': 'Enough, enough. The hive is going quiet. I yield.',
    'third.end2': 'You never stood still long enough for the honey to set.',
    'third.end3': 'One of the Soulspire\'s seals is mine. It will not hold much longer.',
    'third.after': 'Tansy hums to her bees: "Mind your feet, little wizard."',
    'win3.title': 'You beat Tansy!',
    'win3.text': 'The amber on the summit is melting away. The ladder on the upper terrace, by the shrine, is the quick way down to the landing.',
    'tip.third': 'Tansy sets sticky amber on the ground: it holds your feet. Keep moving, and fight on clean ground.',
    'tip.amber.ring': 'Stuck in amber! Roll out of it, or melt it with Flame Ring.',
    'tip.amber.wave': 'Stuck in amber! Roll out of it, or wash it away with Tide Wave.',
    'tip.swarm': 'A swarm! Swat it with your staff, or block it. Bees go for whoever stands in amber.',
    'tip.shell': 'Tansy hides in hard amber: quick blows bounce off. A heavy blow (RT or F) cracks it.',
    'tip.clump': 'Tansy\'s honey burst lands where most of you stand together: spread out!',
  },
  no: {
    'third.name': 'Tansy, Ravdronningens birøkter',
    'third.intro1': 'Pass på føttene her oppe, lille trollmann. Alt på denne åsen er klissete.',
    'third.intro2': 'Ravdronningen lærte meg tålmodighet. Jeg legger ut honning, og så venter jeg. La oss se hvor lenge du klarer å holde deg i bevegelse!',
    'third.introM': 'Så Morrows sinne stoppet deg ikke. Sinne smelter i honning.',
    'third.introQ': 'Quills bøker holdt deg ikke? Honning holder bedre enn blekk.',
    'third.introMQ': 'Både Morrow og Quill har knelt for deg? Da vil Dronningen se dette selv.',
    'third.half': 'Bzzz! Du vekket kuben. Nå slåss vi alle sammen!',
    'third.end1': 'Nok, nok. Kuben blir stille. Jeg gir meg.',
    'third.end2': 'Du sto aldri stille lenge nok til at honningen stivnet.',
    'third.end3': 'Ett av seglene på Sjeletårnet er mitt. Det holder ikke stort lenger.',
    'third.after': 'Tansy nynner for biene sine: «Pass på føttene, lille trollmann.»',
    'win3.title': 'Du slo Tansy!',
    'win3.text': 'Ravet på toppen smelter bort. Stigen på den øvre terrassen, ved helligdommen, er den raske veien ned til landingsplassen.',
    'tip.third': 'Tansy legger klissete rav på bakken: det holder føttene dine fast. Hold deg i bevegelse, og slåss på ren grunn.',
    'tip.amber.ring': 'Fast i rav! Rull deg ut av det, eller smelt det med Flammering.',
    'tip.amber.wave': 'Fast i rav! Rull deg ut av det, eller vask det bort med Tidevannsbølge.',
    'tip.swarm': 'En sverm! Slå den med staven, eller blokker den. Biene går etter den som står i rav.',
    'tip.shell': 'Tansy gjemmer seg i hardt rav: raske slag spretter av. Et tungt slag (RT eller F) knekker det.',
    'tip.clump': 'Honningsmellet til Tansy lander der flest av dere står samlet: spre dere!',
  },
});

/** A pool of amber: bright in the middle, a darker rim, a few bubbles (one texture for all). */
let POOL_TEX = null;
function poolTex() {
  if (POOL_TEX) return POOL_TEX;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 6, 64, 64, 63);
  gr.addColorStop(0, 'rgba(255,214,110,0.95)'); gr.addColorStop(0.65, 'rgba(240,160,40,0.9)'); gr.addColorStop(0.9, 'rgba(170,90,20,0.95)'); gr.addColorStop(1, 'rgba(120,60,10,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4, r = 10 + (i * 37) % 40, x = 64 + Math.cos(a) * r, y = 64 + Math.sin(a) * r;
    g.fillStyle = 'rgba(255,240,190,0.7)'; g.beginPath(); g.arc(x, y, 2 + (i % 3), 0, Math.PI * 2); g.fill();
  }
  POOL_TEX = new THREE.CanvasTexture(c);
  POOL_TEX.colorSpace = THREE.SRGBColorSpace;
  return POOL_TEX;
}
const discGeo = () => sharedGeo('t3Disc', () => new THREE.CircleGeometry(1, 28).rotateX(-Math.PI / 2));
const globGeo = () => sharedGeo('t3Glob', () => new THREE.SphereGeometry(0.3, 10, 8));

export const ThirdMixin = {
  makeThird() {
    const m = new HiveWizard(0xa8cf9a, { scale: THIRD.scale });
    this.scene.add(m.group);
    const W = THIRD.wait;
    this.third = { id: 'third', model: m, obj: m.group, x: W.x, z: W.z, face: W.face, hp: THIRD.hp, max: THIRD.hp, state: 'wait', t: 0, cool: 2, phase: 1, recent: 0, slow: 0, flash: 0, push: { x: 0, z: 0 },
      alive: true, boss: true, def: { r: THIRD.r }, dodge: 0, dodgeV: { x: 0, z: 0 }, rival: RIVAL3.p1, shell: 0, shellCd: 0, pressed: 0, pools: [], swarms: [] };
    this.thirdGlow = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10), new THREE.MeshBasicMaterial({ color: AMBER_C, transparent: true, opacity: 0, depthWrite: false }));
    this.scene.add(this.thirdGlow);
    this.buildSummit();
  },

  /** The summit's fog walls (the way in from the west, the way on east to her altar) and four hive lanterns. */
  buildSummit() {
    const W = this.world, s = { walls: [], lamps: [], sealed: false };
    const wall = (x, z, yaw, w, inside) => {
      const h = 5.6, fog = makeFogWall(w, h);
      fog.position.set(x, Y + h / 2, z); fog.rotation.y = yaw;
      W.addLive(fog, x, z, 4);
      const ux = Math.cos(yaw), uz = -Math.sin(yaw), hw = w / 2 - 0.1;
      W.doors.push({ a: [x - ux * hw, z - uz * hw], b: [x + ux * hw, z + uz * hw], r: 0, kind: 'fog', inside, closed: () => s.sealed });
      s.walls.push(fog);
    };
    // the way in (west, between the two tall stones) and the altar way (east, where it leaves the circle); each one's
    // inside is towards the circle's middle
    const G = SUMMIT.gate, inside = (x, z) => { const mx = SUMMIT.x - x, mz = SUMMIT.z - z, l = Math.hypot(mx, mz); return [mx / l, mz / l]; };
    wall(G.x, G.z, G.yaw, 5, inside(G.x, G.z));
    const ex = 216.8, ez = 64.4;
    wall(ex, ez, Math.atan2(-0.976, -0.217), 5, inside(ex, ez));
    // hive lanterns on posts round the circle: dark until the duel, then they glow
    for (const a of [0.75, -0.75, 2.2, -2.2]) {
      const x = SUMMIT.x + Math.cos(a) * (SUMMIT.r - 1.1), z = SUMMIT.z + Math.sin(a) * (SUMMIT.r - 1.1), g = new THREE.Group();
      g.add(new THREE.Mesh(sharedGeo('t3Post', () => new THREE.CylinderGeometry(0.08, 0.11, 2.3, 5).translate(0, 1.15, 0)), toon(0x5a4030, { flat: true })));
      const arm = new THREE.Mesh(sharedGeo('t3Arm', () => new THREE.BoxGeometry(0.06, 0.06, 0.55)), toon(0x5a4030, { flat: true })); arm.position.set(0, 2.2, 0.22); g.add(arm);
      const off = toon(0x8a6a3a, { flat: true }), on = toon(0xffc050, { emissive: 0xff9a20, glow: 2.4 });
      const lamp = new THREE.Mesh(sharedGeo('t3Lamp', () => new THREE.ConeGeometry(0.2, 0.34, 7)), off); lamp.position.set(0, 1.92, 0.45); g.add(lamp);
      const pool = lightPool(2.6, 0xffa040, 0.4); pool.position.y = 0.04; pool.visible = false; g.add(pool);
      g.position.set(x, Y, z); g.rotation.y = Math.atan2(SUMMIT.x - x, SUMMIT.z - z);
      W.addLive(g, x, z, 2);
      W.block(x, z, 0.3);
      s.lamps.push({ lamp, pool, off, on });
    }
    this.summit = s;
  },

  /** The fog walls: there while she waits (gone once she has yielded); sealed (holding you in) during the duel. */
  setThirdWalls(on) { for (const w of this.summit.walls) w.visible = on; },
  setThirdDuel(on) {
    this.summit.sealed = on;
    for (const L of this.summit.lamps) { L.lamp.material = on ? L.on : L.off; L.pool.visible = on; }
  },

  /** The duel back to its start (a rest, coming back after fading). */
  resetThird() {
    const T = this.third, W = THIRD.wait, beaten = !!this.save.third;
    this.clearAmber();
    T.hp = T.max; T.phase = 1; T.rival = RIVAL3.p1; T.state = beaten ? 'yielded' : 'wait';
    T.x = W.x; T.z = W.z; T.face = W.face; T.cool = 2; T.mode = null; T.shell = 0; T.shellCd = 0; T.pressed = 0; T.lastHp = T.hp;
    T.recent = 0; T.dodge = 0; T.slow = 0; T.push.x = T.push.z = 0; T.spoke = false;
    T.model.kneel = beaten; T.model.shellK = 0; T.model.buzz = 0;
    this.thirdGlow.material.opacity = 0;
    this.setThirdDuel(false);
    this.setThirdWalls(!beaten);
    this.resetRival(T);
  },

  /** A camp that does not come back (the summit's guard, once she has yielded). */
  campAsleep(c) { return !!this.save.third && THIRD_CAMPS.includes(c.id); },

  updateThird(dt) {
    const T = this.third, P = this.player;
    T.t -= dt; T.cool -= dt; T.flash -= dt; T.shellCd -= dt; T.recent = Math.max(0, T.recent - dt * 12);
    for (const w of this.summit.walls) if (w.visible) { w.material.uniforms.t.value = this.world.t + 3; w.material.uniforms.strength.value = this.summit.sealed ? 1.5 : 1; }
    this.slowFriends();
    this.updateAmber(dt);
    // the duel starts when you walk into the circle
    if (T.state === 'wait' && Math.hypot(P.x - SUMMIT.x, P.z - SUMMIT.z) < SUMMIT.r - 2.5) {
      T.state = 'intro';
      this.setThirdDuel(true);
      this.rivalDuelStart?.(T, 'third'); // (your creatures come in with you; with an army, Tansy is tougher and brings help)
      sfx('gate');
      const m = this.save.beaten, q = this.save.quill, lines = this.nightK ? [t('third.introN')] : [t(T.rank ? 'third.intro3' : 'third.intro1'), t('third.intro2')];
      if ((m || q) && !this.nightK) lines.unshift(t(m && q ? 'third.introMQ' : m ? 'third.introM' : 'third.introQ'));
      this.dialog(t('third.name'), lines, () => { T.state = 'duel'; T.mode = 'duel'; T.cool = 1.2; T.lastHp = T.hp; P.lock = T; this.tipOnce('rival', t('tip.rival')); this.tipOnce('third', t('tip.third')); });
    }
    // beaten: a word as you pass by her
    if (T.state === 'yielded') {
      const d = Math.hypot(P.x - T.x, P.z - T.z);
      if (d < 3.2 && !T.spoke && this.state === 'play') { T.spoke = true; this.hud.toast(t('third.after'), 4); this.say(t('third.after')); }
      if (d > 9) T.spoke = false;
    }
    let locked = false;
    if (T.state === 'duel') {
      this.hud.setBoss(t('third.name'), T.hp / T.max, this.balance(T));
      // how hard she is pressed: the damage of the last few seconds (not while reeling: a riposte does not count)
      const lost = Math.max(0, (T.lastHp ?? T.hp) - T.hp); T.lastHp = T.hp;
      if (T.mode !== 'stagger' && !(T.held > 0)) T.pressed += lost;
      T.pressed = Math.max(0, T.pressed - dt * 6);
      if (T.phase === 1 && T.hp < T.max / 2) this.thirdHalf();
      // the shell: cracked when she reels (a heavy blow on it, a parry), else it wears off
      if (T.shell > 0) {
        if (T.mode === 'stagger') { T.shell = 0; this.fx.poof(T.x, heightAt(T.x, T.z) + 1.3, T.z, AMBER_C, 22, 0.13, 4.5); this.fx.poof(T.x, heightAt(T.x, T.z) + 0.6, T.z, 0xffe0a0, 12, 0.08, 3); }
        else if ((T.shell -= dt) <= 0) { T.shell = 0; this.fx.poof(T.x, heightAt(T.x, T.z) + 1.2, T.z, AMBER_C, 10, 0.09, 2); }
      }
      const dx = P.x - T.x, dz = P.z - T.z, d = Math.hypot(dx, dz) || 1, wk = this.windK, p2 = T.phase === 2, glow = this.thirdGlow.material;
      locked = this.rivalCombat(T, dt); // up close: the crook (it takes over the turn when it acts)
      if (T.mode === 'duel') {
        // keep 6-9 m away and circle round (slower in her shell)
        const want = d > 9 ? 1 : d < 6 ? -1 : 0, side = Math.sin(this.time * 0.45 + 2) > 0 ? 1 : -1;
        const sp = THIRD.speed * (T.slow > 0 ? 0.55 : 1) * (p2 ? 1.15 : 1) * (T.shell > 0 ? 0.7 : 1);
        T.x += ((dx / d) * want + (-dz / d) * side * 0.7) * sp * dt;
        T.z += ((dz / d) * want + (dx / d) * side * 0.7) * sp * dt;
        if (T.dodge > 0) { T.dodge -= dt; T.x += T.dodgeV.x * dt; T.z += T.dodgeV.z * dt; }
        if (T.pressed > MOVES3.shell.pressed && T.shellCd <= 0 && T.shell <= 0) this.thirdShell();
        else if (T.cool <= 0 && T.rank >= 1 && !T.again && Math.random() < 0.28) {
          // (from the second rival on: a hollow ring of honey round you: its middle stays dry, so stay in it)
          this.hollow('third', P.x, P.z, AMBER_C); T.model.cast(); T.cool = p2 ? 1.7 : 2.5; T.again = true;
        } else if (T.cool <= 0) {
          T.again = false;
          const nS = T.swarms.length, crowd = this.friends.length >= 2;
          const w = { lob: 0.4, swarm: nS < (p2 ? 3 : 1) ? 0.3 : 0, burst: crowd ? 0.45 : 0.3 };
          let r = Math.random() * (w.lob + w.swarm + w.burst), pick = 'lob';
          for (const k of ['lob', 'swarm', 'burst']) { r -= w[k]; if (r <= 0) { pick = k; break; } }
          T.mode = pick; T.wind = T.t = MOVES3[pick].wind * wk;
          glow.color.setHex(pick === 'swarm' ? 0xffe060 : pick === 'burst' ? 0xff8a20 : AMBER_C);
          sfx(pick === 'swarm' ? 'buzz' : pick === 'burst' ? 'floor' : 'shots', T);
          if (pick === 'swarm') this.tipOnce('swarm', t('tip.swarm'));
        }
      } else if (T.mode === 'lob' || T.mode === 'swarm' || T.mode === 'burst') {
        // the wind-up: the lantern glows (and for a swarm, the bees gather round her hat)
        const k = Math.min(1, 1 - T.t / T.wind);
        glow.opacity = 0.75 * k;
        if (T.mode === 'swarm') { T.model.buzz = k; if (Math.random() < dt * 10) this.fx.poof(T.x + (Math.random() - 0.5) * 2, heightAt(T.x, T.z) + 2.4 + Math.random(), T.z + (Math.random() - 0.5) * 2, 0xffd040, 3, 0.05, 0.8); }
        if (T.t <= 0) {
          T.model.cast(); glow.opacity = 0;
          if (T.mode === 'lob') this.thirdLob(p2);
          else if (T.mode === 'swarm') { for (let i = 0; i < (p2 ? MOVES3.swarm.n2 : MOVES3.swarm.n); i++) this.thirdSwarm(i); T.model.buzz = 0; }
          else this.thirdBurst(p2);
          T.mode = 'duel'; T.cool = p2 ? 1.6 : 2.4;
          // (met last: while you mind the ground or the bees she comes in with her crook)
          if (T.rank >= 2 && d < 11 && T.shell <= 0 && Math.random() < 0.65) { T.mode = 'press'; T.pressT = 2.4; T.pcool = 3; }
        }
      } else if (T.mode === 'harden') {
        // the shell creeps up over her (she can still be hit until it is hard)
        T.mt -= dt;
        T.model.shellK = Math.min(1, 1 - T.mt / T.mwind);
        glow.color.setHex(AMBER_C); glow.opacity = 0.6;
        if (T.mt <= 0) { T.shell = MOVES3.shell.t; T.shellCd = MOVES3.shell.cd; T.pressed = 0; T.mode = 'duel'; T.cool = Math.max(T.cool, 0.6); glow.opacity = 0; sfx('block', T); this.tipOnce('shell', t('tip.shell')); }
      }
      if (T.mode !== 'harden') T.model.shellK += ((T.shell > 0 ? 1 : 0) - T.model.shellK) * Math.min(1, dt * 6);
      if (T.mode !== 'swarm') T.model.buzz = Math.max(0, T.model.buzz - dt * 2);
      T.x += T.push.x * dt * 0.3; T.z += T.push.z * dt * 0.3;
      const pk = Math.max(0, 1 - dt * 6); T.push.x *= pk; T.push.z *= pk;
      this.keepOnSummit(T, 1.5);
      if (!locked) T.face = Math.atan2(P.x - T.x, P.z - T.z);
      T.slow = Math.max(0, T.slow - dt);
    }
    const y = heightAt(T.x, T.z);
    T.obj.position.set(T.x, y, T.z);
    T.obj.rotation.y = T.face;
    T.model.update(dt, T.state === 'duel' && (T.mode === 'duel' || T.mode === 'press') ? 2.5 : 0);
    if (T.flash > 0) T.model.hurt();
    this.thirdGlow.position.set(T.x, y + 2.5, T.z);
    if (T.state !== 'duel') this.thirdGlow.material.opacity = 0;
  },

  keepOnSummit(o, m) {
    const ad = Math.hypot(o.x - SUMMIT.x, o.z - SUMMIT.z), max = SUMMIT.r - m;
    if (ad > max) { o.x = SUMMIT.x + ((o.x - SUMMIT.x) / ad) * max; o.z = SUMMIT.z + ((o.z - SUMMIT.z) / ad) * max; }
  },

  /** Half health: the hive wakes. Four pools that stay, a push away from her, and her shell at once. */
  thirdHalf() {
    const T = this.third, P = this.player;
    T.phase = 2; T.rival = RIVAL3.p2;
    this.hud.toast(`${t('third.name')}: ${t('third.half')}`, 3.5);
    this.say(t('third.half'), 'third.name');
    for (const a of [0.9, -0.9, 2.3, -2.3]) this.amberPool(SUMMIT.x + Math.cos(a) * 7.5, SUMMIT.z + Math.sin(a) * 7.5, 2.3, 60);
    this.fx.ring(T.x, heightAt(T.x, T.z), T.z, 5, AMBER_C, 0.5);
    sfx('buzz', T);
    const dx = P.x - T.x, dz = P.z - T.z, d = Math.hypot(dx, dz) || 1;
    if (d < 4.5) { P.x += (dx / d) * (4.5 - d); P.z += (dz / d) * (4.5 - d); }
    T.mv = null; T.model.swing = null; T.cue = false;
    this.thirdGlow.material.opacity = 0;
    this.thirdShell();
  },

  /** Pressed hard (or at half health): she hardens in amber. */
  thirdShell() {
    const T = this.third;
    T.mode = 'harden'; T.mwind = T.mt = MOVES3.shell.wind * this.windK; T.mv = null; T.model.swing = null;
    sfx('warn', T);
  },

  // ---------- amber ----------

  /** A pool of amber on the ground at (x, z), r across, for life seconds (else the phase's). */
  amberPool(x, z, r = AMBER.r, life = null) {
    const T = this.third;
    if (T.state !== 'duel') return null;
    const mat = new THREE.MeshStandardMaterial({ map: poolTex(), color: 0xffffff, emissive: 0x5a2c00, emissiveIntensity: 0.6, transparent: true, opacity: 0, roughness: 0.15, metalness: 0.05, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3 });
    const obj = new THREE.Mesh(discGeo(), mat);
    obj.position.set(x, heightAt(x, z) + 0.035, z); obj.scale.setScalar(0.2); obj.renderOrder = 1;
    this.scene.add(obj);
    const p = { x, z, r, t: 0, life: life ?? (T.phase === 2 ? AMBER.life2 : AMBER.life), obj, k: 0 };
    T.pools.push(p);
    // too many: the oldest dries up first (the four of the woken hive stay)
    const loose = T.pools.filter((q) => q.life < 60 && q.life - q.t > 0.6);
    for (const q of loose.slice(0, Math.max(0, loose.length - AMBER.max))) q.life = q.t + 0.6;
    this.fx.poof(x, heightAt(x, z) + 0.2, z, AMBER_C, 8, 0.1, 2);
    return p;
  },

  /** Is (x, z) in amber? The speed it leaves you walking (roll: rolling), 1 when clear. */
  stickyAt(x, z, roll = false) {
    const T = this.third;
    if (!T || !T.pools.length) return 1;
    for (const p of T.pools) if (p.k > 0.6 && Math.hypot(x - p.x, z - p.z) < p.r * p.k - 0.15) return roll ? AMBER.roll : AMBER.slow;
    return 1;
  },

  /** Creatures in amber are slowed too (whatever moved them this frame: half of it is taken back). */
  slowFriends() {
    for (const f of this.friends) {
      if (f.t3x !== undefined && this.stickyAt(f.x, f.z) < 1) { f.x = f.t3x + (f.x - f.t3x) * AMBER.slow; f.z = f.t3z + (f.z - f.t3z) * AMBER.slow; }
      f.t3x = f.x; f.t3z = f.z;
    }
  },

  /** Pools come and go; swarms fly; your staff and spells clear what they reach. */
  updateAmber(dt) {
    const T = this.third, P = this.player;
    for (let i = T.pools.length - 1; i >= 0; i--) {
      const p = T.pools[i];
      p.t += dt;
      const left = p.life - p.t;
      p.k = Math.min(1, p.t / 0.3) * Math.min(1, Math.max(0, left / 0.8));
      p.obj.scale.setScalar(Math.max(0.05, p.r * (0.3 + 0.7 * Math.min(1, p.t / 0.3))));
      p.obj.material.opacity = 0.9 * Math.min(1, p.t / 0.3) * Math.min(1, Math.max(0, left / 1.2));
      if (left <= 0) { this.scene.remove(p.obj); p.obj.material.dispose(); T.pools.splice(i, 1); }
    }
    if (T.state !== 'duel') return;
    // stuck in it: a drip of amber at your feet, and (once) what to do about it
    const stuck = this.stickyAt(P.x, P.z) < 1;
    if (stuck) {
      this.tipOnce('amber', t(this.god?.spells[1]?.kind === 'wave' ? 'tip.amber.wave' : 'tip.amber.ring'));
      if (P.speed > 0.5 && Math.random() < dt * 6) this.fx.poof(P.x, P.y + 0.15, P.z, AMBER_C, 3, 0.06, 0.8);
    }
    // your spells clear amber and swarms: Flame Ring melts what is round you, Tide Wave washes away what is ahead
    const C = P.cast;
    if (C?.fired && !C.t3) { C.t3 = true; this.thirdSpell(C.sp); }
    // your staff swats a swarm in reach (a wide sweep: in front or to the side)
    const A = P.atk;
    if (A && A.t >= A.def.wind - 0.05 && A.t < A.def.wind + A.def.act + 0.05) {
      const fx = Math.sin(P.face), fz = Math.cos(P.face);
      for (const s of [...T.swarms]) {
        if (A.hits.has(s)) continue;
        const dx = s.x - P.x, dz = s.z - P.z, d = Math.hypot(dx, dz) || 0.01;
        if (d < A.def.reach + 1.1 && (dx * fx + dz * fz) / d > -0.3) { A.hits.add(s); this.popSwarm(s); }
      }
    }
    // the swarms
    const M = MOVES3.swarm, sp = T.phase === 2 ? M.speed2 : M.speed;
    for (const s of [...T.swarms]) {
      s.life -= dt; s.lost -= dt; s.ph += dt;
      if (s.tg !== P && !this.friends.includes(s.tg)) s.tg = P; // (its creature is gone: you instead)
      if (s.lost <= 0) s.yaw = turnTo(s.yaw, Math.atan2(s.tg.x - s.x, s.tg.z - s.z), dt * M.turn);
      s.x += Math.sin(s.yaw) * sp * dt; s.z += Math.cos(s.yaw) * sp * dt;
      this.keepOnSummit(s, 0.8);
      const gy = heightAt(s.x, s.z);
      s.obj.position.set(s.x, gy + 1.15 + Math.sin(s.ph * 3) * 0.15, s.z);
      const pa = s.pts.geometry.attributes.position;
      for (let j = 0; j < pa.count; j++) { const a = s.ph * (4 + (j % 5)) + j * 1.7, r = 0.35 + 0.25 * Math.sin(s.ph * 2 + j); pa.setXYZ(j, Math.cos(a) * r, Math.sin(a * 1.3 + j) * 0.3, Math.sin(a) * r); }
      pa.needsUpdate = true;
      for (const b of [...this.shots]) if (b.from === 'player' && Math.hypot(b.x - s.x, b.z - s.z) < M.r + b.r + 0.2) { this.popSwarm(s); break; }
      if (!T.swarms.includes(s)) continue;
      // it reaches you: a burst of stings (block it from the front; rolling through it, it loses you a moment)
      if (Math.hypot(P.x - s.x, P.z - s.z) < M.r + PLAYER.r) {
        const res = this.hurtPlayer(M.dmg, { x: Math.sin(s.yaw) * 0.6, z: Math.cos(s.yaw) * 0.6 }, { from: { x: s.x - Math.sin(s.yaw) * 0.5, z: s.z - Math.cos(s.yaw) * 0.5 }, weight: 18, by: { who: 'third', kind: 'swarm' } });
        if (res === 'miss') { if (P.roll > 0 && s.lost <= 0) s.lost = M.lost; }
        else { this.stingBurst(s, false); continue; }
      }
      // it reaches a creature: every creature round it is stung (a crowd pays for standing together)
      const f = this.friends.find((q) => Math.hypot(q.x - s.x, q.z - s.z) < M.r + (q.def?.r ?? 0.5));
      if (f) { this.stingBurst(s, true); continue; }
      if (s.life <= 0) this.popSwarm(s, true);
    }
  },

  /** A swarm bursts into stings where it is. */
  stingBurst(s, creature) {
    const M = MOVES3.swarm, P = this.player;
    this.fx.poof(s.x, heightAt(s.x, s.z) + 1.1, s.z, 0xffd040, 18, 0.07, 3.5);
    sfx('buzz', s);
    if (creature) {
      for (const f of [...this.friends]) if (Math.hypot(f.x - s.x, f.z - s.z) < M.splash) this.hurtFriend(f, M.creature);
      if (Math.hypot(P.x - s.x, P.z - s.z) < M.splash * 0.7) this.hurtPlayer(M.dmg, null, { from: { x: s.x, z: s.z }, weight: 18, by: { who: 'third', kind: 'swarm' } });
    }
    this.removeSwarm(s);
  },

  /** A swarm scattered (swatted, burnt, washed away) or tired out: a harmless puff. */
  popSwarm(s, tired = false) {
    this.fx.poof(s.x, heightAt(s.x, s.z) + 1.1, s.z, tired ? 0xc8a050 : 0xffe080, tired ? 8 : 14, 0.06, tired ? 1.5 : 3);
    if (!tired) sfx('poof', s);
    this.removeSwarm(s);
  },

  removeSwarm(s) {
    const T = this.third;
    this.scene.remove(s.obj); s.pts.geometry.dispose();
    T.swarms = T.swarms.filter((q) => q !== s);
  },

  /** Your spell went off: amber and swarms in its reach are cleared. */
  thirdSpell(sp) {
    const T = this.third, P = this.player;
    if (sp.kind === 'ring') {
      for (const p of T.pools) if (Math.hypot(p.x - P.x, p.z - P.z) < sp.radius + p.r * 0.6) { p.life = Math.min(p.life, p.t + 0.5); this.fx.poof(p.x, heightAt(p.x, p.z) + 0.3, p.z, 0xff8030, 10, 0.1, 2.5); }
      for (const s of [...T.swarms]) if (Math.hypot(s.x - P.x, s.z - P.z) < sp.radius + 0.8) this.popSwarm(s);
    } else if (sp.kind === 'wave') {
      const inCone = (x, z, extra) => { const dx = x - P.x, dz = z - P.z, d = Math.hypot(dx, dz); return d < sp.radius + extra && (d < 1.2 || Math.abs(angDiff(Math.atan2(dx, dz), P.face)) < sp.cone + 0.25); };
      for (const p of T.pools) if (inCone(p.x, p.z, p.r * 0.5)) { p.life = Math.min(p.life, p.t + 0.5); this.fx.poof(p.x, heightAt(p.x, p.z) + 0.3, p.z, 0x8ad8f0, 10, 0.1, 2.5); }
      for (const s of [...T.swarms]) if (inCone(s.x, s.z, 0.8)) this.popSwarm(s);
    }
  },

  clearAmber() {
    const T = this.third;
    if (!T) return;
    for (const p of T.pools) { this.scene.remove(p.obj); p.obj.material.dispose(); }
    for (const s of T.swarms) { this.scene.remove(s.obj); s.pts.geometry.dispose(); }
    T.pools = []; T.swarms = [];
  },

  // ---------- her moves from afar ----------

  /** The one of you (and your creatures) with the most of the others close round it: { who, n }. */
  thirdCrowd(r) {
    const P = this.player, all = [P, ...this.friends];
    let best = { who: P, n: 0 };
    for (const a of all) {
      const n = all.filter((b) => Math.hypot(a.x - b.x, a.z - b.z) < r).length;
      if (n > best.n) best = { who: a, n };
    }
    return best;
  },

  /** Amber globs lobbed in an arc: one where you are heading, the rest round you (and on your creatures). */
  thirdLob(p2) {
    const T = this.third, P = this.player, M = MOVES3.lob, wk = this.windK;
    const spots = [[P.x + P.vx * 0.55, P.z + P.vz * 0.55]];
    for (const f of this.friends.slice(0, 2)) spots.push([f.x, f.z]);
    const n = p2 ? M.n2 : M.n;
    for (let i = 0; spots.length < n; i++) { const a = Math.random() * Math.PI * 2, r = 2.6 + Math.random() * 1.6; spots.push([P.x + Math.cos(a) * r, P.z + Math.sin(a) * r]); }
    sfx('glob', T);
    for (const s of spots.slice(0, n)) {
      const o = { x: s[0], z: s[1] };
      this.keepOnSummit(o, 1.2);
      const x = o.x, z = o.z, x0 = T.x, z0 = T.z, y0 = heightAt(x0, z0) + 2.3, y1 = heightAt(x, z), dur = M.fall * wk;
      const glob = new THREE.Mesh(globGeo(), toon(AMBER_C, { emissive: 0x8a4a00, glow: 1.6, rough: 0.2 }));
      this.fx.add(glob, dur, (e) => { const k = e.t / e.life; glob.position.set(x0 + (x - x0) * k, y0 + (y1 - y0) * k + Math.sin(k * Math.PI) * 4.5, z0 + (z - z0) * k); });
      this.fx.warn(x, y1, z, M.r, dur, () => {
        if (this.state !== 'play' || T.state !== 'duel') return;
        sfx('glob', { x, z });
        this.fx.ring(x, y1, z, M.r + 0.3, AMBER_C, 0.3);
        // (from above: no guard stops it; step out of the circle)
        if (Math.hypot(this.player.x - x, this.player.z - z) < M.r + PLAYER.r) this.hurtPlayer(M.dmg, null, { unblockable: true, by: { who: 'third', kind: 'circle' } });
        for (const f of [...this.friends]) if (Math.hypot(f.x - x, f.z - z) < M.r + (f.def?.r ?? 0.5)) this.hurtFriend(f, M.dmg);
        this.amberPool(x, z);
      }, 0xffa020);
    }
  },

  /** A swarm (or two) of bees from her hat: slow, it follows its target; whoever stands in amber first. */
  thirdSwarm(i) {
    const T = this.third, P = this.player, M = MOVES3.swarm;
    const fr = this.friends;
    let tg = fr.find((f) => this.stickyAt(f.x, f.z) < 1) || (this.stickyAt(P.x, P.z) < 1 ? P : null);
    if (!tg) tg = fr.length && (i > 0 || Math.random() < 0.4) ? this.thirdCrowd(3).who : P;
    if (i > 0 && tg === P && fr.length) tg = fr[Math.floor(Math.random() * fr.length)];
    const g = new THREE.Group();
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(18 * 3), 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xffc830, size: 0.16, sizeAttenuation: true, depthWrite: false }));
    const pts2 = new THREE.Points(geo, new THREE.PointsMaterial({ color: 0x2a2018, size: 0.1, sizeAttenuation: true, depthWrite: false }));
    pts2.position.y = 0.04;
    const haze = new THREE.Mesh(sharedGeo('t3Haze', () => new THREE.SphereGeometry(0.7, 10, 8)), new THREE.MeshBasicMaterial({ color: 0xffb030, transparent: true, opacity: 0.16, depthWrite: false }));
    g.add(pts, pts2, haze);
    const a = Math.atan2(tg.x - T.x, tg.z - T.z) + (i ? 0.8 * (i % 2 ? 1 : -1) : 0);
    const s = { x: T.x + Math.sin(a) * 1.2, z: T.z + Math.cos(a) * 1.2, yaw: a, tg, life: M.life, lost: 0, ph: i * 1.3, obj: g, pts };
    g.position.set(s.x, heightAt(s.x, s.z) + 1.2, s.z);
    this.scene.add(g);
    T.swarms.push(s);
  },

  /** The honey burst: a big circle where most of you stand together (a second on you at half health). */
  thirdBurst(p2) {
    const T = this.third, P = this.player, M = MOVES3.burst, wk = this.windK;
    const crowd = this.thirdCrowd(M.r);
    const spots = [[crowd.who.x, crowd.who.z]];
    if (crowd.who !== P && crowd.n >= 2) this.tipOnce('clump', t('tip.clump'));
    if (p2) spots.push(crowd.who !== P ? [P.x, P.z] : [P.x + P.vx * 0.6 + (Math.random() - 0.5) * 3, P.z + P.vz * 0.6 + (Math.random() - 0.5) * 3]);
    for (const [sx, sz] of spots) {
      const o = { x: sx, z: sz };
      this.keepOnSummit(o, 2);
      const x = o.x, z = o.z, y = heightAt(x, z);
      this.fx.warn(x, y, z, M.r, M.fill * wk, () => {
        if (this.state !== 'play' || T.state !== 'duel') return;
        this.fx.ring(x, y, z, M.r + 0.4, 0xffa030, 0.4);
        this.fx.poof(x, y + 0.6, z, 0xffd060, 16, 0.12, 4);
        sfx('boom', { x, z });
        this.shake = Math.max(this.shake, 0.15);
        if (Math.hypot(this.player.x - x, this.player.z - z) < M.r + PLAYER.r) this.hurtPlayer(M.dmg, null, { unblockable: true, by: { who: 'third', kind: 'circle' } });
        for (const f of [...this.friends]) if (Math.hypot(f.x - x, f.z - z) < M.r + (f.def?.r ?? 0.5)) this.hurtFriend(f, M.dmg);
        this.amberPool(x, z, 2.6);
      }, 0xff7a20);
    }
  },

  thirdYields() {
    const T = this.third;
    T.state = 'yielded'; T.mode = null; T.hp = 0; T.mv = null; T.model.swing = null; T.shell = 0; T.model.shellK = 0; T.model.buzz = 0; T.model.guard = 0;
    for (const s of this.shots) this.scene.remove(s.obj);
    this.shots = [];
    this.fx.clear();
    this.clearAmber();
    for (const f of this.foes) if (f.minion && f.alive) this.foeDown(f);
    T.model.kneel = true; // a bow: kneeling
    this.player.lock = null;
    this.hud.banner(t('banner.humbled'), 'kindled', 3.4);
    this.hud.setBoss(null);
    sfx('win');
    this.releaseSoul(T.x, T.z, 14);
    this.dialog(t('third.name'), [t('third.end1'), t('third.end2'), t('third.end3')], () => {
      this.save.third = true;
      this.setThirdDuel(false);
      this.setThirdWalls(false);
      this.store();
      // (phase 2: the army's side sends her to her altar; the gear's side gives what she leaves you)
      this.rivalYielded?.('third');
      this.rivalReward?.('third');
      this.state = 'win';
      this.input.setMouseLook(false);
      this.hud.menu({ cls: 'win', title: t('win3.title'), text: `${t('win3.text')}<br><br>${t('win.stats', { s: this.save.collected, f: this.save.faded })}`,
        items: [{ label: t('win.ok'), cls: 'primary', act: () => this.resume() }, ...(couch?.back ? [{ label: t('pause.back'), act: () => this.backToIsland() }] : [])] });
      this.say(`${t('win3.title')} ${t('win3.text')}`);
    });
  },
};
