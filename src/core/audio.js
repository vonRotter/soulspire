// Small synthesized sounds (WebAudio): no files to load. sfx('cast') etc.; a soft drone for the vale and the duel.

let ctx = null, master = null, droneNodes = null;
export let muted = false;

function ensure() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}
addEventListener('pointerdown', () => ensure()?.resume?.(), { once: false });
addEventListener('keydown', () => ensure()?.resume?.(), { once: false });

function tone({ f = 440, f2 = null, d = 0.15, type = 'sine', v = 0.2, at = 0, noise = false }) {
  const c = ensure();
  if (!c || muted || c.state !== 'running') return;
  const t0 = c.currentTime + at;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(v, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + d);
  let src;
  if (noise) {
    const buf = c.createBuffer(1, Math.ceil(c.sampleRate * d), c.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    src = c.createBufferSource(); src.buffer = buf;
    const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 1.2;
    src.connect(bp); bp.connect(g);
  } else {
    src = c.createOscillator(); src.type = type;
    src.frequency.setValueAtTime(f, t0);
    if (f2) src.frequency.exponentialRampToValueAtTime(f2, t0 + d);
    src.connect(g);
  }
  g.connect(master);
  src.start(t0); src.stop(t0 + d + 0.02);
}

const SFX = {
  ember: () => { tone({ f: 600, f2: 900, d: 0.12, type: 'triangle', v: 0.15 }); tone({ f: 1800, d: 0.1, noise: true, v: 0.08 }); },
  bubble: () => { tone({ f: 380, f2: 760, d: 0.14, type: 'sine', v: 0.2 }); },
  ring: () => { tone({ f: 220, f2: 90, d: 0.45, type: 'sawtooth', v: 0.12 }); tone({ f: 900, d: 0.4, noise: true, v: 0.12 }); },
  wave: () => { tone({ f: 500, d: 0.5, noise: true, v: 0.16 }); tone({ f: 180, f2: 120, d: 0.4, type: 'sine', v: 0.15 }); },
  hit: () => { tone({ f: 160, f2: 70, d: 0.12, type: 'square', v: 0.12 }); },
  hurt: () => { tone({ f: 300, f2: 120, d: 0.25, type: 'sawtooth', v: 0.14 }); },
  dodge: () => { tone({ f: 1200, d: 0.16, noise: true, v: 0.08 }); },
  soul: () => { tone({ f: 880, d: 0.12, type: 'sine', v: 0.12 }); tone({ f: 1320, d: 0.18, type: 'sine', v: 0.1, at: 0.07 }); },
  summon: () => { [523, 659, 784, 1046].forEach((f, i) => tone({ f, d: 0.22, type: 'triangle', v: 0.12, at: i * 0.07 })); },
  poof: () => { tone({ f: 1400, d: 0.25, noise: true, v: 0.1 }); tone({ f: 660, f2: 990, d: 0.2, type: 'sine', v: 0.08 }); },
  warn: () => { tone({ f: 440, f2: 470, d: 0.3, type: 'triangle', v: 0.1 }); },
  shrine: () => { [392, 523, 659, 784].forEach((f, i) => tone({ f, d: 0.6, type: 'sine', v: 0.1, at: i * 0.12 })); },
  fade: () => { [392, 330, 262, 196].forEach((f, i) => tone({ f, d: 0.5, type: 'triangle', v: 0.1, at: i * 0.18 })); },
  select: () => { tone({ f: 660, d: 0.08, type: 'triangle', v: 0.1 }); },
  boom: () => { tone({ f: 120, f2: 50, d: 0.5, type: 'sawtooth', v: 0.16 }); tone({ f: 400, d: 0.4, noise: true, v: 0.12 }); },
  win: () => { [523, 659, 784, 1046, 1318].forEach((f, i) => tone({ f, d: 0.5, type: 'triangle', v: 0.12, at: i * 0.12 })); },
  ending: () => { [[392, 0], [523, 0.5], [659, 1], [784, 1.5], [698, 2.25], [659, 2.75], [587, 3.25], [659, 3.75], [523, 4.5], [659, 5], [784, 5.5], [1046, 6]].forEach(([f, at]) => { tone({ f, d: 1.4, type: 'triangle', v: 0.1, at }); tone({ f: f / 2, d: 1.8, type: 'sine', v: 0.07, at }); }); },
  block: () => { tone({ f: 1250, f2: 1100, d: 0.25, type: 'square', v: 0.07 }); tone({ f: 2600, d: 0.12, noise: true, v: 0.1 }); },
  charge: () => { tone({ f: 300, f2: 900, d: 0.5, noise: true, v: 0.14 }); tone({ f: 110, f2: 70, d: 0.5, type: 'sawtooth', v: 0.1 }); },
  bell: () => { [196, 294, 392].forEach((f, i) => tone({ f, d: 1.6, type: 'sine', v: 0.09, at: i * 0.02 })); },
  swing: () => { tone({ f: 700, f2: 300, d: 0.14, noise: true, v: 0.09 }); },
  heavySwing: () => { tone({ f: 420, f2: 160, d: 0.26, noise: true, v: 0.13 }); },
  heavyHit: () => { tone({ f: 110, f2: 45, d: 0.22, type: 'square', v: 0.16 }); tone({ f: 600, d: 0.16, noise: true, v: 0.12 }); },
  crit: () => { tone({ f: 90, f2: 40, d: 0.35, type: 'square', v: 0.16 }); [880, 1320].forEach((f, i) => tone({ f, d: 0.2, type: 'triangle', v: 0.1, at: 0.04 + i * 0.05 })); },
  parry: () => { tone({ f: 1760, f2: 1500, d: 0.4, type: 'triangle', v: 0.14 }); tone({ f: 2600, d: 0.18, noise: true, v: 0.12 }); tone({ f: 880, d: 0.3, type: 'sine', v: 0.1, at: 0.03 }); },
  guardBreak: () => { tone({ f: 260, f2: 90, d: 0.4, type: 'sawtooth', v: 0.15 }); tone({ f: 1500, f2: 400, d: 0.3, noise: true, v: 0.12 }); },
  stagger: () => { [660, 520, 660, 520].forEach((f, i) => tone({ f, d: 0.08, type: 'triangle', v: 0.07, at: i * 0.07 })); },
  glint: () => { tone({ f: 2200, f2: 2600, d: 0.12, type: 'sine', v: 0.08 }); },
  redcue: () => { tone({ f: 330, f2: 220, d: 0.22, type: 'sawtooth', v: 0.08 }); tone({ f: 165, f2: 110, d: 0.25, type: 'triangle', v: 0.12 }); },
  notice: () => { tone({ f: 520, f2: 780, d: 0.14, type: 'triangle', v: 0.09 }); },
  buzz: () => { tone({ f: 210, f2: 240, d: 0.45, type: 'sawtooth', v: 0.06 }); tone({ f: 420, f2: 380, d: 0.4, type: 'square', v: 0.03 }); },
  glob: () => { tone({ f: 260, f2: 120, d: 0.2, type: 'sine', v: 0.14 }); tone({ f: 700, d: 0.12, noise: true, v: 0.06 }); },
  gate: () => { tone({ f: 200, f2: 400, d: 0.8, type: 'sine', v: 0.12 }); tone({ f: 600, d: 0.8, noise: true, v: 0.05 }); },
};

export function sfx(name) { SFX[name]?.(); }

export function setMuted(m) { muted = m; if (master) master.gain.value = m ? 0 : 0.5; }

/** A low, slow drone: 'vale' (wind and a dark chord) or 'duel' (lower, with a pulse), or null for silence. */
export function drone(kind) {
  const c = ensure();
  if (droneNodes) { for (const n of droneNodes) { try { n.stop(); } catch { /* done */ } } droneNodes = null; }
  if (!c || !kind) return;
  const g = c.createGain(); g.gain.value = kind === 'duel' ? 0.05 : 0.04;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = kind === 'duel' ? 700 : 480;
  lp.connect(g); g.connect(master);
  const fs = kind === 'duel' ? [73.4, 110, 138.6] : [110, 130.8, 164.8];
  droneNodes = fs.map((f, i) => {
    const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = (i - 1) * 6;
    const lfo = c.createOscillator(); lfo.frequency.value = kind === 'duel' ? 1.2 : 0.08 + i * 0.03;
    const lg = c.createGain(); lg.gain.value = kind === 'duel' ? 0.012 : 2; lfo.connect(lg);
    if (kind === 'duel') { const amp = c.createGain(); amp.gain.value = 0.8; lg.connect(amp.gain); o.connect(amp); amp.connect(lp); } else { lg.connect(o.frequency); o.connect(lp); }
    lfo.start(); o.start();
    return o;
  });
  // the wind: filtered noise that rises and falls
  const len = c.sampleRate * 3, buf = c.createBuffer(1, len, c.sampleRate), ch = buf.getChannelData(0);
  for (let i = 0; i < len; i++) ch[i] = Math.random() * 2 - 1;
  const n = c.createBufferSource(); n.buffer = buf; n.loop = true;
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 420; bp.Q.value = 0.8;
  const wg = c.createGain(); wg.gain.value = 0.05;
  const wl = c.createOscillator(); wl.frequency.value = 0.07; const wlg = c.createGain(); wlg.gain.value = 0.035; wl.connect(wlg); wlg.connect(wg.gain);
  n.connect(bp); bp.connect(wg); wg.connect(master); n.start(); wl.start();
  droneNodes.push(n, wl);
}
