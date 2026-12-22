// The game's own instruments, computed once in code (no files): each is a short mono sample at a low rate. A note is
// then only a buffer source and a gain, which costs the sound card far less than oscillators and filters would.
// Struck and plucked ones ring out by themselves; held ones (flute, reed, choir, strings, hum) are seamless loops: all
// their partials, the slow beating between them and the vibrato fit a whole number of times into the loop.

export const RATE = 22050;
const TAU = Math.PI * 2;
/** The same "random" numbers every time, so that a piece renders the same twice (tests/sound.mjs). */
export function seeded(seed) { let s = seed >>> 0 || 1; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

const shot = (sec, f) => { const n = Math.round(sec * RATE), b = new Float32Array(n); for (let i = 0; i < n; i++) b[i] = f(i / RATE, i); const e = Math.min(n, 400); for (let i = 0; i < e; i++) b[n - 1 - i] *= i / e; return b; };
/** Struck: partials [ratio, loudness, how long it rings (s)], att: how softly it starts (s). */
const struck = (f0, sec, parts, att = 0.002) => shot(sec, (t) => { let v = 0; for (const [r, a, d] of parts) v += a * Math.exp(-t / d) * Math.sin(TAU * f0 * r * t); return v * Math.min(1, t / att); });
/** A plucked string (Karplus and Strong's way: a burst of noise going round and round, a little duller each time). */
const string = (period, sec, bright, damp, seed) => {
  const r = seeded(seed), line = new Float32Array(period);
  let q = 0; for (let i = 0; i < period; i++) { q += ((r() * 2 - 1) - q) * bright; line[i] = q; }
  let m = 0; for (const v of line) m += v / period; for (let i = 0; i < period; i++) line[i] -= m;
  let p = 0;
  return shot(sec, () => { const j = (p + 1) % period, v = line[p]; line[p] = (line[p] * 0.5 + line[j] * 0.5) * damp; p = j; return v; });
};
/** A held tone, 2 s long: partials [n, loudness], voices: slightly apart (in half hertz), vib: depth of a slow vibrato. */
const held = (f0, parts, { voices = [0], vib = 0, vibN = 10, breath = 0, seed = 5 } = {}) => {
  const L = RATE * 2, b = new Float32Array(L), base = Math.round(f0 * 2), r = seeded(seed);
  for (const c of voices) {
    const ph = r() * TAU;
    for (const [n, a] of parts) { const cyc = base * n + c * n, p0 = r() * TAU; for (let i = 0; i < L; i++) { const u = i / L; b[i] += (a / voices.length) * Math.sin(TAU * cyc * u + p0 + vib * n * Math.sin(TAU * vibN * u + ph)); } }
  }
  if (breath) { let y = 0, y2 = 0; const nz = Array.from({ length: L }, () => r() * 2 - 1); for (let k = 0; k < 2; k++) for (let i = 0; i < L; i++) { y += (nz[i] - y) * 0.35; y2 += (y - y2) * 0.05; if (k) b[i] += (y - y2) * breath; } }
  return b;
};
const vowel = (f0, formants, n) => Array.from({ length: n }, (_, i) => { const f = f0 * (i + 1); return [i + 1, formants.reduce((s, [c, w, a]) => s + a * Math.exp(-(((f - c) / w) ** 2)), 0) + 0.02 / (i + 1)]; });

/** Each instrument: base (its own pitch, Hz), loop, gain (evens them out), make(). */
export const INSTRUMENTS = {
  harp: { base: RATE / 100, gain: 1.5, make: () => string(100, 2.6, 0.5, 0.9965, 3) },
  harpLow: { base: RATE / 200, gain: 1.4, make: () => string(200, 3.2, 0.35, 0.997, 7) },
  bass: { base: RATE / 300, gain: 1.7, make: () => string(300, 1.6, 0.16, 0.988, 11) },
  bell: { base: 523.25, gain: 0.5, make: () => struck(523.25, 2.8, [[1, 1, 1.1], [2, 0.34, 0.7], [3.01, 0.2, 0.4], [5.2, 0.1, 0.18], [6.9, 0.05, 0.09]]) },
  box: { base: 1046.5, gain: 0.45, make: () => struck(1046.5, 1.6, [[1, 1, 0.55], [2.0, 0.1, 0.3], [3.98, 0.28, 0.16], [6.2, 0.08, 0.06]]) },
  glass: { base: 880, gain: 0.45, make: () => struck(880, 3.2, [[1, 1, 1.4], [1.003, 0.6, 1.2], [2.76, 0.2, 0.5], [5.4, 0.06, 0.2]], 0.02) },
  marimba: { base: 261.63, gain: 0.8, make: () => struck(261.63, 1.0, [[1, 1, 0.26], [3.93, 0.28, 0.09], [9.24, 0.1, 0.03]], 0.001) },
  gong: { base: 98, gain: 0.7, make: () => struck(98, 5, [[1, 1, 2.6], [1.51, 0.5, 2.0], [2.02, 0.45, 1.6], [2.74, 0.3, 1.0], [3.63, 0.2, 0.6], [5.1, 0.1, 0.3]], 0.006) },
  flute: { base: 440, loop: true, gain: 0.5, make: () => held(440, [[1, 1], [2, 0.28], [3, 0.1], [4, 0.03]], { vib: 0.35, vibN: 10, breath: 0.09 }) },
  reed: { base: 220, loop: true, gain: 0.42, make: () => held(220, [[1, 1], [2, 0.12], [3, 0.55], [4, 0.1], [5, 0.34], [6, 0.08], [7, 0.18], [9, 0.09]], { vib: 0.16, vibN: 11, voices: [0, 1] }) },
  choir: { base: 220, loop: true, gain: 0.55, make: () => held(220, vowel(220, [[330, 170, 1], [820, 220, 0.34], [2500, 500, 0.05]], 12), { voices: [-2, 0, 1, 3], vib: 0.2, vibN: 9 }) },
  strings: { base: 220, loop: true, gain: 0.42, make: () => held(220, Array.from({ length: 14 }, (_, i) => [i + 1, 0.9 / (i + 1) ** 1.35]), { voices: [-3, -1, 0, 2], vib: 0.14, vibN: 11 }) },
  hum: { base: 55, loop: true, gain: 0.6, make: () => held(55, [[1, 1], [2, 0.5], [3, 0.3], [4, 0.1], [5, 0.08]], { voices: [0, 1] }) },
  drum: { base: 60, gain: 0.75, make: () => { const r = seeded(21); let ph = 0; return shot(0.9, (t) => { ph += (TAU * (72 + 80 * Math.exp(-t * 26))) / RATE; return Math.sin(ph) * Math.exp(-t * 6) + (r() * 2 - 1) * 0.25 * Math.exp(-t * 90); }); } },
  tak: { base: 60, gain: 0.6, make: () => { const r = seeded(22); let ph = 0, y = 0; return shot(0.35, (t) => { ph += (TAU * (165 + 50 * Math.exp(-t * 40))) / RATE; y += ((r() * 2 - 1) - y) * 0.5; return Math.sin(ph) * 0.6 * Math.exp(-t * 16) + y * 0.6 * Math.exp(-t * 34); }); } },
  shake: { base: 60, gain: 0.35, make: () => { const r = seeded(23); let y = 0; return shot(0.12, (t) => { const v = r() * 2 - 1; y += (v - y) * 0.3; return (v - y) * Math.min(1, t / 0.012) * Math.exp(-t * 34); }); } },
  tick: { base: 60, gain: 0.5, make: () => struck(1450, 0.12, [[1, 1, 0.018], [1.7, 0.5, 0.01]], 0.0005) },
};

/** What the places you can find by ear sound like (audio.js: beacons). */
const LOOPS = {
  // sparks and pops over a soft roar
  fire: () => { const r = seeded(31), n = RATE * 3, b = new Float32Array(n); let y = 0; for (let i = 0; i < n; i++) { y += ((r() * 2 - 1) - y) * 0.06; b[i] = y * 0.7; } for (let k = 0; k < 34; k++) { const at = Math.floor(r() * (n - 900)), a = 0.15 + 0.6 * r() ** 3, d = 40 + r() * 260; for (let i = 0; i < 900; i++) b[at + i] += (r() * 2 - 1) * a * Math.exp(-i / d); } for (let i = 0; i < 600; i++) { const k = i / 600; b[i] = b[i] * k + b[n - 600 + i] * (1 - k); } return b.subarray(0, n - 600); },
  // two glassy notes a fifth apart, breathing
  well: () => { const n = RATE * 4, b = new Float32Array(n); for (let i = 0; i < n; i++) { const u = i / n, t = i / RATE; b[i] = 0.5 * Math.sin(6.28318530718 * 440 * t) * (0.5 + 0.5 * Math.sin(6.28318530718 * 2 * u)) + 0.4 * Math.sin(6.28318530718 * 660 * t) * (0.5 + 0.5 * Math.sin(6.28318530718 * 3 * u + 2)) + 0.16 * Math.sin(6.28318530718 * 1320 * t) * Math.max(0, Math.sin(6.28318530718 * 5 * u)) ** 3; } return b; },
  // a low chord that swells and sinks
  altar: () => { const n = RATE * 4, b = new Float32Array(n); for (let i = 0; i < n; i++) { const u = i / n, t = i / RATE, s = 0.35 + 0.65 * (0.5 - 0.5 * Math.cos(6.28318530718 * u)); b[i] = s * (0.6 * Math.sin(6.28318530718 * 110 * t) + 0.35 * Math.sin(6.28318530718 * 165 * t) + 0.22 * Math.sin(6.28318530718 * 233 * t) + 0.12 * Math.sin(6.28318530718 * 440.25 * t)); } return b; },
  souls: () => { const n = RATE * 3, b = new Float32Array(n), hits = [[0, 1318.5], [0.4, 1760], [0.9, 1568], [1.7, 1318.5], [2.2, 2093]]; for (const [at, f] of hits) for (let i = 0; i < RATE * 0.75; i++) { const j = (Math.floor(at * RATE) + i) % n, t = i / RATE; b[j] += 0.35 * Math.sin(6.28318530718 * f * t) * Math.exp(-t / 0.16) * Math.min(1, t / 0.004); } return b; },
};
for (const [id, make] of Object.entries(LOOPS)) INSTRUMENTS[id] = { base: 440, loop: true, gain: 1, make };

// Working all of them out takes most of a second of a computer's time (more on a slow one), so in the game a worker
// does it, behind the game's back (soundworker.js); until an instrument has come, its notes are left out.
const raw = {}, cache = new WeakMap();
let worker = null;
export function makeAll() {
  if (worker || typeof Worker === 'undefined') return;
  try {
    worker = new Worker(new URL('./soundworker.js', import.meta.url), { type: 'module' });
    worker.onmessage = (e) => { if (e.data.id) raw[e.data.id] = e.data.data; else worker.terminate(); };
    worker.onerror = () => { worker.terminate(); worker = 'none'; }; // (then they are made when they are needed)
  } catch { worker = 'none'; }
}
export const samplesMade = () => Object.keys(raw).length;
/** The instrument's buffer in this context; null while the worker is still making it. */
export function sample(ctx, id) {
  let m = cache.get(ctx); if (!m) cache.set(ctx, (m = {}));
  if (m[id]) return m[id];
  if (!raw[id]) { if (worker && worker !== 'none' && !ctx.startRendering) return null; raw[id] = INSTRUMENTS[id].make(); }
  const b = ctx.createBuffer(1, raw[id].length, RATE); b.getChannelData(0).set(raw[id]);
  return (m[id] = b);
}
