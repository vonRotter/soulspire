// The sound (src/core/audio.js, music.js, instruments.js, src/game/soundscape.js), checked by rendering it offline: levels, keys, panning,
// that voices end and nothing piles up, and that the game plays the right thing in the right place.
//   node tests/sound.mjs            the checks (in npm test)
//   node tests/sound.mjs wav <dir>  writes a WAV of every piece, every place's air and the tells, to listen to
import { writeFileSync, mkdirSync, readFileSync, readdirSync } from 'fs';
import { open, close, check, done } from './helper.mjs';

const page = await open({ width: 640, height: 360, query: '?gfx=low' });
await page.evaluate(async () => {
  game.loop = () => {};
  const A = await import('/src/core/audio.js'), M = await import('/src/core/music.js');
  window.A = A; window.M = M;
  /** Render sec seconds offline: events [{ t, f(A, music) as text }], the game's own clock (tick) running along. */
  window.render = async (sec, events, { seed = 7, rate = 24000, every = 0.1, keep = false } = {}) => {
    const c = new OfflineAudioContext(2, Math.round(sec * rate), rate), X = A.useContext(c, seed), log = (X.music.log = []), ev = events.map((e) => ({ ...e }));
    let maxM = 0, maxL = 0, maxT = 0;
    const run = (t) => { for (const e of ev) if (!e.done && e.t <= t + 1e-6) { e.done = true; new Function('A', 'music', e.f)(A, X.music); } A.tick(); const s = A.audioStats(); maxM = Math.max(maxM, s.music); maxL = Math.max(maxL, s.live); maxT = Math.max(maxT, s.trash); };
    run(0);
    for (let t = every; t < sec; t += every) c.suspend(t).then(() => { run(t); c.resume(); });
    const b = await c.startRendering(), end = A.audioStats(); X.restore();
    const L = b.getChannelData(0), R = b.getChannelData(1), n = Math.round(rate / 10), seg = [];
    let peak = 0, l = 0, r = 0;
    for (let i = 0; i + n <= L.length; i += n) { let s = 0; for (let j = i; j < i + n; j++) { l += L[j] * L[j]; r += R[j] * R[j]; s += (L[j] * L[j] + R[j] * R[j]) / 2; peak = Math.max(peak, Math.abs(L[j]), Math.abs(R[j])); } seg.push(Math.sqrt(s / n)); }
    const loud = seg.filter((q) => q > 0.003), rms = Math.sqrt(loud.reduce((a, q) => a + q * q, 0) / (loud.length || 1));
    const pcm = keep ? [L, R].map((q) => { const o = new Int16Array(q.length); for (let i = 0; i < q.length; i++) o[i] = Math.max(-1, Math.min(1, q[i])) * 32767; let s = ''; const u = new Uint8Array(o.buffer); for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }) : null;
    return { peak: +peak.toFixed(3), db: +(20 * Math.log10(rms || 1e-9)).toFixed(1), quiet: +(1 - loud.length / seg.length).toFixed(2), tail: +(seg.at(-1) || 0).toFixed(5), lr: +(10 * Math.log10((r + 1e-9) / (l + 1e-9))).toFixed(1), log, maxM, maxL, maxT, end, pcm };
  };
});
const render = (sec, events, o) => page.evaluate(([s, e, o]) => render(s, e, o), [sec, events, o]);

/** The middle of a fight: its music, and something new to hear three times a second, several things at once at times. */
const brawl = (id, sec) => { const all = ['gold', 'glint', 'parry', 'swing', 'hit', 'swing', 'heavyHit', 'red', 'redcue', 'dodge', 'boom', 'hurt', 'floor', 'ember', 'hit', 'boom', 'block', 'stagger', 'swing', 'hit', 'hit', 'crit', 'summon', 'hollow', 'charge', 'guardBreak']; return [{ t: 0, f: `music.play('${id}', 2); A.ambience('duel')` }, ...Array.from({ length: Math.floor((sec - 2) * 3) }, (_, i) => ({ t: 1 + i / 3, f: `A.sfx('${all[i % all.length]}')${i % 4 ? '' : `; A.sfx('${all[(i * 7 + 5) % all.length]}'); A.step('heavy')`}` }))]; };
const WALKS = ['hub', 'ruins', 'library', 'terraces', 'tower', 'crown', 'home', 'light'], FIGHTS = ['morrow', 'quill', 'third', 'alma', 'echo', 'beast'];
if (process.argv[2] === 'wav') {
  const dir = (process.argv[3] || '.').replace(/\/?$/, '/'); mkdirSync(dir, { recursive: true });
  const wav = (name, r) => {
    const ch = r.pcm.map((q) => Buffer.from(q, 'base64')), n = ch[0].length / 2, o = Buffer.alloc(44 + n * 4);
    o.write('RIFF', 0); o.writeUInt32LE(36 + n * 4, 4); o.write('WAVEfmt ', 8); o.writeUInt32LE(16, 16); o.writeUInt16LE(1, 20); o.writeUInt16LE(2, 22); o.writeUInt32LE(24000, 24); o.writeUInt32LE(96000, 28); o.writeUInt16LE(4, 32); o.writeUInt16LE(16, 34); o.write('data', 36); o.writeUInt32LE(n * 4, 40);
    for (let i = 0; i < n; i++) { o.writeInt16LE(ch[0].readInt16LE(i * 2), 44 + i * 4); o.writeInt16LE(ch[1].readInt16LE(i * 2), 46 + i * 4); }
    writeFileSync(`${dir}${name}.wav`, o); console.log(`${name}.wav: loudness ${r.db} dB, peak ${r.peak}, silence ${Math.round(r.quiet * 100)}%, at most ${r.maxM + r.maxL} voices at once`);
  };
  const K = { keep: true }, place = { hub: 'hub', ruins: 'ruins', library: 'library', terraces: 'terraces', tower: 'tower', crown: 'crown', home: 'morning', light: 'night' };
  for (const w of WALKS) wav(`${w}-with-its-air`, await render(80, [{ t: 0, f: `music.play('${w}'); A.ambience('${place[w]}')` }], K));
  for (const f of FIGHTS) wav(`fight-${f}`, await render(f === 'alma' ? 105 : f === 'echo' ? 40 : 70, f === 'alma' ? [{ t: 0, f: `music.play('alma', 1)` }, { t: 34, f: `music.play('alma', 2)` }, { t: 68, f: `music.play('alma', 3)` }] : f === 'echo' ? [{ t: 0, f: `music.play('echo')` }] : [{ t: 0, f: `music.play('${f}', 1)` }, { t: 35, f: `music.play('${f}', 2)` }], K));
  wav('fight-with-its-blows', await render(24, brawl('quill', 24), K));
  wav('tells', await render(22, [['gold', 0], ['glint', 0.6], ['parry', 1], ['red', 4], ['redcue', 4.6], ['dodge', 5], ['floor', 8], ['boom', 9.2], ['hollow', 12], ['boom', 13.4], ['shots', 16], ['block', 17]].map(([n, t]) => ({ t, f: `A.sfx('${n}')` })), K));
  wav('steps', await render(14, ['grass', 'stone', 'wood', 'water', 'amber', 'heavy'].flatMap((g, i) => [0, 0.4, 0.8, 1.2].map((d) => ({ t: 0.1 + i * 2.2 + d, f: `A.step('${g}')` }))), K));
  const kinds = await page.evaluate(() => A.VOICE_KINDS);
  wav('voices', await render(kinds.length * 1.6 + 1, kinds.flatMap((k, i) => [{ t: 0.1 + i * 1.6, f: `A.voice('${k}', null, 'call')` }, { t: 0.9 + i * 1.6, f: `A.voice('${k}', null, 'down')` }]), K));
  const lines = await page.evaluate(async () => { const { t, setLang } = await import('/src/core/i18n.js'); const o = []; for (const l of ['no', 'en']) { setLang(l); for (const [w, k, far] of [['morrow', 'boss.intro1'], ['quill', 'quill.intro1'], ['third', 'third.intro1'], ['alma', 'keeper.1'], ['morrow', 'echo.m1', true]]) o.push([w, t(k), !!far]); } return o; });
  wav('talk', await render(lines.length * 5.6 + 1, lines.map(([w, x, far], i) => ({ t: 0.1 + i * 5.6, f: `A.talk('${w}', ${JSON.stringify(x)}, ${far})` })), K));
  wav('found-by-ear', await render(26, [{ t: 0, f: 'A.listener(0, 0, 0)' }, ...['fire', 'well', 'altar', 'souls'].flatMap((k, i) => Array.from({ length: 24 }, (_, j) => ({ t: i * 6.4 + j * 0.25, f: `A.beacons([{ id: '${k}', kind: '${k}', x: ${-14 + j * 1.2}, z: -8 }])` }))), { t: 25.7, f: 'A.beacons([])' }], K));
  await close(page); process.exit(0);
}

// ---- the music: levels, keys, variety, and that it ends ----
const piece = {};
for (const w of WALKS) piece[w] = await render(45, [{ t: 0, f: `music.play('${w}')` }]);
for (const f of FIGHTS) piece[f] = await render(30, [{ t: 0, f: `music.play('${f}', 1)` }, { t: 12, f: `music.play('${f}', 2)` }, { t: 22, f: `music.play(null)` }]);
const show = (ids) => ids.map((k) => `${k} ${piece[k].db}/${piece[k].peak}`).join(', ');
check(Object.values(piece).every((r) => r.peak < 0.9 && r.log.length > 4), `nothing clips, every piece plays (loudness dB / peak: ${show([...WALKS, ...FIGHTS])})`);
const range = (ids) => { const d = ids.map((k) => piece[k].db); return Math.max(...d) - Math.min(...d); };
check(range(['hub', 'ruins', 'library', 'terraces', 'tower']) < 5, `the places are about as loud as each other (within ${range(['hub', 'ruins', 'library', 'terraces', 'tower']).toFixed(1)} dB)`);
check(range(['morrow', 'quill', 'third', 'alma', 'beast']) < 5, `so are the fights (within ${range(['morrow', 'quill', 'third', 'alma', 'beast']).toFixed(1)} dB)`);
const often = WALKS.slice(0, 6); // (the two endings start with the whole tune, once)
check(often.every((k) => piece[k].quiet > 0.3), `a walk is part music, part silence (silent: ${often.map((k) => `${k} ${Math.round(piece[k].quiet * 100)}%`).join(', ')})`);
check(FIGHTS.every((k) => piece[k].end.music === 0 && piece[k].tail < 0.002), `when a fight is over its music dies away and no note is left sounding (${FIGHTS.map((k) => `${piece[k].end.music} left, tail ${piece[k].tail}`).join('; ')})`);
const keys = await page.evaluate((logs) => Object.entries(logs).map(([id, log]) => { const P = M.PIECES[id], ok = new Set([...P.scale, ...(P.scale2 || [])].map((s) => (P.key + s) % 12)); return [id, log.filter((q) => q.midi !== null && !ok.has(q.midi % 12)).length, log.length]; }), Object.fromEntries(Object.entries(piece).map(([k, r]) => [k, r.log])));
check(keys.every((k) => k[1] === 0), `every note belongs to its piece's scale (${keys.map((k) => `${k[0]} ${k[2]} notes`).join(', ')})`);
const again = await render(45, [{ t: 0, f: `music.play('hub')` }], { seed: 8 }), same = await render(45, [{ t: 0, f: `music.play('hub')` }], { seed: 7 });
const line = (r) => r.log.map((q) => `${q.ins}${q.midi}`).join(' ');
check(line(again) !== line(piece.hub) && line(same) === line(piece.hub), 'the hub is not played the same way twice (and the same seed gives the same notes, for these tests)');

// ---- effects: all heard, none too loud, all end; the two tells cannot be confused ----
const fx = await page.evaluate(async () => { const o = {}; for (const n of A.EFFECTS) { const r = await render(5.5, [{ t: 0.1, f: `A.sfx('${n}')` }]); o[n] = [r.peak, r.end.live, r.end.trash]; } for (const g of A.GROUNDS) { const r = await render(1, [{ t: 0.1, f: `A.step('${g}')` }]); o['step ' + g] = [r.peak, r.end.live, r.end.trash]; } for (const k of A.VOICE_KINDS) { const r = await render(2, [{ t: 0.1, f: `A.voice('${k}')` }]); o['voice ' + k] = [r.peak, r.end.live, r.end.trash]; } return o; });
const src = readdirSync(new URL('../src/game/', import.meta.url)).map((f) => readFileSync(new URL(`../src/game/${f}`, import.meta.url), 'utf8')).join('\n'), used = new Set([...src.matchAll(/sfx\(([^;]*?)\)/g)].flatMap((m) => [...m[1].matchAll(/'([a-zA-Z]+)'(?! ?\?)/g)].map((q) => q[1])));
const mute = [...used].filter((n) => !(n in fx) && !['volley', 'nova', 'mirror', 'feathers', 'lights', 'swarm', 'burst', 'ring', 'wave'].includes(n));
check(used.size > 25 && !mute.length, `every effect the game asks for exists (${used.size} of them${mute.length ? `; missing: ${mute.join(', ')}` : ''})`);
const bad = Object.entries(fx).filter(([, [p, l]]) => p < 0.03 || p > 0.8 || l !== 0);
check(!bad.length, `${Object.keys(fx).length} effects, steps and voices: each is heard, none is near clipping, each ends${bad.length ? `: ${JSON.stringify(bad)}` : ''}`);
const pitch = await page.evaluate(async () => { const at = async (n) => { const c = new OfflineAudioContext(1, 12000, 24000), X = A.useContext(c); A.sfx(n); const b = (await c.startRendering()).getChannelData(0); X.restore(); let hi = 0, all = 0, y = 0; for (const v of b) { y += (v - y) * 0.12; hi += (v - y) ** 2; all += v * v; } return +(hi / all).toFixed(2); }; return { gold: await at('gold'), glint: await at('glint'), red: await at('red'), redcue: await at('redcue') }; });
check(Math.min(pitch.gold, pitch.glint) > 0.6 && Math.max(pitch.red, pitch.redcue) < 0.45, `gold tells are bright, red ones dark (share of the sound above some 500 Hz: ${JSON.stringify(pitch)})`);

// ---- people talking: wordless, each in their own voice, in the rhythm of the line (core/talk.js) ----
const said = await page.evaluate(async () => {
  const T = await import('/src/core/talk.js'), { t, setLang } = await import('/src/core/i18n.js'), o = { who: {}, len: {} };
  const line = { morrow: 'boss.intro1', quill: 'quill.intro2', third: 'third.intro1', alma: 'keeper.1' };
  for (const l of ['en', 'no']) { setLang(l); for (const w in line) { const r = await render(7, [{ t: 0.1, f: `A.talk('${w}', ${JSON.stringify(t(line[w]))})` }]); o.who[`${w} ${l}`] = { peak: r.peak, db: r.db, tail: r.tail }; } }
  setLang('en');
  for (const [k, x] of Object.entries({ short: 'No.', long: 'I have waited here for a very long time, and nobody came.', novel: 'A very long line indeed. '.repeat(20) })) { const p = T.shape(x, 6); o.len[k] = +(p.at(-1).at + p.at(-1).d).toFixed(2); }
  o.max = T.LONGEST; o.same = JSON.stringify(T.shape('Who are you?')) === JSON.stringify(T.shape('Who are you?')); o.rise = T.shape('Who are you?').filter((e) => e.rise).length; o.norsk = T.shape('Så blå øy, ærlig.').filter((e) => e.kind === 'vowel').map((e) => e.v).join('');
  const cut = await render(4, [{ t: 0.1, f: `A.talk('alma', 'I have waited here for a very long time, and nobody came at all.')` }, { t: 0.8, f: 'A.hush()' }]); o.cut = cut.quiet;
  // how high each voice lies: the strongest repeat (autocorrelation) while they say the same line
  const pitch = async (w) => { const c = new OfflineAudioContext(1, 24000 * 2, 24000), X = A.useContext(c); A.talk(w, 'Ma ma ma ma ma ma ma'); const b = (await c.startRendering()).getChannelData(0); X.restore(); const f = []; for (let s = 4800; s < 26400; s += 1200) { let best = 0, at = 0, e0 = 0; for (let i = 0; i < 900; i++) e0 += b[s + i] ** 2; if (e0 < 0.05) continue; for (let L = 60; L < 260; L++) { let q = 0; for (let i = 0; i < 900; i++) q += b[s + i] * b[s + i + L]; if (q > best * 1.03) { best = q; at = L; } } if (at) f.push(24000 / at); } f.sort((a, b) => a - b); return Math.round(f[f.length >> 1] || 0); };
  o.pitch = {}; for (const w in line) o.pitch[w] = await pitch(w);
  return o;
});
const vs = Object.values(said.who), pz = Object.values(said.pitch).sort((a, b) => a - b);
check(vs.every((v) => v.peak > 0.08 && v.peak < 0.8 && v.tail < 0.002), `everyone who talks is heard, none too loud, and all fall silent after (peaks ${vs.map((v) => v.peak).join(', ')})`);
check(Math.max(...vs.map((v) => v.db)) - Math.min(...vs.map((v) => v.db)) < 6, `about as loud as each other (${vs.map((v) => v.db).join(', ')} dB)`);
check(pz[0] > 80 && pz.slice(1).every((p, i) => p > pz[i] * 1.12), `each has a voice of their own: ${Object.entries(said.pitch).map(([w, p]) => `${w} ${p} Hz`).join(', ')}`);
check(said.len.short < 0.7 && said.len.long > 2 && said.len.novel < said.max + 1, `a short line is short, a long one long, and none goes on for ever (${said.len.short}, ${said.len.long}, ${said.len.novel} s)`);
check(said.same && said.rise === 1 && said.norsk === 'ååøæi', `questions rise, and Norwegian vowels have shapes of their own (${said.norsk})`);
check(said.cut > 0.75, `a new line or a skipped one stops the voice at once (silent ${Math.round(said.cut * 100)}% of 4 s)`);

// ---- where it comes from: the same side as on the screen, fainter farther off ----
const pan = await page.evaluate(() => {
  const out = []; game.save.god = 'hearth'; game.begin(); game.state = 'play'; const P = game.player; game.opening = null;
  for (const yaw of [0, 1.1, 2.4, -2]) {
    game.camYaw = yaw; for (let i = 0; i < 40; i++) { game.camYaw = yaw; game.updateCamera(1 / 30); } game.camera.updateMatrixWorld(); game.soundFrame(1 / 30);
    for (const a of [0.6, 1.2, -0.6, -1.2]) { const f = yaw + Math.PI + a, x = P.x + Math.sin(f) * 7, z = P.z + Math.cos(f) * 7, v = P.model.group.position.clone().set(x, P.y + 1, z).project(game.camera), h = A.heard(x, z); if (v.z < 1 && Math.abs(v.x) > 0.1) out.push([+v.x.toFixed(2), +h.pan.toFixed(2)]); }
  }
  const e = A.heard; const c = game.camera.position, dir = game.camera.getWorldDirection(c.clone()), at = (d) => e(c.x + dir.x * d, c.z + dir.z * d).gain;
  return { out, fall: [6, 12, 20, 40].map((d) => +at(d).toFixed(2)) };
});
check(pan.out.length >= 8 && pan.out.every(([x, p]) => Math.sign(x) === Math.sign(p)), `a sound comes from the side where the picture shows its source, from any view (${pan.out.length} places)`);
check(pan.fall[0] > pan.fall[1] && pan.fall[1] > pan.fall[2] && pan.fall[2] > 0.05 && pan.fall[3] === 0, `it fades with distance (at 6, 12, 20 and 40 m: ${pan.fall.join(', ')})`);

// ---- a busy fight: the music with blows, tells and spells over it, at the usual volumes and at the highest ----
const busy = await render(30, brawl('quill', 30)), top = await (async () => { await page.evaluate(() => { window.was = { ...A.sound }; Object.assign(A.sound, { music: 1, fx: 1, amb: 1 }); }); const r = await render(30, brawl('quill', 30)); await page.evaluate(() => Object.assign(A.sound, window.was)); return r; })();
check(busy.peak < 0.9 && top.peak < 1, `a busy fight does not clip (peak ${busy.peak} at the usual volumes, ${top.peak} with all of them at the highest)`);

// ---- ten minutes of it: nothing piles up ----
const ten = await render(600, Array.from({ length: 292 }, (_, i) => ({ t: i * 2, f: `A.listener(0, 0, 0); ${i % 45 === 0 ? `music.play('${['hub', 'morrow', 'ruins', 'quill', 'library', 'alma', 'terraces'][(i / 45) % 7 | 0]}', 1); A.ambience('${['hub', 'duel', 'ruins', 'duel', 'library', 'tower', 'terraces'][(i / 45) % 7 | 0]}');` : ''} for (const n of ['gold', 'glint', 'hit', 'swing', 'boom']) A.sfx(n, { x: ${(i % 9) - 4}, z: -8 }); A.beacons(${i % 10 < 5 ? `[{ id: 'a${i % 20}', kind: '${['fire', 'well', 'altar', 'souls'][i % 4]}', x: 3, z: -5 }]` : '[]'});` })).concat([{ t: 588, f: 'music.play(null); A.beacons([]); A.ambience("none")' }]), { rate: 8000, every: 0.25 });
check(ten.maxM < 70 && ten.maxL <= 72 && ten.maxT < 160 && ten.end.music === 0 && ten.end.waiting === 0 && ten.end.beacons.length === 0 && ten.end.live === 0, `ten minutes: at most ${ten.maxM} notes and ${ten.maxL} effects at once, ${ten.end.music + ten.end.live} at the end (${ten.log.length} notes played)`);

// ---- in the game: what plays where ----
await page.keyboard.press('KeyM');
await page.waitForFunction(() => { A.wake(); return A.audioStats().samples >= 21; }, null, { timeout: 30000 }); // (the worker makes the instruments)
const place = await page.evaluate(async () => {
  const L = await import('/src/game/layout.js'), T = await import('/src/game/towermap.js'), P = game.player, o = {};
  const at = (x, z) => { P.x = x; P.z = z; game.opening = null; game.camSnap = true; game.updateCamera(1 / 30); game.snd.t = 0; game.soundFrame(0.1); const s = A.audioStats(); return [s.piece, s.air, +s.ducked.toFixed(2)]; };
  game.state = 'play'; game.foes.forEach((e) => { e.alive = false; });
  o.state = A.audioStats().state;
  o.hub = at(0, 30); o.ruins = at(-12, -120); o.library = at(-120, 6); o.terraces = at(128, 38);
  game.save.lit.ruins = true; const s = L.SHRINES.find((q) => q.id === 'ruins'); o.shrine = at(s.x + 1, s.z + 1);
  o.fire = A.audioStats().beacons; const w = L.WELLS[0]; at(w.x + 5, w.z); o.well = A.audioStats().beacons;
  o.tower = at(T.FLOORS[0].cx, 0); o.crown = at(T.FLOORS[3].cx, 0);
  const duel = (B, x, z, phase = 1) => { B.state = 'duel'; B.phase = phase; const r = [...at(x, z), A.audioStats().level]; B.state = 'wait'; return r; };
  o.morrow = duel(game.boss, L.ARENA.x, L.ARENA.z); o.quill = duel(game.quill, L.READ.x, L.READ.z, 2); o.third = duel(game.third, L.SUMMIT.x, L.SUMMIT.z); o.alma = duel(game.keeper, T.FLOORS[3].cx, 0, 3);
  game.save.spire = { ...(game.save.spire || {}), choice: 'home', won: true }; game.moodId = 'home'; o.after = at(0, 30); game.moodId = null; game.state = 'fade'; o.fade = at(0, 30); game.state = 'play';
  o.ground = { grass: game.underfoot(-20, 20), deck: game.underfoot(-135, 6), tower: game.underfoot(700, 5) };
  return o;
});
check(place.state === 'running', 'the sound starts with the first press of a key');
check(['hub', 'ruins', 'library', 'terraces'].every((k) => place[k][0] === k && place[k][1] === k), `each region has its own music and air (${JSON.stringify([place.hub, place.ruins, place.library, place.terraces])})`);
check(place.shrine[2] < 0.2 && place.fire.includes('f-ruins'), `at a shrine the music steps back and the fire is heard (${JSON.stringify([place.shrine, place.fire])})`);
check(place.well.includes('w-hub-well'), 'a mana well that is not yours is heard near it');
check(place.tower[0] === 'tower' && place.crown[0] === 'crown', 'the tower and its crown have their own');
check(place.morrow[0] === 'morrow' && place.quill[0] === 'quill' && place.quill[3] === 2 && place.third[0] === 'third' && place.alma[0] === 'alma' && place.alma[3] === 3, `each rival has a theme, and it follows the part of the fight (${JSON.stringify([place.morrow, place.quill, place.third, place.alma])})`);
check(place.after[0] === 'home' && place.after[1] === 'morning' && place.fade[0] === null, 'after the ending the vale sounds different; the fade is silent');
check(place.ground.grass === 'grass' && place.ground.deck === 'wood' && place.ground.tower === 'stone', `footsteps go by the ground (${JSON.stringify(place.ground)})`);

// ---- the Sound page, mute, the controller ----
const menu = await page.evaluate(async () => {
  const o = {}, press = (b, m = { x: 0, y: 0 }) => { game.input.fake = { held: new Set([b]), move: m }; game.step(1 / 30); game.input.fake = { held: new Set(), move: { x: 0, y: 0 } }; game.step(1 / 30); };
  game.state = 'play'; game.pause(); const i = game.hud.menuState.items.findIndex((q) => q.label === (document.documentElement.lang === 'no' ? 'Lyd' : 'Sound')); o.there = i >= 0; game.hud.menuState.index = i; game.hud.pick();
  A.setSound({ music: 0.6, fx: 0.8, amb: 0.8, muted: false, rumble: true }); game.showSound(() => game.pause());
  press('right'); o.up = A.sound.music; press('left'); press('left'); o.down = A.sound.music;
  o.kept = JSON.parse(localStorage.getItem('soulspire.sound')).music;
  A.setMuted(true); o.muted = A.muted && A.sound.muted; const m0 = A.audioStats().made; A.sfx('hit'); o.silent = A.audioStats().made === m0; A.setMuted(false); await new Promise((r) => setTimeout(r, 60)); A.sfx('parry'); o.back = A.audioStats().made > m0;
  // a pad that can shake
  const calls = []; const real = navigator.getGamepads; navigator.getGamepads = () => [{ mapping: 'standard', buttons: [], axes: [0, 0, 0, 0], vibrationActuator: { playEffect: (k, q) => { calls.push(q); return Promise.resolve(); } } }];
  game.hud.menu(null); game.state = 'play'; game.input.fake = { held: new Set(), move: { x: 0, y: 0 } }; const P = game.player; P.inv = 0; P.hp = P.maxHp; A.rumble.until = 0; game.hurtPlayer(12, { x: 0.1, z: 0 }); o.hit = calls.length; o.short = calls.every((q) => q.duration <= 260);
  A.setSound({ rumble: false }); A.rumble.until = 0; P.inv = 0; P.hp = P.maxHp; game.hurtPlayer(12, { x: 0.1, z: 0 }); o.off = calls.length === o.hit; A.setSound({ rumble: true }); navigator.getGamepads = real;
  return o;
});
check(menu.there && menu.up === 0.8 && Math.abs(menu.down - 0.4) < 1e-6 && Math.abs(menu.kept - 0.4) < 1e-6, `Pause has a Sound page; left and right change a volume, and it is remembered (${JSON.stringify(menu)})`);
check(menu.muted && menu.silent && menu.back, 'mute silences everything, and sound comes back');
check(menu.hit === 1 && menu.short && menu.off, 'a hit shakes the controller briefly, and not when that is switched off');

// ---- what it costs ----
const cost = await page.evaluate(async () => {
  game.state = 'play'; game.boss.state = 'duel'; game.boss.phase = 2; const P = game.player, L = await import('/src/game/layout.js'); P.x = L.ARENA.x; P.z = L.ARENA.z + 5; const ts = []; let n = 0;
  for (let i = 0; i < 360; i++) { await new Promise((r) => setTimeout(r, 16)); if (i % 12 === 0) A.sfx('gold', game.boss); const t = performance.now(); game.soundFrame(1 / 60); ts.push(performance.now() - t); const s = A.audioStats(); n = Math.max(n, s.live + s.music); }
  game.boss.state = 'wait'; ts.sort((a, b) => a - b); return { mean: +(ts.reduce((a, b) => a + b, 0) / ts.length).toFixed(3), p95: +ts[342].toFixed(2), worst: +ts.at(-1).toFixed(1), voices: n };
});
check(cost.mean < 1 && cost.voices < 90, `in a duel the sound costs ${cost.mean} ms a frame (95 of 100 frames under ${cost.p95} ms, worst ${cost.worst} ms), at most ${cost.voices} voices at once`);
check(page.errors.length === 0, 'no console errors' + (page.errors.length ? ': ' + page.errors.slice(0, 3).join(' | ') : ''));
await close(page);
done();
