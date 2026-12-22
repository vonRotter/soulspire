// How the people of Soulspire sound when they talk: a wordless voice, made from the line itself. One tone (the voice)
// runs through three filters that move like a mouth: each vowel in the text has its own shape, s, f, t, and k are
// breath and small stops, a comma is a pause, a question rises, and a sentence falls at its end. So a line has the
// rhythm of what is written, in both languages, and each speaker is known by ear. Used when nobody reads aloud.

// f: the voice's pitch (Hz), size: how large the mouth is (large: darker), pace: syllables a second, lilt: how much the
// pitch wanders, breath: how airy, wave, tremor: an old voice's shake; far: an echo, heard from another room
export const SPEAKERS = {
  morrow: { f: 128, size: 1.08, pace: 5.6, lilt: 0.2, breath: 0.12, wave: 'sawtooth' },
  quill: { f: 236, size: 0.92, pace: 7.4, lilt: 0.42, breath: 0.2, wave: 'triangle' },
  third: { f: 285, size: 0.82, pace: 8.2, lilt: 0.38, breath: 0.08, wave: 'sawtooth' },
  alma: { f: 176, size: 1, pace: 4.9, lilt: 0.22, breath: 0.24, wave: 'sawtooth', tremor: 0.018 },
};
const MOUTH = { // the first two resonances of each vowel (Hz), Norwegian and English letters alike
  a: [760, 1250], e: [480, 1950], i: [300, 2350], o: [480, 860], u: [330, 1100], y: [300, 2000], æ: [700, 1650], ø: [420, 1480], å: [540, 900],
};
export const LONGEST = 5; // seconds: a long line stops at a word's end about here

/** A line as a mouth would shape it: [{ at, d, kind: 'vowel' | 'hiss' | 'stop', v, end, rise, loud }] in seconds. */
export function shape(text, pace = 6) {
  const s = String(text).toLowerCase().replace(/<[^>]*>/g, ' '), out = [], beat = 1 / pace;
  let at = 0, first = 0; // first: where this sentence's first vowel is in out
  for (const m of s.matchAll(/([aeiouyæøåéèêóòôäö]+)|(sh|ch|sj|skj|kj|[sfhzvc]+)|([tkpdbgqx]+)|([lmnrwj]+)|([.!?…]+)|([,;:–])|(\s+)/g)) {
    if (m[7] !== undefined) { if (at > LONGEST) break; at += beat * 0.12; continue; }
    if (m[1]) {
      const v = m[1][0].normalize('NFD')[0] in MOUTH && !(m[1][0] in MOUTH) ? m[1][0].normalize('NFD')[0] : m[1][0];
      const d = beat * (m[1].length > 1 ? 0.95 : 0.72); out.push({ at, d, kind: 'vowel', v, end: false, rise: false, loud: false }); at += d;
    } else if (m[2]) { out.push({ at, d: beat * 0.3, kind: 'hiss', v: m[2][0] === 's' || m[2][0] === 'z' ? 5200 : m[2][0] === 'h' ? 1400 : 3400 }); at += beat * 0.26; }
    else if (m[3]) { at += beat * 0.1; out.push({ at, d: 0.018, kind: 'stop', v: /[tdk]/.test(m[3][0]) ? 2600 : 900 }); at += beat * 0.08; }
    else if (m[4]) at += beat * 0.12; // (the voice runs on through l, m, n, and r)
    else {
      const vs = out.slice(first).filter((e) => e.kind === 'vowel'), last = vs.at(-1);
      if (last) { last.end = !!m[5]; last.rise = !!m[5] && m[5].includes('?'); if (m[5]?.includes('!')) for (const e of vs) e.loud = true; }
      if (m[5]) first = out.length;
      at += m[5] ? 0.26 : 0.14;
      if (at > LONGEST) break;
    }
  }
  return out;
}

const spin = (str) => { let h = 2166136261; for (const c of str) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return ((h >>> 0) % 1000) / 500 - 1; }; // the same line sounds the same each time

let now = null;
/** Be quiet (a new line, or the talk is over). */
export function hush() {
  if (!now) return; const { c, out, end, src } = now; now = null;
  if (c.currentTime >= end) return;
  out.gain.cancelScheduledValues(c.currentTime); out.gain.setTargetAtTime(0, c.currentTime, 0.02);
  for (const s of src) try { s.stop(c.currentTime + 0.12); } catch { /* it has stopped */ }
}
export const talking = () => !!now && now.c.currentTime < now.end;

/** Say a line in a speaker's voice through dest. noise: a buffer of white noise. Returns how long it takes (seconds). */
export function talk(c, dest, noise, who, text, { far = false, vol = 1 } = {}) {
  hush();
  const S = SPEAKERS[who]; if (!S) return 0;
  const parts = shape(text, S.pace), vowels = parts.filter((e) => e.kind === 'vowel'); if (!vowels.length) return 0;
  const t0 = c.currentTime + 0.03, last = parts.at(-1), end = t0 + last.at + last.d + 0.15;
  const out = c.createGain(); out.gain.value = vol * (far ? 0.75 : 1);
  let to = out;
  if (far) { // an echo: duller, and it comes back twice
    const lp = c.createBiquadFilter(), d = c.createDelay(0.5), fb = c.createGain(); lp.type = 'lowpass'; lp.frequency.value = 1700; d.delayTime.value = 0.21; fb.gain.value = 0.36;
    lp.connect(out); lp.connect(d); d.connect(fb); fb.connect(d); fb.connect(out); to = lp;
  }
  out.connect(dest);
  const voice = c.createOscillator(), env = c.createGain(), air = c.createBufferSource(), airG = c.createGain(), mouth = [[0, 7, 1], [1, 9, 0.6], [2, 10, 0.28]].map(([, q, g]) => {
    const f = c.createBiquadFilter(), k = c.createGain(); f.type = 'bandpass'; f.Q.value = q; k.gain.value = g * 3.4; env.connect(f); f.connect(k); k.connect(to); return f;
  });
  voice.type = S.wave; voice.connect(env); air.buffer = noise; air.loop = true; airG.gain.value = S.breath; air.connect(airG); airG.connect(env);
  const dry = c.createGain(); dry.gain.value = S.wave === 'triangle' ? 0.5 : 0.16; env.connect(dry); dry.connect(to); // (some of the voice itself, for small speakers)
  mouth[2].frequency.value = 2900 / S.size;
  env.gain.setValueAtTime(0, t0);
  const src = [voice, air];
  if (S.tremor) { const l = c.createOscillator(), g = c.createGain(); l.frequency.value = 5.4; g.gain.value = S.f * S.tremor; l.connect(g); g.connect(voice.frequency); l.start(t0); l.stop(end); src.push(l); }
  voice.frequency.setValueAtTime(S.f, t0);
  vowels.forEach((e, i) => {
    const t = t0 + e.at, [f1, f2] = MOUTH[e.v] || MOUTH.e, k = spin(`${who}${e.v}${i}${text.length}`);
    const f = S.f * 2 ** (S.lilt * k * 0.7 + (e.loud ? 0.12 : 0) + (i % 3 === 0 ? 0.08 : 0));
    voice.frequency.setTargetAtTime(f, t, 0.03);
    if (e.rise) voice.frequency.setTargetAtTime(f * 1.45, t + e.d * 0.35, 0.06); else if (e.end) voice.frequency.setTargetAtTime(f * 0.72, t + e.d * 0.3, 0.08);
    mouth[0].frequency.setTargetAtTime(f1 / S.size, t - 0.015, 0.022); mouth[1].frequency.setTargetAtTime(f2 / S.size, t - 0.015, 0.028);
    env.gain.setTargetAtTime(e.loud ? 0.36 : 0.27, t, 0.014); env.gain.setTargetAtTime(0.05, t + e.d * 0.72, 0.022);
    const nx = vowels[i + 1]; if (!nx || nx.at - e.at - e.d > 0.12) env.gain.setTargetAtTime(0, t + e.d, 0.03);
  });
  const hiss = c.createBufferSource(), hf = c.createBiquadFilter(), hg = c.createGain(); hiss.buffer = noise; hiss.loop = true; hf.type = 'bandpass'; hf.Q.value = 1.4; hg.gain.setValueAtTime(0, t0);
  hiss.connect(hf); hf.connect(hg); hg.connect(to); src.push(hiss);
  for (const e of parts) if (e.kind !== 'vowel') {
    const t = t0 + e.at; hf.frequency.setValueAtTime(e.v, t); hg.gain.setTargetAtTime(e.kind === 'hiss' ? 0.1 : 0.2, t, e.kind === 'hiss' ? 0.012 : 0.003); hg.gain.setTargetAtTime(0, t + e.d, e.kind === 'hiss' ? 0.016 : 0.008);
  }
  for (const s of [voice, air, hiss]) { s.start(t0); s.stop(end); }
  const tail = far ? 1.2 : 0; // (the echo rings out before it is let go)
  voice.onended = () => setTimeout(() => out.disconnect(), tail * 1000);
  now = { c, out, end, src };
  return end - t0;
}
