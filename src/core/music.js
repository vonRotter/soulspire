import { INSTRUMENTS, sample, seeded } from './instruments.js';

// The music: written for this game, played by the instruments in instruments.js. Two kinds of piece:
//   a walk (hub, ruins, library, terraces, tower, crown, home, light): now and then a few bars, never the same few
//     twice running (one of its tunes, one of its ways of playing it), then a long silence that belongs to the wind,
//     the water and the birds (ambience.js);
//   a fight (morrow, quill, third, alma, echo, beast): a theme in phrases with an order that changes, in levels: the fight's
//     part (B.phase) says which instruments join in and how fast it goes.
// All of them lean on one tune: Alma's (ALMA below). The hub's and the tower's phrases are bits of it, long before you
// meet her; in the last fight it is a waltz in minor, and in the two endings it comes home in major.
// Notes are degrees of the piece's scale (0: its root; 7: an octave up; null: a rest) and a length in beats.

const MINOR = [0, 2, 3, 5, 7, 8, 10], MAJOR = [0, 2, 4, 5, 7, 9, 11], DORIAN = [0, 2, 3, 5, 7, 9, 10], MIXO = [0, 2, 4, 5, 7, 9, 10], MIXO6 = [0, 2, 4, 5, 7, 8, 10], LYDIAN = [0, 2, 4, 6, 7, 9, 11];
const I = [0, 2, 4], II = [1, 3, 5], III = [2, 4, 6], IV = [3, 5, 7], V = [4, 6, 8], VI = [5, 7, 9], VII = [6, 8, 10];

/** Alma's tune: two halves of eight bars in three. */
const ALMA = {
  a: { tune: [[0, 1], [2, 1], [4, 1], [5, 2], [4, 1], [3, 1], [2, 1], [1, 1], [2, 3], [0, 1], [2, 1], [4, 1], [7, 2], [6, 1], [5, 1], [4, 1], [2, 1], [4, 3]], chords: [I, VI, IV, I, I, VI, IV, V] },
  b: { tune: [[7, 2], [5, 1], [6, 2], [4, 1], [5, 1], [4, 1], [3, 1], [4, 3], [3, 2], [1, 1], [2, 1], [1, 1], [0, 1], [1, 1.5], [0, 0.5], [-1, 1], [0, 3]], chords: [VI, III, IV, I, VII, VI, V, I] },
};

export const PIECES = {
  // ---- walks: tunes, chords (for the held notes and the broken ones), ways: which instruments; rest: the silence (s)
  hub: { key: 62, scale: DORIAN, bpm: 58, beats: 4, lead: ['harp', 'bell', 'flute'], under: ['harpLow', 'choir'], rest: [16, 38], gain: 1.8,
    tunes: [[[0, 1], [2, 1], [4, 1], [5, 2], [4, 3]], [[4, 2], [3, 1], [2, 1], [0, 3], [null, 1]], [[0, 1], [1, 1], [4, 2], [6, 1], [4, 3]], [[7, 2], [6, 1], [4, 2], [2, 3]], [[5, 1], [4, 1], [2, 2], [1, 1], [0, 3]]], chords: [[I, III], [III, IV], [V, III], [I, III], [I, IV]] },
  ruins: { key: 57, scale: MINOR, bpm: 50, beats: 4, lead: ['flute', 'flute', 'harp'], under: ['choir', 'harpLow'], rest: [18, 42], gain: 1.9,
    tunes: [[[0, 3], [1, 1], [2, 2], [-1, 2], [0, 4]], [[4, 3], [3, 1], [2, 2], [1, 2], [2, 4]], [[7, 2], [4, 2], [5, 3], [4, 1], [4, 4]], [[2, 2], [4, 2], [3, 1], [2, 1], [1, 2], [0, 4]]], chords: [[IV, III, I], [V, I, VI], [I, VI, V], [I, VII, IV]] },
  library: { key: 54, scale: MINOR, bpm: 54, beats: 3, lead: ['glass', 'glass', 'bell'], under: ['choir', 'glass'], rest: [16, 40], gain: 1.8, octave: 12,
    tunes: [[[4, 1], [6, 1], [7, 4]], [[7, 1], [4, 1], [2, 1], [1, 3]], [[0, 1], [4, 1], [7, 1], [8, 3], [7, 3]], [[9, 2], [7, 1], [6, 3], [4, 3]], [[2, 3], [1, 1], [0, 1], [-3, 1], [0, 3]]], chords: [[III, VI], [I, VII], [I, V, IV], [VI, III, I], [III, V, I]] },
  terraces: { key: 55, scale: MIXO, bpm: 72, beats: 4, lead: ['harp', 'marimba', 'flute'], under: ['harpLow', 'strings'], rest: [15, 34], gain: 1.8, octave: 12,
    tunes: [[[0, 1], [2, 0.5], [4, 1.5], [5, 1], [4, 4]], [[4, 1], [5, 0.5], [6, 0.5], [4, 2], [2, 1], [1, 3]], [[7, 1.5], [6, 0.5], [4, 2], [3, 1], [2, 1], [0, 2]], [[2, 1], [3, 1], [4, 2], [1, 1], [2, 0.5], [1, 0.5], [0, 2]]], chords: [[I, V], [V, VII], [I, IV], [I, VI]] },
  // inside the tower: her tune in pieces, higher each floor (transpose, from the soundscape)
  tower: { key: 53, scale: MINOR, bpm: 52, beats: 3, lead: ['box', 'bell'], under: ['choir'], rest: [14, 30], gain: 1.7, octave: 12,
    tunes: [[[0, 1], [2, 1], [4, 1], [5, 2], [4, 1]], [[3, 1], [2, 1], [1, 1], [2, 3]], [[7, 2], [6, 1], [5, 1], [4, 1], [2, 1], [4, 3]], [[1, 1.5], [0, 0.5], [-1, 1], [0, 3]]], chords: [[I, VI], [IV, I], [VI, IV, V], [V, I]] },
  // the crown before the fight: a music box, alone, far apart
  crown: { key: 53, scale: MINOR, bpm: 46, beats: 3, lead: ['box'], under: [], rest: [7, 14], gain: 1.4, octave: 24, tunes: [[[0, 1], [2, 1], [4, 1], [5, 2], [4, 1]], [[7, 2], [5, 1], [6, 2], [4, 1]], [[3, 1], [2, 1], [1, 1], [0, 3]]], chords: [[I, VI], [VI, III], [IV, I]] },

  // ---- fights: phrases (tune, one chord a bar), order (levels: what plays), beat (drums: per bar, in sixteenths of it)
  morrow: { fight: true, key: 50, scale: MINOR, bpm: 112, beats: 4, gain: 1.15, faster: 0.07,
    phrases: {
      a: { tune: [[0, 1.5], [1, 0.5], [2, 1], [4, 1], [3, 1.5], [2, 0.5], [1, 2], [0, 1.5], [1, 0.5], [2, 1], [5, 1], [4, 3], [null, 1]], chords: [I, VII, VI, I] },
      b: { tune: [[7, 1], [6, 0.5], [5, 0.5], [4, 2], [5, 1], [4, 0.5], [3, 0.5], [2, 2], [3, 1], [2, 0.5], [1, 0.5], [0, 1], [1, 1], [2, 1], [1, 1], [0, 2]], chords: [I, VI, IV, I] },
      c: { tune: [[null, 2], [4, 1], [2, 1], [3, 3], [null, 1], [null, 2], [2, 1], [1, 1], [0, 3], [null, 1]], chords: [I, IV, VII, I] },
    },
    lead: 'reed', second: 'strings', octave: 12, bass: [[0, 0.5], [0, 0.5], [4, 0.5], [0, 0.5], [7, 0.5], [0, 0.5], [4, 0.5], [2, 0.5]],
    drums: { drum: 'x.....x.x.......', tak: '....x.......x...', shake: '..x...x...x...x.' } },
  echo: { fight: true, like: 'morrow', key: 50, scale: MINOR, bpm: 92, beats: 4, gain: 0.95, faster: 0, lead: 'glass', second: 'choir', octave: 24, bass: [[0, 2], [4, 2]], drums: { drum: 'x.......x.......' } },
  quill: { fight: true, key: 49, scale: MINOR, bpm: 126, beats: 3, gain: 1.2, faster: 0.07,
    phrases: {
      a: { tune: [[4, 1.5], [7, 1.5], [6, 1.5], [4, 1.5], [5, 1], [4, 1], [3, 1], [4, 3], [4, 1.5], [7, 1.5], [8, 1.5], [6, 1.5], [7, 1], [6, 1], [5, 1], [7, 3]], chords: [I, III, IV, I, I, V, IV, I] },
      b: { tune: [[2, 1.5], [4, 1.5], [3, 1.5], [1, 1.5], [2, 1], [1, 1], [0, 1], [-1, 3], [2, 1.5], [4, 1.5], [5, 1.5], [3, 1.5], [4, 1], [3, 1], [1, 1], [0, 3]], chords: [III, VII, VI, V, III, IV, VII, I] },
      c: { tune: [[9, 3], [8, 3], [7, 3], [6, 3], [null, 12]], chords: [VI, V, IV, III, VI, IV, V, I] },
    },
    lead: 'flute', second: 'strings', octave: 12, mirror: 'glass', broken: 'glass', bass: [[0, 1.5], [4, 1.5]],
    drums: { drum: 'x.....x.....', tak: '...x.....x.x', shake: 'x.x.x.x.x.x.' } },
  third: { fight: true, key: 55, scale: MIXO, scale2: MIXO6, bpm: 100, beats: 4, gain: 1.15, faster: 0.08,
    phrases: {
      a: { tune: [[0, 0.67], [2, 0.33], [4, 0.67], [2, 0.33], [5, 1], [4, 1], [3, 0.67], [1, 0.33], [3, 0.67], [4, 0.33], [3, 1], [1, 1], [0, 0.67], [2, 0.33], [4, 0.67], [5, 0.33], [6, 1], [5, 1], [4, 3], [null, 1]], chords: [I, VII, I, I] },
      b: { tune: [[7, 1], [6, 0.67], [5, 0.33], [4, 1], [5, 0.67], [4, 0.33], [3, 1], [4, 0.67], [3, 0.33], [1, 2], [5, 1], [4, 0.67], [2, 0.33], [3, 1], [1, 1], [0, 3], [null, 1]], chords: [I, VII, IV, I] },
      c: { tune: [[null, 1], [4, 0.67], [4, 0.33], [3, 1], [null, 2], [3, 0.67], [3, 0.33], [1, 1], [null, 2], [2, 0.67], [2, 0.33], [1, 1], [null, 1], [0, 2], [null, 2]], chords: [I, VII, IV, I] },
    },
    lead: 'marimba', second: 'reed', octave: 12, hum: true, bass: [[0, 0.67], [4, 0.33], [7, 0.67], [4, 0.33], [0, 0.67], [2, 0.33], [4, 1]],
    drums: { drum: 'x.....x.....', tak: '...x.....x.x', shake: 'x.xx.xx.xx.x' } },
  // the great beasts: slow and heavy, a low reed that lumbers up and down, deep drums like steps
  beast: { fight: true, key: 45, scale: DORIAN, bpm: 92, beats: 4, gain: 1.2, faster: 0.12,
    phrases: {
      a: { tune: [[0, 1.5], [0, 0.5], [2, 1], [3, 1], [4, 2], [2, 1], [1, 1], [0, 1.5], [0, 0.5], [2, 1], [4, 1], [6, 3], [null, 1]], chords: [I, IV, I, VII] },
      b: { tune: [[7, 1.5], [6, 0.5], [4, 2], [5, 1.5], [4, 0.5], [2, 2], [3, 1.5], [2, 0.5], [1, 1], [-1, 1], [0, 3], [null, 1]], chords: [I, IV, VII, I] },
      c: { tune: [[null, 1], [4, 1], [4, 1], [3, 1], [2, 2], [null, 2], [null, 1], [3, 1], [3, 1], [1, 1], [0, 2], [null, 2]], chords: [I, I, IV, I] },
    },
    lead: 'reed', second: 'strings', octave: 12, hum: true, bass: [[0, 1], [0, 0.5], [4, 0.5], [7, 1], [4, 1]],
    drums: { drum: 'x...x.x.x.......', tak: '......x.....x.x.', shake: 'x...x...x...x...' } },
  alma: { fight: true, key: 53, scale: MINOR, bpm: 132, beats: 3, gain: 1.05, faster: 0.05, phrases: { a: ALMA.a, b: ALMA.b },
    lead: 'box', second: 'strings', octave: 24, waltz: true, bass: [[0, 3]], drums: { drum: 'x...........', tak: '....x...x...', shake: '..x...x...x.' } },

  // ---- the endings: her tune in major, once through, slowly; afterwards it comes back now and then on the walks
  home: { key: 53, scale: MAJOR, bpm: 76, beats: 3, whole: ALMA, lead: ['flute', 'harp', 'box'], under: ['harpLow', 'strings'], rest: [30, 60], gain: 1.7, octave: 12 },
  light: { key: 56, scale: LYDIAN, bpm: 66, beats: 3, whole: ALMA, lead: ['bell', 'glass'], under: ['choir', 'glass'], rest: [30, 60], gain: 1.4, octave: 12 },
};
PIECES.echo.phrases = PIECES.morrow.phrases;

export const hz = (m) => 440 * 2 ** ((m - 69) / 12);
/** A degree of a scale as semitones from the root. */
export const semis = (scale, d) => scale[((d % 7) + 7) % 7] + 12 * Math.floor(d / 7);

/**
 * The player. new Music(ctx, out, { seed }): play(id, level) changes the piece (the old one fades), update(t) writes the
 * notes up to `ahead` seconds after t (once a frame; or ahead of an offline render), duck(k) quiets it (at a shrine).
 */
export class Music {
  constructor(ctx, out, { seed = (Math.random() * 1e9) | 0, ahead = 0.35 } = {}) {
    this.ctx = ctx; this.ahead = ahead; this.rnd = seeded(seed); this.id = null; this.live = 0; this.notes = 0; this.log = null; this.transpose = 0;
    this.duckG = ctx.createGain(); this.duckG.connect(out); this.ducked = 1;
    // a little room: two short echoes that cross from side to side and die away dully (far cheaper than a real reverb)
    this.wet = ctx.createGain(); this.wet.gain.value = 0.26;
    const a = ctx.createDelay(0.5), b = ctx.createDelay(0.5), fa = ctx.createBiquadFilter(), g = ctx.createGain(), pa = ctx.createStereoPanner(), pb = ctx.createStereoPanner();
    a.delayTime.value = 0.171; b.delayTime.value = 0.233; fa.type = 'lowpass'; fa.frequency.value = 1900; g.gain.value = 0.42; pa.pan.value = -0.6; pb.pan.value = 0.6;
    this.wet.connect(a); a.connect(fa); fa.connect(b); b.connect(g); g.connect(a); a.connect(pa); b.connect(pb); pa.connect(this.duckG); pb.connect(this.duckG);
    this.bus = null;
  }

  /** Change the piece (null: silence). level: the fight's part (1, 2, 3). */
  play(id, level = 1, at = this.ctx.currentTime) {
    if (id === this.id) { if (level !== this.level) { this.level = level; this.cut(at); } return; }
    const c = this.ctx, old = this.bus;
    if (old) { old.gain.cancelScheduledValues(at); old.gain.setTargetAtTime(0, at, PIECES[this.id]?.fight ? 0.7 : 1.1); this.fading = [...(this.fading || []), { g: old, end: at + 7 }]; }
    this.id = id; this.level = level; this.bus = null; this.queue = []; this.grid = null;
    if (!id) return;
    const P = PIECES[id], g = (this.bus = c.createGain());
    g.gain.setValueAtTime(P.gain * 0.5, at); g.connect(this.duckG); g.connect(this.wet);
    // five places to stand, from left to right, shared by all its notes
    this.busPans = [-0.55, -0.25, 0, 0.25, 0.55].map((p) => { const q = c.createStereoPanner(); q.pan.value = p; q.connect(g); return q; });
    this.next = at + (P.fight ? 0.08 : 1.5 + this.rnd() * 3); this.last = null; this.lastTune = -1; this.n = 0;
  }

  /** The fight goes into its next part: at the next bar line, not when the phrase is over. */
  cut(at) {
    const G = this.grid; if (!G) return;
    const line = G.t + Math.ceil((at + this.ahead + 0.02 - G.t) / G.bar) * G.bar;
    if (line < this.next) { this.queue = this.queue.filter((q) => q[0] < line - 0.02); this.next = line; this.last = null; }
  }

  duck(k, at = this.ctx.currentTime) { if (Math.abs(k - this.ducked) < 0.01) return; this.ducked = k; this.duckG.gain.setTargetAtTime(k, at, 0.9); }

  update(t = this.ctx.currentTime) {
    if (this.fading?.length) this.fading = this.fading.filter((f) => { if (t < f.end) return true; f.g.disconnect(); return false; });
    if (!this.id) return;
    if (this.next < t - 1) this.next = t + 0.05; // (the page slept: go on from now, do not catch up)
    const P = PIECES[this.id];
    while (this.next < t + this.ahead) this.next = P.fight ? this.bar(P, this.next) : this.verse(P, this.next);
    if (this.queue?.length) { let i = 0; while (i < this.queue.length && this.queue[i][0] < t + this.ahead) i++; for (const q of this.queue.splice(0, i)) this.voice(...q[1]); }
  }

  /** Later notes wait here, so that no long phrase stands as live nodes all at once. */
  at(t, ...v) { (this.queue ??= []).push([t, v]); this.dirty = true; }
  flush() { if (this.dirty) { this.queue.sort((a, b) => a[0] - b[0]); this.dirty = false; } }

  /** One note: a buffer source and a gain. */
  voice(bus, ins, midi, t, dur, vel, pan = 2) {
    if (bus !== this.bus) return; // (that piece is over)
    const c = this.ctx, D = INSTRUMENTS[ins], buf = sample(c, ins); if (!buf) return; // (still being made: the first second or two)
    const s = c.createBufferSource(), g = c.createGain(), v = vel * D.gain;
    s.buffer = buf; s.playbackRate.value = midi === null ? 1 : hz(midi) / D.base;
    t = Math.max(t, c.currentTime);
    let end;
    if (D.loop) {
      const at = Math.min(dur * 0.35, ins === 'choir' || ins === 'strings' ? 0.7 : 0.09), rel = ins === 'choir' || ins === 'strings' ? 0.5 : 0.12;
      s.loop = true; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + at); g.gain.setTargetAtTime(v * 0.8, t + at, 0.5); g.gain.setTargetAtTime(0, t + dur, rel); end = t + dur + rel * 6;
      s.start(t, this.rnd() * 1.5);
    } else { g.gain.setValueAtTime(v, t); g.gain.setTargetAtTime(0, t + dur, 0.25); end = Math.min(t + dur + 1.3, t + s.buffer.duration / s.playbackRate.value); s.start(t); }
    s.stop(end); s.connect(g); g.connect(this.busPans[pan]);
    this.live++; this.notes++;
    if (this.log) this.log.push({ t: +t.toFixed(3), ins, midi, dur: +dur.toFixed(2), vel: +vel.toFixed(2), piece: this.id });
    s.onended = () => { this.live--; g.disconnect(); };
  }

  pick(a) { return a[Math.floor(this.rnd() * a.length)]; }

  /** A few bars of a walk, and the silence after them. Returns when the next ones may start. */
  verse(P, t) {
    const b = 60 / P.bpm, r = () => this.rnd(), bus = this.bus, lead = this.pick(P.lead), oct = (P.octave || 0), key = P.key + (this.transpose || 0);
    let parts;
    if (P.whole) parts = this.n % 3 === 0 ? [P.whole.a, P.whole.b] : [r() < 0.5 ? P.whole.a : P.whole.b];
    else {
      let k = Math.floor(r() * P.tunes.length); if (k === this.lastTune) k = (k + 1) % P.tunes.length; this.lastTune = k;
      const one = { tune: P.tunes[k], chords: P.chords[k % P.chords.length] };
      // sometimes answered by another tune, sometimes only the broken chords, sometimes the tune quite alone
      let k2 = Math.floor(r() * P.tunes.length); if (k2 === k) k2 = (k2 + 1) % P.tunes.length;
      const w = r(); parts = w < 0.4 ? [one] : w < 0.75 ? [one, { tune: P.tunes[k2], chords: P.chords[k2 % P.chords.length] }] : [{ tune: [], chords: one.chords }, one];
      if (this.n === 0) parts = [one];
    }
    const alone = !P.whole && P.under.length && r() < 0.22;
    this.n++;
    for (const Q of parts) {
      const beats = Math.max(Q.tune.reduce((s, q) => s + q[1], 0), Q.chords.length * P.beats), per = beats / Q.chords.length;
      if (!alone) Q.chords.forEach((ch, i) => {
        const t0 = t + i * per * b, pad = P.under.find((u) => INSTRUMENTS[u].loop), pl = P.under.find((u) => !INSTRUMENTS[u].loop);
        if (pad) ch.forEach((d, j) => this.at(t0, bus, pad, key + semis(P.scale, d) + (pad === 'strings' ? 0 : j === 0 ? 0 : 0), t0, per * b * 0.96, 0.1 + 0.02 * (j === 0), 1 + j));
        if (pl) for (let k = 0; k < per; k++) if (k === 0 || r() < 0.72) { const d = [ch[0], ch[2], ch[1] + 7, ch[2], ch[0] + 7, ch[1]][k % 6], tt = t0 + (k + (r() - 0.5) * 0.05) * b; this.at(tt, bus, pl, key + semis(P.scale, d) - (pl === 'harpLow' ? 12 : 0), tt, 2.4, 0.16 - 0.05 * r() * (k > 0), 1); }
      });
      let u = 0;
      for (const [d, len] of Q.tune) { if (d !== null) { const tt = t + u * b + (r() - 0.5) * 0.03, held = INSTRUMENTS[lead].loop; this.at(tt, bus, lead, key + oct + semis(P.scale, d), tt, held ? len * b * 0.92 : Math.max(1.4, len * b), (held ? 0.2 : 0.3) * (0.85 + 0.3 * r()), 3); } u += len; }
      t += beats * b;
    }
    this.flush();
    return t + P.rest[0] + (P.rest[1] - P.rest[0]) * r();
  }

  /** One phrase of a fight. The order: a, then b or c or a again (never three times), a bar of drums between now and then. */
  bar(P, t) {
    const r = () => this.rnd(), lv = this.level || 1, bus = this.bus, scale = lv > 1 && P.scale2 ? P.scale2 : P.scale, b = 60 / (P.bpm * (1 + P.faster * (lv - 1))), key = P.key, n = this.n++;
    let id = 'a';
    if (n === 0) id = P.waltz ? 'a' : null; // (it starts with a bar or two of drums and bass)
    else { const names = Object.keys(P.phrases), same = this.last === this.before; const o = names.filter((q) => !(q === this.last && (same || r() < 0.7))); id = r() < 0.12 && this.last ? null : o[Math.floor(r() * o.length)]; }
    this.before = this.last; this.last = id;
    // her second part (Alma, up in the lamp): no drums, the choir holds the chords and the tune is a music box, slow
    const lamp = P.waltz && lv === 2, spare = P.waltz && lv === 1;
    const Q = id ? P.phrases[id] : { tune: [], chords: [I, I].slice(0, 2) }, bars = Q.chords.length, B = P.beats, slow = lamp ? 1.55 : 1, bb = b * slow;
    const thin = r() < 0.25 && n > 2; // (now and then the drums hold their breath)
    for (let k = 0; k < bars; k++) {
      const t0 = t + k * B * bb, ch = Q.chords[k];
      if (!lamp && !(thin && k < bars / 2)) for (const [ins, pat] of Object.entries(P.drums)) {
        if (ins === 'shake' && lv < 2 && !(n % 2)) continue;
        if (spare && ins !== 'drum') continue;
        [...pat].forEach((x, i) => { if (x === 'x' && !(i > 0 && r() < 0.06)) { const tt = t0 + (i / pat.length) * B * bb; this.at(tt, bus, ins, null, tt, 1, (i === 0 ? 0.62 : 0.42) * (ins === 'shake' ? 0.7 : 1) * (0.9 + 0.2 * r()), ins === 'drum' ? 2 : ins === 'tak' ? 1 : 3); } });
      }
      let u = 0;
      for (const [d, len] of P.bass) { const tt = t0 + u * bb, x = d === 0 ? ch[0] : d === 4 ? ch[2] : d === 7 ? ch[0] + 7 : ch[1]; const low = key + semis(scale, x) - 12; this.at(tt, bus, lamp ? 'harpLow' : 'bass', low < 34 ? low + 12 : low, tt, len * bb, 0.4, 2); u += len; }
      if (P.waltz) for (const q of [1, 2]) for (const d of [ch[1], ch[2]]) { const tt = t0 + q * bb; if (!lamp) this.at(tt, bus, 'harpLow', key + semis(scale, d), tt, 0.5, 0.16, 1); }
      if (P.waltz && lv !== 1) ch.forEach((d, j) => this.at(t0, bus, 'choir', key + semis(scale, d), t0, B * bb * 0.98, lamp ? 0.13 : 0.09, 1 + j));
      if (P.broken && (lv > 1 || id !== 'c')) [ch[0], ch[1], ch[2], ch[0] + 7, ch[2], ch[1]].forEach((d, j) => { const tt = t0 + j * (B / 6) * bb; this.at(tt, bus, P.broken, key + 12 + semis(scale, d), tt, 0.5, 0.075 + (j === 0) * 0.02, j % 2 ? 1 : 3); });
      if (P.second && !P.waltz && (lv > 1 || id === 'b')) ch.forEach((d, j) => this.at(t0, bus, P.second, key + semis(scale, d), t0, B * bb * 0.96, 0.085, 1 + j));
      if (P.hum) this.at(t0, bus, 'hum', key - 24 + semis(scale, ch[0]), t0, B * bb * 0.98, 0.12, 2);
    }
    this.grid = { t, bar: B * bb };
    let u = 0;
    const lead = lamp ? 'box' : P.lead, held = INSTRUMENTS[lead].loop;
    for (const [d, len] of Q.tune) {
      if (d !== null) {
        const tt = t + u * bb, m = key + P.octave + semis(scale, d);
        this.at(tt, bus, lead, m, tt, held ? len * bb * 0.88 : Math.max(0.7, len * bb), held ? 0.24 : 0.36, 3);
        if (P.waltz && !lamp) this.at(tt, bus, 'strings', m - 12, tt, len * bb * 0.95, lv === 3 ? 0.2 : 0.11, 1);
        if (!P.waltz && lv > 1 && id === 'a') this.at(tt, bus, 'strings', m - 12, tt, len * bb * 0.9, 0.12, 1);
        // Quill reads what was played and sends it back, a bar later
        if (P.mirror && u + B < bars * B) this.at(tt + B * bb, bus, P.mirror, m + 12, tt + B * bb, 1.2, 0.09, 0);
      }
      u += len;
    }
    this.flush();
    return t + bars * B * bb;
  }
}
