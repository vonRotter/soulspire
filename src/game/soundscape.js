import { t, addStrings } from '../core/i18n.js';
import { sound, setSound, listener, music, duckMusic, transpose, ambience, beacons, step as footstep, tick, wake, sfx, rumble, voice } from '../core/audio.js';
import { SHRINES, WELLS, ALTARS } from './layout.js';
import { regionAt, shapeAt, onDeck, inWater, inLibrary, inRead } from './terrain.js';
import { inTower, floorAt, indoors } from './towermap.js';

// What the game sounds like, from where you are and what goes on: which music and which air (core/audio.js does the
// playing), footsteps by what is underfoot, and the things you can find by ear. Once a frame, behind menus too.
// Nothing here is the only sign of anything: every sound goes with something you can see.

addStrings({
  en: {
    'snd.title': 'Sound', 'snd.music': 'Music', 'snd.fx': 'Effects', 'snd.amb': 'Wind and water', 'snd.on': 'All sound: on', 'snd.off': 'All sound: off',
    'snd.rumble.on': 'Controller shakes: on', 'snd.rumble.off': 'Controller shakes: off', 'snd.hint': 'Left is quieter, right is louder.',
  },
  no: {
    'snd.title': 'Lyd', 'snd.music': 'Musikk', 'snd.fx': 'Effekter', 'snd.amb': 'Vind og vann', 'snd.on': 'All lyd: på', 'snd.off': 'All lyd: av',
    'snd.rumble.on': 'Kontrolleren rister: på', 'snd.rumble.off': 'Kontrolleren rister: av', 'snd.hint': 'Venstre er lavere, høyre er høyere.',
  },
});

const STRIDE = { you: 1.9, warden: 2.1, moss: 1.5, lampling: 1.1, toll: 1.0, horn: 1.3, rival: 1.9 };
const GROUND = { grass: 'grass', meadow: 'grass', road: 'stone', stone: 'stone', flag: 'stone', wood: 'wood' };

export const SoundMixin = {
  /** The Sound page (title and pause): three volumes, everything on or off, the controller's shaking. */
  showSound(back, index = 0) {
    const page = (i) => this.showSound(back, i);
    const bar = (k, i) => {
      const n = Math.round(sound[k] * 5), set = (d) => { setSound({ [k]: Math.min(5, Math.max(0, n + d)) / 5 }); if (k === 'fx') sfx('hit'); page(i); };
      return { html: `<span class="vol">${t(`snd.${k}`)} <i>${'■'.repeat(n)}${'□'.repeat(5 - n)}</i></span>`, act: () => set(n === 5 ? -5 : 1), side: set };
    };
    this.hud.menu({ title: t('snd.title'), text: t('snd.hint'), index, back, items: [
      bar('music', 0), bar('fx', 1), bar('amb', 2),
      { label: t(sound.muted ? 'snd.off' : 'snd.on'), act: () => { setSound({ muted: !sound.muted }); page(3); } },
      { label: t(sound.rumble ? 'snd.rumble.on' : 'snd.rumble.off'), act: () => { setSound({ rumble: !sound.rumble }); rumble(0.5, 0.5, 200); page(4); } },
      { label: t('controls.close'), cls: 'primary', act: back },
    ] });
  },

  /** What is underfoot at (x, z), as a footstep. */
  underfoot(x, z) {
    if (inTower(x)) return 'stone';
    if ((this.stickyAt?.(x, z) ?? 1) < 1) return 'amber';
    if (onDeck(x, z)) return 'wood';
    if (inWater(x, z)) return 'water';
    return GROUND[shapeAt(x, z)?.ground] || 'grass';
  },

  /** The rival you fight now, or null. */
  duelNow() { return [this.boss, this.quill, this.third, this.keeper, this.echo].find((B) => B?.state === 'duel') || null; },

  /** What should play here and now: [piece or null, its level, the air]. */
  soundPlace() {
    const P = this.player, S = this.state, mood = this.moodId, day = mood === 'home' ? 'morning' : mood === 'light' ? 'night' : 'hub';
    if (S === 'title' || S === 'god') return [mood || 'hub', 1, day];
    if (S === 'ending' || S === 'win' || this.keeper?.state === 'after') return [this.save.spire?.choice || null, 1, day];
    if (S === 'fade') return [null, 1, 'none'];
    const B = this.duelNow(), tower = inTower(P.x), f = tower ? floorAt(P.x) : null, reg = tower ? 'tower' : regionAt(P.x, P.z);
    const air = tower ? (indoors(P.x, P.z) && !f.crown ? 'tower' : 'crown') : inLibrary(P.x, P.z) || inRead(P.x, P.z) ? 'hall' : reg === 'hub' ? day : reg;
    if (B) return [B === this.boss ? 'morrow' : B === this.quill ? 'quill' : B === this.third ? 'third' : B === this.keeper ? 'alma' : 'echo', B.phase || 1, tower ? 'tower' : 'duel'];
    const G = this.beastNow(); if (G) return ['beast', G.phase || 1, 'duel'];
    transpose(tower && !f.crown ? [0, 2, 5][f.i] : 0); // (her tune, higher on each floor)
    if (f?.crown) return [this.save.spire?.choice || 'crown', 1, air];
    return [reg === 'hub' && mood ? mood : reg, 1, air];
  },

  /** Once a frame (from the loop, with the frame's own time). */
  soundFrame(dt) {
    const c = this.camera.position, P = this.player, S = this.state, Q = (this.snd ??= { t: 0, walk: 0, x: P.x, z: P.z });
    if (this.input.usedPad && (Q.wake = (Q.wake || 0) - dt) <= 0) { Q.wake = 1; wake(); } // (a controller's button may start the sound, where the browser lets it)
    const f = this.camera.getWorldDirection(this.sndDir ??= this.camera.position.clone());
    listener(c.x, c.z, Math.atan2(-f.x, -f.z));
    if ((Q.t -= dt) <= 0) {
      Q.t = 0.25;
      const [piece, level, air] = this.soundPlace(), menu = !!this.hud.menuState && S === 'pause';
      music(piece, level);
      // quiet by a fire, in a menu, and when something is after you out in the vale (its steps and its tells come first)
      const fire = SHRINES.some((s) => this.save.lit?.[s.id] && Math.hypot(P.x - s.x, P.z - s.z) < (P.rest ? 6 : 7)), duel = !!this.duelNow() || !!this.beastNow();
      const chased = !duel && this.foes.some((e) => e.alive && e.state !== 'idle' && e.state !== 'home' && Math.hypot(e.x - P.x, e.z - P.z) < 16);
      const play = S === 'play' || S === 'dialog' || S === 'pause';
      duckMusic(!play ? 1 : menu ? 0.35 : S === 'dialog' ? 0.5 : duel ? 1 : fire ? 0.12 : chased ? 0.2 : 1);
      ambience(air, menu ? 0.5 : 1);
      beacons(play ? this.soundSpots() : [], menu ? 0.4 : 1);
    }
    if (S === 'play' && !this.hitStop) this.soundSteps(dt);
    tick();
  },

  /** What can be found by ear: lit fires, wells that are not yours yet, altars that wait, souls you left behind. */
  soundSpots() {
    const out = [], s = this.save, P = this.player, near = (q, r) => Math.hypot(q.x - P.x, q.z - P.z) < r;
    for (const q of SHRINES) if (s.lit?.[q.id] && near(q, 24)) out.push({ id: `f-${q.id}`, kind: 'fire', x: q.x, z: q.z });
    for (const q of WELLS) if (s.wells?.[q.id] !== 'me' && near(q, 34)) out.push({ id: `w-${q.id}`, kind: 'well', x: q.x, z: q.z });
    for (const q of ALTARS) if (s.altars?.[q.rival] === 'yielded' && near(q, 36)) out.push({ id: `a-${q.id}`, kind: 'altar', x: q.x, z: q.z });
    if (s.pile && near(s.pile, 34)) out.push({ id: 'pile', kind: 'souls', x: s.pile.x, z: s.pile.z });
    return out;
  },

  /** Footsteps: yours, and those of what walks near you (a Stonewarden's you hear before you see it). */
  soundSteps(dt) {
    const P = this.player, Q = this.snd, d = Math.hypot(P.x - Q.x, P.z - Q.z); Q.x = P.x; Q.z = P.z;
    if (d < 2 && !(P.roll > 0) && Math.hypot(P.vx, P.vz) > 0.5) { if ((Q.walk += d) > STRIDE.you) { Q.walk = 0; footstep(this.underfoot(P.x, P.z), P, 0.55); } }
    const walkers = [...this.foes.filter((e) => e.alive && STRIDE[e.kind]).map((e) => [e, e.kind]), ...[this.duelNow()].filter(Boolean).map((B) => [B, 'rival'])];
    for (const [e, kind] of walkers) {
      const ed = Math.hypot(e.x - (e.sx ?? e.x), e.z - (e.sz ?? e.z)); e.sx = e.x; e.sz = e.z;
      if (ed > 1 || Math.hypot(e.x - P.x, e.z - P.z) > 20) continue;
      if ((e.swalk = (e.swalk || 0) + ed) > STRIDE[kind]) { e.swalk = 0; footstep(kind === 'warden' ? 'heavy' : this.underfoot(e.x, e.z), e, kind === 'warden' ? 0.9 : 0.5); }
    }
    // now and then one of your creatures says something
    if ((Q.chat = (Q.chat ?? 9) - dt) <= 0) { Q.chat = 9 + Math.random() * 14; const c = this.friends[Math.floor(Math.random() * this.friends.length)]; if (c && !this.duelNow()) voice(c.kind, c); }
  },
};
