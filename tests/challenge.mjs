// How hard are the rival fights for people? Players with human limits (tests/profiles.js: the values there are stated
// assumptions) fight Morrow, Quill and Tansy as the first, second and third rival, and Alma, many times over.
//   node tests/challenge.mjs                      a short check (in npm test): who should win, who should not
//   node tests/challenge.mjs table [n] [fights]   the whole table: n fights of the learned player (default 40), half as many
//                                                 of the masher, and n / 2.5 campaigns of the first-time player (and Gentle)
//   node tests/challenge.mjs run <fight> <rank> <profile> <n> [gentle|night]   one line, with what felled them
//   node tests/challenge.mjs campaign <fight> <rank> <profile> <n> [gentle]   tries until the first win (at most 12)
// JSON=file adds the numbers to a file. Needs the dev server: npx vite --port 5174 --strictPort (or SPIRE_URL=...)
import { appendFileSync } from 'fs';
import { open, close, check, done } from './helper.mjs';

const page = await open({ width: 320, height: 180, query: '?gfx=low' });
await page.evaluate(() => { game.loop = () => {}; game.hud.tip = () => {}; });
const JOUT = process.env.JSON;
const run = (fight, rank, prof, n, o = {}) => page.evaluate(async ({ fight, rank, prof, n, o }) => {
  const { tryFight } = await import('/tests/profiles.js');
  const out = [];
  for (let i = 0; i < n; i++) out.push(await tryFight(game, fight, rank, prof, {}, o));
  return out;
}, { fight, rank, prof, n, o });
const campaign = (fight, rank, prof, n, o = {}, most = 12) => page.evaluate(async ({ fight, rank, prof, n, o, most }) => {
  const { tryFight } = await import('/tests/profiles.js');
  const out = [];
  for (let i = 0; i < n; i++) { const mem = {}, c = []; while (c.length < most) { const r = await tryFight(game, fight, rank, prof, mem, o); c.push(r); if (r.win) break; } out.push(c); }
  return out;
}, { fight, rank, prof, n, o, most });
const mid = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : NaN; };
const mean = (a) => a.reduce((x, y) => x + y, 0) / (a.length || 1);
const tally = (rs, k) => { const c = {}; for (const r of rs) if (r[k]) c[r[k]] = (c[r[k]] || 0) + 1; return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([a, b]) => `${a} ${b}`).join(', '); };
const hitBy = (rs, by = 'by') => { const c = {}; for (const r of rs) for (const [k, v] of Object.entries(r[by])) c[k] = (c[k] || 0) + v; return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, 9).map(([a, b]) => `${a} ${(b / rs.length).toFixed(1)}`).join(', '); };
const name = (f, r) => (f === 'alma' ? 'alma' : `${f}@${r}`);
const line = (f, r, p, rs, tag = '') => {
  const w = rs.filter((x) => x.win);
  console.log(`${name(f, r).padEnd(9)} ${p.padEnd(8)}${tag} win ${w.length}/${rs.length}; time ${mid(rs.map((x) => x.t))} s (wins ${mid(w.map((x) => x.t)) || '-'}); hits ${mean(rs.map((x) => x.hits)).toFixed(1)} (wins ${w.length ? mean(w.map((x) => x.hits)).toFixed(1) : '-'}); rival left ${Math.round(mean(rs.filter((x) => !x.win).map((x) => x.left)) || 0)}%; health left in wins ${Math.round(mean(w.map((x) => x.hp))) || '-'}%, flasks ${w.length ? mean(w.map((x) => x.flasks)).toFixed(1) : '-'}\n            felled by ${tally(rs, 'cause') || '-'}${rs.some((x) => x.end === 'time') ? `; ran out of time ${rs.filter((x) => x.end === 'time').length}` : ''}\n            hits by ${hitBy(rs)}${process.env.WHY ? `\n            because ${hitBy(rs, 'why')}` : ''}`);
  if (JOUT) appendFileSync(JOUT, JSON.stringify({ kind: 'run', fight: f, rank: r, prof: p, tag, rs }) + '\n');
};
const camp = (f, r, p, cs, tag = '') => {
  const tries = cs.map((c) => (c[c.length - 1].win ? c.length : 99));
  const by = (k) => tries.filter((t) => t <= k).length;
  console.log(`${name(f, r).padEnd(9)} ${p.padEnd(8)}${tag} campaign of ${cs.length}: won on try 1: ${by(1)}, by 3: ${by(3)}, by 5: ${by(5)}, by 8: ${by(8)}, by 12: ${by(12)}; median try ${mid(tries)}; time a try ${mid(cs.flat().map((x) => x.t))} s, hits ${mean(cs.flat().map((x) => x.hits)).toFixed(1)}; felled by ${tally(cs.flat(), 'cause')}`);
  if (JOUT) appendFileSync(JOUT, JSON.stringify({ kind: 'campaign', fight: f, rank: r, prof: p, tag, cs }) + '\n');
};
const [cmd, a, b, c, d, e] = process.argv.slice(2);
const FIGHTS = [['morrow', 0], ['morrow', 1], ['morrow', 2], ['quill', 0], ['quill', 1], ['quill', 2], ['third', 0], ['third', 1], ['third', 2], ['alma', 3]];
if (cmd === 'run' || cmd === 'campaign') {
  const o = { gentle: e === 'gentle', night: e === 'night' ? 1 : 0 }, tag = o.gentle ? ' gentle' : o.night ? ' night 2' : '';
  for (const f of a.split(',')) for (const r of f === 'alma' ? [3] : b.split(',').map(Number)) for (const p of c.split(',')) {
    if (cmd === 'run') line(f, r, p, await run(f, r, p, +d, o), tag); else camp(f, r, p, await campaign(f, r, p, +d, o), tag);
  }
}
if (cmd === 'table') {
  const n = +(a || 40), want = b ? b.split(',') : null;
  for (const [f, r] of FIGHTS) {
    if (want && !want.includes(`${f}${r}`) && !want.includes(f)) continue;
    line(f, r, 'masher', await run(f, r, 'masher', Math.ceil(n / 2)));
    line(f, r, 'learned', await run(f, r, 'learned', n));
    camp(f, r, 'first', await campaign(f, r, 'first', Math.ceil(n / 2.5)));
    if (r === 0 || f === 'alma') camp(f, r, 'first', await campaign(f, r, 'first', Math.ceil(n / 4), { gentle: true }), ' gentle');
  }
}
if (!cmd) {
  // the short check (wide margins: a handful of fights each; the numbers in docs/rework.md come from `table`)
  for (const [f, r] of [['morrow', 0], ['quill', 1], ['third', 2], ['alma', 3]]) {
    const m = await run(f, r, 'masher', 10), l = await run(f, r, 'learned', 6);
    line(f, r, 'masher', m); line(f, r, 'learned', l);
    // (luck wins about one fight in thirty: 7 of 200 against Morrow and Quill. Three of ten would be more than luck)
    check(m.filter((x) => x.win).length <= 2, `${name(f, r)}: pressing buttons without looking does not win (${m.filter((x) => x.win).length} of ${m.length})`);
    check(l.some((x) => x.win) && mean(l.map((x) => x.hits)) >= 2, `${name(f, r)}: someone who knows the fight can win it, and is hit now and then`);
  }
  const first = await run('alma', 3, 'first', 4);
  line('alma', 3, 'first', first);
  check(first.filter((x) => x.win).length <= 2, 'alma: a first-time player mostly loses the first try');
  const kind = await campaign('alma', 3, 'first', 2, { gentle: true }, 8);
  camp('alma', 3, 'first', kind, ' gentle');
  check(kind.every((q) => q[q.length - 1].win), 'alma, Gentle: a first-time player wins within a few tries');
}
check(page.errors.length === 0, 'no console errors' + (page.errors.length ? ': ' + page.errors.slice(0, 3).join(' | ') : ''));
await close(page);
done();
