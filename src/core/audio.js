import { Music } from './music.js';
import * as mouth from './talk.js';
import { RATE, INSTRUMENTS, sample, seeded, makeAll, samplesMade } from './instruments.js';

// All the game's sound, made in code (WebAudio): no files to load.
//   sfx(name, at)      an effect; at: where it happens ({ x, z }: panned and faded as heard from the camera), or none
//   step(ground, at)   a footstep; voice(kind, at, mood)  a creature's or a foe's voice
//   music(id, level), duckMusic(k)    what plays (music.js); ambience(id, k)   wind, water, birds (AIRS below)
//   beacons(list)      things to find by ear: a fire, a well, an altar, your lost souls
//   listener(x, z, yaw), tick()   once a frame; rumble(strong, weak, ms)   the pad shakes
//   sound              the settings (volumes, mute, vibration), kept in this browser; setSound({ ... }) changes them
// Every sound goes to one of three volumes (music, effects, ambience), and those through one limiter.

let ctx = null, master = null, bus = null, mus = null, noiseBuf = null, live = 0, made = 0;
export let muted = false;
const KEY = 'soulspire.sound';
export const sound = { music: 0.8, fx: 0.8, amb: 0.8, muted: false, rumble: true };
try { Object.assign(sound, JSON.parse(localStorage.getItem(KEY)) || {}); muted = !!sound.muted; } catch { /* the usual settings */ }
const curve = (v) => v * v * 1.6;

/** The graph from the three volumes to the speakers (also used for the offline renders in tests/sound.mjs). */
export function buildBuses(c) {
  const m = c.createGain(), lim = c.createDynamicsCompressor(), b = {};
  lim.threshold.value = -12; lim.knee.value = 8; lim.ratio.value = 8; lim.attack.value = 0.004; lim.release.value = 0.18;
  // (the limiter adds some gain of its own: the trim after it keeps the loudest fight at the highest volumes from clipping)
  const trim = c.createGain(); trim.gain.value = 0.88; m.connect(lim); lim.connect(trim); trim.connect(c.destination);
  for (const k of ['music', 'fx', 'amb']) { b[k] = c.createGain(); b[k].gain.value = curve(sound[k]); b[k].connect(m); }
  m.gain.value = muted ? 0 : 0.8;
  return { master: m, bus: b };
}
function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC({ latencyHint: 'interactive' });
  ({ master, bus } = buildBuses(ctx));
  mus = new Music(ctx, bus.music);
  makeAll();
  return ctx;
}
/** (tests/sound.mjs: make the effects and the ambience in another context, offline.) */
export function useContext(c, seed = 1) { const was = { ctx, master, bus, mus, noiseBuf, live, air, air0: airs }; live = 0; ctx = c; noiseBuf = null; air = null; airs = {}; for (const k in lastAt) delete lastAt[k]; rnd = seeded(seed); ({ master, bus } = buildBuses(c)); mus = new Music(c, bus.music, { seed }); return { music: mus, bus, restore() { ({ ctx, master, bus, mus, noiseBuf, live } = was); air = was.air; airs = was.air0; rnd = Math.random; } }; }
export const wake = () => { const c = ensure(); if (c && c.state === 'suspended') c.resume?.(); };
addEventListener('pointerdown', wake);
addEventListener('keydown', wake);
document.addEventListener('visibilitychange', () => { if (!ctx) return; if (document.hidden) ctx.suspend?.(); else ctx.resume?.(); });
let rnd = Math.random;
const ready = () => ctx && !muted && (ctx.state === 'running' || ctx.startRendering);

export function setSound(o) {
  Object.assign(sound, o); muted = !!sound.muted;
  try { localStorage.setItem(KEY, JSON.stringify(sound)); } catch { /* not kept */ }
  if (!ctx) return;
  const t = ctx.currentTime;
  master.gain.setTargetAtTime(muted ? 0 : 0.8, t, 0.03);
  for (const k of ['music', 'fx', 'amb']) bus[k].gain.setTargetAtTime(curve(sound[k]), t, 0.03);
}
export function setMuted(m) { setSound({ muted: !!m }); }

// ---------- one voice ----------

function noise() {
  if (noiseBuf) return noiseBuf;
  const n = RATE * 2, r = seeded(77); noiseBuf = ctx.createBuffer(1, n, RATE);
  const ch = noiseBuf.getChannelData(0); for (let i = 0; i < n; i++) ch[i] = r() * 2 - 1;
  return noiseBuf;
}
const count = (src, ...rest) => { live++; made++; src.onended = () => { live--; for (const q of [src, ...rest]) q.disconnect(); }; };

/** A tone or a breath of noise: f (to f2), d seconds, v loud, at: later by so much. Into out. */
function tone(out, { f = 440, f2 = null, d = 0.15, type = 'sine', v = 0.2, at = 0, noise: nz = false, q = 1.2, att = 0.01 }) {
  const c = ctx, t0 = c.currentTime + at, g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(v, t0 + Math.min(att, d * 0.5)); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  let src;
  if (nz) {
    src = c.createBufferSource(); src.buffer = noise(); src.loop = true;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = q; bp.frequency.setValueAtTime(Math.min(f, 9000), t0);
    if (f2) bp.frequency.exponentialRampToValueAtTime(f2, t0 + d);
    src.connect(bp); bp.connect(g); count(src, bp, g); src.start(t0, rnd() * 1.5);
  } else {
    src = c.createOscillator(); src.type = type; src.frequency.setValueAtTime(f, t0);
    if (f2) src.frequency.exponentialRampToValueAtTime(f2, t0 + d);
    src.connect(g); count(src, g); src.start(t0);
  }
  g.connect(out); src.stop(t0 + d + 0.02);
  return t0 + d + 0.02;
}
/** An instrument's note as an effect. */
function note(out, ins, f, { v = 0.3, at = 0, d = 1 } = {}) {
  const c = ctx, t0 = c.currentTime + at, buf = sample(c, ins); if (!buf) return t0;
  const s = c.createBufferSource(), g = c.createGain();
  s.buffer = buf; s.playbackRate.value = f ? f / INSTRUMENTS[ins].base : 1;
  g.gain.setValueAtTime(v * INSTRUMENTS[ins].gain, t0); g.gain.setTargetAtTime(0, t0 + d * 0.6, d * 0.15);
  s.connect(g); g.connect(out); count(s, g); s.start(t0); s.stop(t0 + d + 0.2);
  return t0 + d + 0.2;
}

// ---------- where it comes from ----------

const ear = { x: 0, z: 0, rx: 1, rz: 0, fx: 0, fz: -1 };
/** The camera: where the listener stands, and yaw (camYaw: it looks along -sin, -cos). */
export function listener(x, z, yaw) { ear.x = x; ear.z = z; ear.fx = -Math.sin(yaw); ear.fz = -Math.cos(yaw); ear.rx = Math.cos(yaw); ear.rz = -Math.sin(yaw); }
/** How a sound at (x, z) is heard: pan (-1 left, 1 right), gain, and whether it is behind. (Exported for the tests.) */
export function heard(x, z, far = 34) {
  const dx = x - ear.x, dz = z - ear.z, d = Math.hypot(dx, dz) || 0.01, side = (dx * ear.rx + dz * ear.rz) / d, ahead = (dx * ear.fx + dz * ear.fz) / d;
  // (the wizard stands some six metres in front of the camera: up to there it is at full strength)
  const near = Math.max(0, d - 7);
  return { d, pan: side * Math.min(1, d / 5) * 0.85, gain: Math.max(0, 1 / (1 + (near / 8) ** 1.4) - 0.03) * Math.min(1, Math.max(0, (far - d) / 6)), behind: ahead < -0.25 };
}
/** The way out for one effect: straight to the effects' volume, or placed. Null when too far to hear. */
function place(at, to = bus.fx, vol = 1, far) {
  if (!at) { if (vol === 1) return { out: to, done() {} }; const g = ctx.createGain(); g.gain.value = vol; g.connect(to); return { out: g, done(t) { free(g, t); } }; }
  const h = heard(at.x, at.z, far); if (h.gain * vol < 0.02) return null;
  const g = ctx.createGain(), p = ctx.createStereoPanner(); g.gain.value = h.gain * vol; p.pan.value = h.pan; p.connect(to);
  let lp = null;
  if (h.behind || h.d > 16) { lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = h.behind ? 2600 : 5200 - h.d * 90; g.connect(lp); lp.connect(p); } else g.connect(p);
  return { out: g, done(t) { free(g, t); free(p, t); if (lp) free(lp, t); } };
}
const trash = [];
const free = (n, t) => trash.push([t + 0.3, n]);

// ---------- the effects ----------

const T = tone, N = note;
const SFX = {
  ember: (o) => [T(o, { f: 600, f2: 900, d: 0.14, type: 'triangle', v: 0.24 }), T(o, { f: 1800, d: 0.12, noise: true, v: 0.25 })],
  bubble: (o) => [T(o, { f: 380, f2: 760, d: 0.14, v: 0.2 })],
  ring: (o) => [T(o, { f: 220, f2: 90, d: 0.45, type: 'sawtooth', v: 0.2 }), T(o, { f: 900, d: 0.4, noise: true, v: 0.4 })],
  wave: (o) => [T(o, { f: 500, f2: 900, d: 0.5, noise: true, v: 0.5 }), T(o, { f: 180, f2: 120, d: 0.4, v: 0.15 })],
  hit: (o) => [T(o, { f: 300, f2: 110, d: 0.13, type: 'triangle', v: 0.38 }), T(o, { f: 1300, f2: 600, d: 0.09, noise: true, v: 0.6 })],
  hurt: (o) => [T(o, { f: 360, f2: 140, d: 0.28, type: 'sawtooth', v: 0.3 }), T(o, { f: 90, f2: 50, d: 0.2, v: 0.22 }), T(o, { f: 800, f2: 350, d: 0.14, noise: true, v: 0.45 })],
  dodge: (o) => [T(o, { f: 1300, f2: 600, d: 0.2, noise: true, v: 0.38 })],
  soul: (o) => [N(o, 'bell', 880, { v: 0.16, d: 0.7 }), N(o, 'bell', 1318.5, { v: 0.14, at: 0.07, d: 0.8 })],
  summon: (o) => [523, 659, 784, 1046].map((f, i) => N(o, 'harp', f, { v: 0.24, at: i * 0.07, d: 0.9 })),
  poof: (o) => [T(o, { f: 1400, d: 0.25, noise: true, v: 0.2 }), T(o, { f: 660, f2: 990, d: 0.2, v: 0.09 })],
  // the tells. Gold (raise your guard): bright and high, two notes going up, then a clear ring as it flashes. Red
  // (roll): low and rough, going down, then a hard double knock as it flares. On the ground: a hollow rising hum
  gold: (o) => [N(o, 'bell', 783.99, { v: 0.2, d: 0.35 }), N(o, 'bell', 1174.7, { v: 0.2, at: 0.1, d: 0.5 })],
  glint: (o) => [N(o, 'bell', 2093, { v: 0.32, d: 0.5 }), T(o, { f: 4186, d: 0.12, v: 0.05 })],
  red: (o) => [[196, 0.34], [207, 0.26], [98, 0.2]].map(([f, v]) => T(o, { f, f2: f * 0.62, d: 0.5, type: 'sawtooth', v, att: 0.05 })).concat(T(o, { f: 620, f2: 300, d: 0.45, noise: true, v: 0.5, att: 0.08 })),
  redcue: (o) => [0, 0.09].map((at) => T(o, { f: 294, f2: 130, d: 0.1, type: 'square', v: 0.4, at })).concat(T(o, { f: 900, f2: 500, d: 0.16, noise: true, v: 0.6 })),
  floor: (o) => [T(o, { f: 247, f2: 370, d: 0.6, type: 'triangle', v: 0.34, att: 0.12 }), T(o, { f: 494, f2: 740, d: 0.55, v: 0.12, att: 0.15 })],
  hollow: (o) => [T(o, { f: 247, f2: 370, d: 0.7, type: 'triangle', v: 0.28, att: 0.12 }), N(o, 'glass', 987.8, { v: 0.2, at: 0.1, d: 1 }), N(o, 'glass', 1479.98, { v: 0.14, at: 0.25, d: 1 })],
  warn: (o) => [T(o, { f: 440, f2: 470, d: 0.3, type: 'triangle', v: 0.1 })],
  shots: (o) => [T(o, { f: 520, f2: 780, d: 0.45, type: 'triangle', v: 0.3, att: 0.15 }), T(o, { f: 2400, d: 0.4, noise: true, v: 0.12, att: 0.2 })],
  shrine: (o) => [392, 523.25, 659.25, 783.99].map((f, i) => N(o, 'bell', f, { v: 0.2, at: i * 0.12, d: 1.6 })),
  fade: (o) => [392, 330, 262, 196].map((f, i) => N(o, 'harp', f, { v: 0.24, at: i * 0.18, d: 1.4 })),
  select: (o) => [N(o, 'marimba', 659, { v: 0.2, d: 0.2 })],
  boom: (o) => [T(o, { f: 120, f2: 48, d: 0.45, v: 0.32 }), T(o, { f: 520, f2: 180, d: 0.4, noise: true, v: 0.6 })],
  win: (o) => [523.25, 659.25, 783.99, 1046.5, 1318.5].flatMap((f, i) => [N(o, 'harp', f, { v: 0.26, at: i * 0.12, d: 1.6 }), N(o, 'bell', f, { v: 0.1, at: i * 0.12, d: 1.8 })]),
  block: (o) => [T(o, { f: 1250, f2: 1100, d: 0.2, type: 'triangle', v: 0.24 }), T(o, { f: 2600, d: 0.1, noise: true, v: 0.3 }), T(o, { f: 150, f2: 90, d: 0.12, v: 0.2 })],
  charge: (o) => [T(o, { f: 300, f2: 1100, d: 0.5, noise: true, v: 0.6 }), T(o, { f: 165, f2: 105, d: 0.5, type: 'sawtooth', v: 0.26 })],
  bell: (o) => [N(o, 'gong', 98, { v: 0.3, d: 4 }), N(o, 'gong', 147, { v: 0.16, at: 0.05, d: 3 })],
  swing: (o) => [T(o, { f: 900, f2: 380, d: 0.15, noise: true, v: 0.5 })],
  heavySwing: (o) => [T(o, { f: 560, f2: 200, d: 0.27, noise: true, v: 0.7 })],
  heavyHit: (o) => [T(o, { f: 120, f2: 50, d: 0.22, v: 0.3 }), T(o, { f: 240, f2: 100, d: 0.2, type: 'triangle', v: 0.32 }), T(o, { f: 850, f2: 350, d: 0.17, noise: true, v: 0.7 })],
  crit: (o) => [T(o, { f: 90, f2: 40, d: 0.35, v: 0.36 }), ...[880, 1320].map((f, i) => N(o, 'bell', f, { v: 0.2, at: 0.04 + i * 0.05, d: 0.6 }))],
  parry: (o) => [N(o, 'bell', 1760, { v: 0.4, d: 0.9 }), T(o, { f: 2600, d: 0.16, noise: true, v: 0.12 }), N(o, 'bell', 880, { v: 0.26, at: 0.03, d: 0.8 })],
  guardBreak: (o) => [T(o, { f: 260, f2: 90, d: 0.4, type: 'sawtooth', v: 0.26 }), T(o, { f: 1500, f2: 400, d: 0.3, noise: true, v: 0.5 })],
  // the great beasts: a call that goes through the ground, a snore, claws through earth
  beast: (o) => [T(o, { f: 92, f2: 58, d: 1.5, type: 'sawtooth', v: 0.3, att: 0.25 }), T(o, { f: 138, f2: 84, d: 1.3, type: 'triangle', v: 0.26, att: 0.3 }), T(o, { f: 420, f2: 190, d: 1.4, noise: true, v: 0.4, att: 0.3 })],
  snore: (o) => [T(o, { f: 78, f2: 104, d: 1.1, type: 'sawtooth', v: 0.09, att: 0.4 }), T(o, { f: 300, f2: 480, d: 1.1, noise: true, v: 0.16, att: 0.4 }), T(o, { f: 240, f2: 150, d: 1, noise: true, v: 0.12, at: 1.4, att: 0.3 })],
  dig: (o) => [T(o, { f: 420, f2: 190, d: 0.24, noise: true, v: 0.5, att: 0.04 }), T(o, { f: 95, f2: 60, d: 0.2, v: 0.2 })],
  stagger: (o) => [660, 520, 660, 520].map((f, i) => N(o, 'marimba', f, { v: 0.2, at: i * 0.08, d: 0.2 })),
  notice: (o) => [T(o, { f: 520, f2: 780, d: 0.14, type: 'triangle', v: 0.09 })],
  buzz: (o) => [T(o, { f: 210, f2: 240, d: 0.6, type: 'sawtooth', v: 0.07, att: 0.15 }), T(o, { f: 420, f2: 380, d: 0.5, type: 'square', v: 0.03, att: 0.15 })],
  glob: (o) => [T(o, { f: 260, f2: 120, d: 0.2, v: 0.26 }), T(o, { f: 700, d: 0.12, noise: true, v: 0.3 })],
  gate: (o) => [T(o, { f: 200, f2: 400, d: 0.8, v: 0.12, att: 0.2 }), T(o, { f: 600, d: 0.8, noise: true, v: 0.05, att: 0.2 })],
  // (fifths only: it fits both endings' keys)
  ending: (o) => [349.23, 523.25, 698.46, 1046.5, 1396.9].flatMap((f, i) => [N(o, 'harp', f, { v: 0.24, at: i * 0.22, d: 2 }), N(o, 'bell', f * 2, { v: 0.07, at: i * 0.22 + 0.1, d: 2 })]),
  lampOut: (o) => [T(o, { f: 900, f2: 250, d: 0.5, noise: true, v: 0.13 }), N(o, 'box', 698.5, { v: 0.3, d: 0.8 }), N(o, 'box', 523.25, { v: 0.3, at: 0.14, d: 1 })],
  lampOn: (o) => [N(o, 'box', 523.25, { v: 0.3, d: 0.6 }), N(o, 'box', 698.5, { v: 0.3, at: 0.12, d: 0.9 })],
};
/** How far each tell carries, and what may be left out when too much sounds at once. */
const FAR = { gold: 26, red: 26, glint: 26, redcue: 26, bell: 60, boom: 45, beast: 80, snore: 26, dig: 26 }, LITTLE = new Set(['swing', 'poof', 'dodge', 'select', 'notice']);
export const EFFECTS = Object.keys(SFX);
const lastAt = {};
export const MAX_LIVE = 70;

function play(fn, at, vol, name, far) {
  const now = ctx.currentTime;
  if (now - (lastAt[name] ?? -9) < 0.03 && lastAt[name] <= now) return false; // (the same sound twice in one blow: once)
  if (live > (LITTLE.has(name) || name[0] === '~' ? MAX_LIVE * 0.5 : MAX_LIVE)) return false;
  const p = place(at, bus.fx, vol, far); if (!p) return false;
  lastAt[name] = now;
  p.done(Math.max(...fn(p.out)));
  return true;
}
export function sfx(name, at = null, vol = 1) { if (ready() && SFX[name]) play(SFX[name], at, vol, name, FAR[name]); }

/** A footstep: by what is underfoot (grass, stone, wood, water, amber); heavy: a Stonewarden's. */
const STEPS = {
  grass: (o, k) => [T(o, { f: 1500 * k, f2: 900, d: 0.09, noise: true, v: 0.2, q: 0.7 })],
  stone: (o, k) => [T(o, { f: 1900 * k, d: 0.045, noise: true, v: 0.34, q: 0.9 }), T(o, { f: 260 * k, f2: 150, d: 0.06, type: 'triangle', v: 0.16 })],
  wood: (o, k) => [T(o, { f: 230 * k, f2: 150, d: 0.1, type: 'triangle', v: 0.26 }), T(o, { f: 700, d: 0.06, noise: true, v: 0.3 })],
  water: (o, k) => [T(o, { f: 900 * k, f2: 500, d: 0.2, noise: true, v: 0.26, q: 0.8 }), T(o, { f: 420 * k, f2: 700, d: 0.09, v: 0.05, at: 0.04 })],
  amber: (o, k) => [T(o, { f: 330 * k, f2: 130, d: 0.16, v: 0.16 }), T(o, { f: 600, d: 0.1, noise: true, v: 0.05 })],
  heavy: (o, k) => [T(o, { f: 85 * k, f2: 45, d: 0.2, v: 0.36 }), T(o, { f: 500, f2: 260, d: 0.12, noise: true, v: 0.6 })],
};
export const GROUNDS = Object.keys(STEPS);
export function step(ground, at = null, vol = 1) { if (ready() && STEPS[ground]) { const k = 0.88 + rnd() * 0.24; play((o) => STEPS[ground](o, k), at, vol, `~${ground}${at ? 'f' : ''}`, 20); } }

/** Voices: f to f2 (Hz), n times, gap s apart, by kind; mood: call (it comes, an order), angry (it saw you), hurt, down. */
const VOICES = {
  pup: { f: 620, f2: 880, n: 2, gap: 0.11, d: 0.09, type: 'triangle', v: 0.13 }, moth: { f: 1900, f2: 2300, n: 4, gap: 0.05, d: 0.05, v: 0.05 },
  coal: { f: 150, f2: 105, n: 1, d: 0.42, type: 'sawtooth', v: 0.12, breath: 380 }, wick: { f: 1046, f2: 1318, n: 3, gap: 0.09, d: 0.12, v: 0.08 },
  crab: { f: 2300, f2: 1500, n: 3, gap: 0.06, d: 0.03, type: 'square', v: 0.07 }, fish: { f: 420, f2: 900, n: 2, gap: 0.13, d: 0.12, v: 0.12 },
  shell: { f: 120, f2: 165, n: 1, d: 0.5, type: 'triangle', v: 0.34 }, snail: { f: 740, f2: 560, n: 2, gap: 0.2, d: 0.2, v: 0.09 },
  moss: { f: 260, f2: 170, n: 2, gap: 0.12, d: 0.13, type: 'sawtooth', v: 0.14, breath: 700 }, spit: { f: 340, f2: 560, n: 1, d: 0.26, type: 'square', v: 0.08, breath: 1500 },
  warden: { f: 82, f2: 62, n: 1, d: 0.6, type: 'sawtooth', v: 0.22, breath: 240 }, wisp: { f: 980, f2: 1480, n: 2, gap: 0.16, d: 0.16, v: 0.08 }, toll: { f: 620, f2: 470, n: 2, gap: 0.14, d: 0.12, type: 'triangle', v: 0.14, breath: 1100 }, tome: { f: 150, f2: 230, n: 2, gap: 0.1, d: 0.12, type: 'sawtooth', v: 0.15, breath: 1900 }, horn: { f: 190, f2: 130, n: 3, gap: 0.09, d: 0.12, type: 'sawtooth', v: 0.18, breath: 420 }, lampling: { f: 1318, f2: 1760, n: 2, gap: 0.08, d: 0.07, type: 'triangle', v: 0.08 },
};
const MOOD = { call: [1, 1, 1], angry: [0.85, 1, 1.15], hurt: [1.25, 0.6, 0.8], down: [0.9, 0.45, 0.9] }; // pitch, how far it glides, loudness
export const VOICE_KINDS = Object.keys(VOICES);
export function voice(kind, at = null, mood = 'call') {
  const V = VOICES[kind]; if (!V || !ready()) return;
  const [p, g, l] = MOOD[mood] || MOOD.call, w = 0.94 + rnd() * 0.12, n = mood === 'hurt' || mood === 'down' ? 1 : V.n;
  play((o) => Array.from({ length: n }, (_, i) => T(o, { f: V.f * p * w * (1 + i * 0.06), f2: Math.max(30, V.f * p * w * (1 + (V.f2 / V.f - 1) * (g < 1 ? -g * 0.8 : 1))), d: V.d * (mood === 'down' ? 1.8 : 1), type: V.type || 'sine', v: V.v * l, at: i * (V.gap || 0), att: V.d * 0.2 })).concat(V.breath ? T(o, { f: V.breath * w, f2: V.breath * 0.7, d: V.d * n, noise: true, v: V.v * 0.6 * l }) : []), at, 1, `~v${kind}`, 24);
}

/** Someone says a line in their own wordless voice (talk.js); far: an echo of them. */
export function talk(who, text, far = false) { return ready() ? mouth.talk(ctx, bus.fx, noise(), who, text, { far }) : 0; }
export const hush = mouth.hush, talking = mouth.talking;

// ---------- the air of each place ----------

// wind, water, high (the draught round the tower), hum: how loud each steady sound is; now: what is heard now and then
// (and how many seconds apart, about)
export const AIRS = {
  none: {}, hub: { wind: 0.5, water: 0.16, now: { bird: 13, owl: 34 } }, ruins: { wind: 0.75, water: 0.1, now: { crow: 26, owl: 30, creak: 40 } },
  library: { wind: 0.26, water: 0.5, now: { drip: 7, frog: 19 } }, hall: { wind: 0.1, water: 0.4, now: { drip: 3.5, creak: 26 } },
  terraces: { wind: 0.4, now: { cricket: 6, bird: 18, bee: 16 } }, tower: { wind: 0.16, high: 0.3, hum: 0.4, now: { creak: 22, far: 30 } },
  crown: { wind: 0.55, high: 0.5, hum: 0.25, now: { far: 24 } }, morning: { wind: 0.34, water: 0.12, now: { bird: 4.5 } }, night: { wind: 0.36, water: 0.14, now: { cricket: 5, owl: 24 } }, duel: { wind: 0.22 },
};
const NOW = {
  bird: (o) => { const f = 2100 + rnd() * 900, n = 2 + Math.floor(rnd() * 3); return Array.from({ length: n }, (_, i) => T(o, { f: f * (1 + (rnd() - 0.4) * 0.3), f2: f * (1 + (rnd() - 0.5) * 0.4), d: 0.1 + rnd() * 0.08, v: 0.07, at: i * (0.14 + rnd() * 0.05), att: 0.03 })); },
  owl: (o) => [0, 0.5, 0.72].map((at) => T(o, { f: 392, f2: 360, d: at ? 0.2 : 0.36, v: 0.13, at, att: 0.07 })),
  crow: (o) => [0, 0.32].map((at) => T(o, { f: 620, f2: 470, d: 0.2, type: 'sawtooth', v: 0.035, at, att: 0.05 })).concat(T(o, { f: 1300, d: 0.5, noise: true, v: 0.02 })),
  drip: (o) => { const f = 800 + rnd() * 900; return [[0, 0.16], [0.21, 0.06], [0.44, 0.025]].map(([at, v]) => T(o, { f, f2: f * 1.7, d: 0.09, v, at })); },
  frog: (o) => [0, 0.17, 0.34].map((at) => T(o, { f: 190, f2: 260, d: 0.1, type: 'square', v: 0.03, at })),
  cricket: (o) => { const f = 4000 + rnd() * 500; return Array.from({ length: 6 }, (_, i) => T(o, { f, d: 0.045, v: 0.028, at: i * 0.062 })); },
  bee: (o) => [T(o, { f: 190, f2: 236, d: 1.6, type: 'sawtooth', v: 0.028, att: 0.7 })],
  creak: (o) => [T(o, { f: 210, f2: 150, d: 0.5, type: 'sawtooth', v: 0.022, att: 0.2 }), T(o, { f: 900, f2: 600, d: 0.5, noise: true, v: 0.03, q: 5, att: 0.2 })],
  far: (o) => [N(o, 'gong', 131, { v: 0.16, d: 4 })],
};
let air = null, airs = {}, airNext = {};
function buildAir() {
  const c = ctx, src = c.createBufferSource(); src.buffer = noise(); src.loop = true; src.playbackRate.value = 0.8;
  const layer = (type, f, q) => { const b = c.createBiquadFilter(), g = c.createGain(); b.type = type; b.frequency.value = f; b.Q.value = q; g.gain.value = 0; src.connect(b); b.connect(g); g.connect(bus.amb); return { b, g }; };
  air = { src, wind: layer('bandpass', 380, 0.6), water: layer('bandpass', 1150, 0.5), high: layer('bandpass', 1700, 9) };
  const h = c.createBufferSource(), hg = c.createGain(); h.buffer = sample(c, 'hum'); h.loop = true; hg.gain.value = 0; h.connect(hg); hg.connect(bus.amb); h.start(); air.hum = { g: hg }; air.humSrc = h;
  src.start();
}
/** What the place sounds like (AIRS), k: how loud. The steady sounds slide from one place to the next. */
export function ambience(id, k = 1) { airs.id = AIRS[id] ? id : 'none'; airs.k = k; }
function airTick(t) {
  if (!airs.id) return;
  if (!air) { if (!sample(ctx, 'hum')) return; buildAir(); }
  if (t < (airs.t || 0)) return;
  airs.t = t + 0.25;
  const A = AIRS[airs.id], k = airs.k ?? 1;
  // the wind rises and falls, slowly and never quite the same way
  const gust = 0.62 + 0.26 * Math.sin(t * 0.19) + 0.16 * Math.sin(t * 0.53 + 1) + 0.1 * Math.sin(t * 1.27);
  const set = (l, v) => l.g.gain.setTargetAtTime(v * k, t, 0.8);
  set(air.wind, (A.wind || 0) * gust * 0.3); air.wind.b.frequency.setTargetAtTime(300 + 260 * gust, t, 0.8);
  set(air.water, (A.water || 0) * (0.85 + 0.15 * Math.sin(t * 0.9)) * 0.14);
  set(air.high, (A.high || 0) * gust * 0.12); air.high.b.frequency.setTargetAtTime(1300 + 700 * gust, t, 1.2);
  set(air.hum, (A.hum || 0) * 0.1);
  if (k < 0.2) return;
  for (const [n, every] of Object.entries(A.now || {})) {
    const key = airs.id + n;
    if (airNext[key] === undefined || airNext[key] < t - 30) { airNext[key] = t + every * rnd(); continue; }
    if (t < airNext[key]) continue;
    airNext[key] = t + every * (0.45 + 1.1 * rnd());
    if (live > MAX_LIVE * 0.5) continue;
    const g = ctx.createGain(), p = ctx.createStereoPanner(); g.gain.value = (0.35 + 0.65 * rnd()) * k; p.pan.value = (rnd() * 2 - 1) * 0.8; g.connect(p); p.connect(bus.amb);
    const end = Math.max(...NOW[n](g)); free(g, end); free(p, end);
  }
}

// ---------- found by ear: a fire, a well, an altar, your souls ----------

export const BEACON = { fire: { far: 15, v: 0.5 }, well: { far: 24, v: 0.2 }, altar: { far: 26, v: 0.34 }, souls: { far: 24, v: 0.24 }, max: 4 };
const on = new Map(); let turn = 0;
/** list: [{ id, kind, x, z }]: the nearest few of them sound (each from where it is). Called a few times a second. */
export function beacons(list, k = 1) {
  if (!ready()) return;
  const t = ctx.currentTime; turn++;
  const want = list.map((q) => ({ ...q, d: Math.hypot(q.x - ear.x, q.z - ear.z) })).filter((q) => q.d < BEACON[q.kind].far + 6).sort((a, b) => a.d - b.d).slice(0, BEACON.max);
  for (const q of want) {
    let e = on.get(q.id);
    if (!e) {
      const buf = sample(ctx, q.kind); if (!buf) continue;
      const s = ctx.createBufferSource(), g = ctx.createGain(), p = ctx.createStereoPanner(); s.buffer = buf; s.loop = true; g.gain.value = 0; s.connect(g); g.connect(p); p.connect(bus.amb); s.start(t, rnd() * 2); live++;
      on.set(q.id, (e = { s, g, p }));
    }
    const h = heard(q.x, q.z), B = BEACON[q.kind], f = Math.max(0, 1 - Math.max(0, q.d - 6) / B.far);
    e.g.gain.setTargetAtTime(B.v * f * f * k, t, 0.15); e.p.pan.setTargetAtTime(h.pan, t, 0.1); e.seen = turn;
  }
  for (const [id, e] of on) if (e.seen !== turn) { e.g.gain.setTargetAtTime(0, t, 0.2); e.s.stop(t + 1.2); e.s.onended = () => { live--; e.g.disconnect(); e.p.disconnect(); }; on.delete(id); }
}

// ---------- music, the pad, the clock ----------

export function music(id, level = 1) { if (ctx && ctx.state === 'running') mus.play(id, level); }
export function duckMusic(k) { if (ctx) mus.duck(k); }
export function transpose(n) { if (mus) mus.transpose = n; }

/** A short shake of the gamepad: strong (low), weak (high) 0 to 1, for ms. Only where the pad and the browser can. */
export function rumble(strong, weak, ms) {
  if (!sound.rumble || !navigator.getGamepads) return false;
  const now = performance.now(); if (now < rumble.until && strong + weak <= rumble.s) return false;
  let did = false;
  for (const p of navigator.getGamepads()) { const a = p?.vibrationActuator; if (!a?.playEffect) continue; try { a.playEffect('dual-rumble', { duration: Math.min(ms, 260), startDelay: 0, strongMagnitude: strong, weakMagnitude: weak })?.catch?.(() => {}); did = true; } catch { /* this pad cannot */ } }
  if (did) { rumble.until = now + ms; rumble.s = strong + weak; }
  return did;
}
rumble.until = 0; rumble.s = 0;

/** Once a frame: the next notes, the air, and the used-up nodes thrown away. */
export function tick() {
  if (!ctx || (ctx.state !== 'running' && !ctx.startRendering)) return;
  const t = ctx.currentTime;
  if (!muted) { mus.update(t); airTick(t); }
  for (let i = trash.length - 1; i >= 0; i--) if (trash[i][0] < t) { trash[i][1].disconnect(); trash.splice(i, 1); }
}
export function audioStats() { return { state: ctx?.state || 'none', live, made, music: mus?.live || 0, notes: mus?.notes || 0, waiting: mus?.queue?.length || 0, piece: mus?.id || null, level: mus?.level || 0, air: airs.id || null, beacons: [...on.keys()], trash: trash.length, ducked: mus?.ducked, samples: samplesMade() }; }
