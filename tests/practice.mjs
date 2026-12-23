// The practice ring (practice.js): every move is learned by doing it, with real button presses and the real timing;
// doing it wrong does not count and says what was wrong; nothing there hurts; the souls come once; it keeps out of the
// rest of the game (camps, creatures, the way past it); sparring gets quicker and keeps the best run.
// Needs the dev server: npx vite --port 5174 --strictPort
import { open, close, check, done, SHOTS } from './helper.mjs';

const page = await open(SHOTS ? { query: '?gfx=high' } : {});
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
const shot = async (n) => { if (!SHOTS) return; await page.waitForTimeout(300); await page.evaluate(() => { for (let i = 0; i < 4; i++) { game.render(); } }); await page.screenshot({ path: `${SHOTS}/practice-${n}.png` }); };
await page.evaluate(() => {
  localStorage.clear(); game.save = { ...game.save, god: 'hearth' }; game.begin(); game.loop = () => {}; // (the test turns the clock itself)
  const I = game.input, S = game.straw, P = game.player;
  window.T = {
    /** Stand before him, d metres off, looking at him. */
    at(d, side = 0) {
      const a = S.face + side; Object.assign(P, { x: S.x + Math.sin(a) * d, z: S.z + Math.cos(a) * d, hp: 100, stam: 100, stamWait: 0, mana: 100, atk: null, buf: null, cast: null, roll: 0, stun: 0, down: 0, getUp: 0, inv: 0, block: false, parryCd: 0, vx: 0, vz: 0, lock: null });
      P.face = a + Math.PI; game.camYaw = a; game.camSnap = true; I.fake = { held: new Set(), move: { x: 0, y: 0 } };
    },
    hold(n, held = [], move = { x: 0, y: 0 }) { for (let i = 0; i < n; i++) { I.fake.held = new Set(held); I.fake.move = move; game.hitStop = 0; game.step(1 / 60); } I.fake.held = new Set(); I.fake.move = { x: 0, y: 0 }; },
    tap(b, move) { T.hold(3, [b], move); T.hold(1, [], move); },
    /** Wait for his next wind-up to have t seconds left. */
    until(t, held = []) { for (let i = 0; i < 900; i++) { if (S.state === 'wind' && S.t <= t) return S.kindOf; T.hold(1, held); } return null; },
    after(held = []) { S.strike = 0; for (let i = 0; i < 300 && S.state === 'wind' && !S.strike; i++) T.hold(1, held); if (!S.spar) T.hold(2, held); }, // (to the blow, no further: when sparring the next may come at once),
    say: () => game.practiceHint()?.text || '',
    done: () => [...game.practiceState().done],
  };
});

// ---------- where it is ----------
const place = await page.evaluate(async () => {
  const L = await import('/src/game/layout.js'), S = game.straw, P = game.player, cam = Math.atan2(-Math.sin(game.camYaw), -Math.cos(game.camYaw)), to = Math.atan2(S.x - P.x, S.z - P.z);
  const off = Math.abs(((to - cam + Math.PI * 3) % (Math.PI * 2)) - Math.PI) * 57.3, onPath = [];
  for (const [name, r] of Object.entries(L.ROUTES)) r.slice(1).forEach((b, i) => {
    const a = r[i], dx = b[0] - a[0], dz = b[1] - a[1], k = Math.max(0, Math.min(1, ((S.x - a[0]) * dx + (S.z - a[1]) * dz) / (dx * dx + dz * dz)));
    if (Math.hypot(a[0] + dx * k - S.x, a[1] + dz * k - S.z) < L.PRACTICE.stones + 0.5) onPath.push(name);
  });
  return { d: Math.hypot(S.x - P.x, S.z - P.z), off, onPath, camp: Math.min(...game.foes.map((f) => Math.hypot(f.x - S.x, f.z - S.z))), foes: game.foes.includes(S), tg: game.targets().includes(S) };
});
check(place.d < 18 && place.off < 45, `you see it when the game begins: ${place.d.toFixed(0)} m off, ${place.off.toFixed(0)}° from the middle of the view`);
check(place.onPath.length === 0 && place.camp > 25, `it stands beside the way, far from any camp (${place.camp.toFixed(0)} m; on it: ${place.onPath.join() || 'none'})`);
check(!place.foes && !place.tg, 'he is no foe of the vale, and nobody aims at him from the landing');

// ---------- strike ----------
const strike = await page.evaluate(() => {
  const out = {}; T.at(5.6); T.hold(60); out.far = T.say(); out.quiet = game.straw.state;
  T.at(1.7); T.hold(10); out.hint = T.say(); out.key = game.practiceHint().key; out.lockable = game.targets().includes(game.straw);
  T.tap('light'); T.hold(80); out.one = [T.done().length, game.straw.n]; // one blow, then a long wait: the combo starts over
  T.tap('light'); T.hold(80); out.again = [T.done().length, game.straw.n];
  return out;
});
await shot('strike');
strike.three = await page.evaluate(() => { T.at(1.7); T.hold(30); for (let i = 0; i < 6 && !T.done().length; i++) { T.tap('light'); T.hold(22); } return [T.done(), !!game.save.tips.attack, game.straw.alive]; });
check(strike.far.includes('closer') && strike.quiet === 'post', 'at the edge of the ring he only asks you closer');
check(/three/.test(strike.hint) && strike.key === 'Left mouse' && strike.lockable, `the line says what to do and with what (${strike.hint}: ${strike.key})`);
check(strike.one[0] === 0 && strike.again[0] === 0 && strike.again[1] === 1, 'single blows do not light the stone: it takes a combo');
check(strike.three[0].join() === 'strike' && strike.three[1], 'three in a row light the first stone, and the vale does not tell you again');

// ---------- guard ----------
const guard = await page.evaluate(() => {
  const out = {}; T.at(2); out.kind = T.until(0.1); T.after(); out.hit = [T.done().length, P0(), T.say()]; function P0() { return game.player.hp; }
  T.at(2); T.until(0.5); T.hold(1, ['block']); T.after(['block']); out.one = [T.done().length, game.straw.n];
  return out;
});
guard.glow = await page.evaluate(() => { T.at(2.1); T.until(0.2); let k = 0; game.straw.obj.traverse((o) => { if (o.isMesh && o.visible && o.material.emissiveIntensity > 1 && o.material.emissive.r > 0.9) k++; }); return k; }); await shot('gold');
guard.two = await page.evaluate(() => { for (let i = 0; i < 3 && T.done().length < 2; i++) { T.at(2); T.until(0.5); T.hold(1, ['block']); T.after(['block']); } return T.done(); });
check(guard.glow >= 3, `he glows, body and mallet, when a blow is on its way (${guard.glow} parts)`);
check(guard.kind === 'gold' && guard.hit[0] === 1 && guard.hit[1] === 100, 'his gold blow knocks you, but takes no health');
check(guard.one[0] === 1 && guard.one[1] === 1 && guard.two.join() === 'strike,guard', 'two blows on the guard light the second stone');

// ---------- roll ----------
const roll = await page.evaluate(() => {
  const out = {}; T.at(2); out.kind = T.until(1); T.hold(1, ['block']); T.after(['block']); out.guard = [T.say(), T.done().length, game.player.hp];
  T.at(2); T.until(0.95); T.tap('dodge'); T.after(); out.early = [T.say(), T.done().length];
  T.at(1.5); T.until(0.95); T.tap('dodge', { x: 0, y: -1 }); T.after(); out.away = [T.say(), T.done().length];
  T.at(2); T.until(0.3); T.after(); out.late = [T.say(), T.done().length];
  T.at(3.4); T.hold(5); T.until(0.5); T.hold(40, [], { x: 0, y: -1 }); out.walked = [T.done().length, Math.hypot(game.player.x - game.straw.x, game.player.z - game.straw.z) > 3.3];
  return out;
});
await page.evaluate(() => { T.at(2.3); T.until(0.36); }); await shot('red');
roll.ok = await page.evaluate(() => { for (let i = 0; i < 4 && T.done().length < 3; i++) { T.at(2); T.until(0.2); T.tap('dodge', { x: 1, y: 0 }); T.after(); T.hold(20); } return T.done(); });
check(roll.kind === 'red' && /guard/.test(roll.guard[0]) && roll.guard[1] === 2 && roll.guard[2] === 100, `a guard does not stop red, and he says so (${roll.guard[0]})`);
check(/early/.test(roll.early[0]) && roll.early[1] === 2 && roll.away[1] === 2 && /early/.test(roll.away[0]), `rolling too early (on the spot, or away) does not count, and he says so (${roll.early[0]})`);
check(/flares/.test(roll.late[0]) && roll.late[1] === 2, `standing still does not count (${roll.late[0]})`);
check(roll.walked[0] === 2 && roll.walked[1], 'walking out of reach is safe but does not count');
check(roll.ok.join() === 'strike,guard,roll', 'two rolls at the red flare light the third stone');

// ---------- heavy, spell ----------
const two = await page.evaluate(() => {
  const out = {}; T.at(1.9); T.hold(40); T.tap('heavy'); T.hold(60); out.quick = [T.done().length, T.say()];
  T.at(1.9); T.hold(20); T.hold(90, ['heavy']); T.hold(50); out.heavy = T.done();
  T.at(5); T.hold(40); out.hint = T.say(); T.tap('cast1'); T.hold(90); out.spell = T.done(); return out;
});
check(two.quick[0] === 3 && /longer/.test(two.quick[1]), 'a quick heavy blow is not enough: he asks you to hold it');
check(two.heavy.at(-1) === 'heavy' && two.spell.at(-1) === 'spell' && /spell/.test(two.hint), 'a charged blow lights the fourth stone, a spell the fifth (from where you stand)');

// ---------- parry, the hard one ----------
const parry = await page.evaluate(() => {
  const out = {}; T.at(2); T.until(0.6); T.hold(1, ['block']); T.after(['block']); out.early = [T.say(), T.done().length];
  T.at(2); T.until(0.04); T.after(); out.none = [T.say(), T.done().length];
  T.at(2); T.until(0.12); T.after(['block']); out.parried = [game.straw.state, T.done().length, game.findCrit()?.kind]; out.souls = game.player.souls ?? game.save.souls; return out;
});
await shot('parry');
parry.ok = await page.evaluate(() => { const n = game.dropped?.length; T.tap('light'); T.hold(60); return [T.done(), game.hud.toastEl.textContent, n]; });
await shot('done');
check(/early/.test(parry.early[0]) && parry.early[1] === 5 && /late/i.test(parry.none[0]) && parry.none[1] === 5, `the last stone tells early from late (${parry.early[0]} / ${parry.none[0]})`);
check(parry.parried[0] === 'stagger' && parry.parried[1] === 5, 'a parry at the flash makes him reel: the stone waits for the blow that follows');
check(parry.ok[0].length === 6, `the riposte lights the sixth (${parry.ok[0].join()})`);

// ---------- afterwards ----------
const after = await page.evaluate(() => {
  const out = {}, had = () => game.save.souls; T.hold(200); const a = had(); T.at(1.7); T.hold(240); out.quiet = game.straw.state; out.gained = had();
  out.use = game.nearPractice()?.label; T.tap('use'); out.on = !!game.straw.spar;
  const winds = []; let n = 0;
  for (let i = 0; i < 40 && game.straw.spar; i++) { // answer him right every time, with his real signs
    const S = game.straw; Object.assign(game.player, { stam: 100, inv: 0, roll: 0, stun: 0 }); T.at(2); const k = T.until(k0()); winds.push(S.windBase);
    if (S.kindOf === 'gold') T.after(['block']); else { T.tap('dodge', { x: 1, y: 0 }); T.after(); }
    n++; if (S.spar) out.n = S.spar.n; if (out.n >= 16) break; function k0() { return 0.2; }
  }
  out.winds = [winds[0], Math.min(...winds)]; out.rounds = n;
  T.at(2); game.straw.next = false; for (let i = 0; i < 4 && game.straw.spar; i++) { T.at(2); T.until(0.02); T.after(); } out.ended = !game.straw.spar; out.best = game.practiceState().best; out.hp = game.player.hp;
  out.saved = JSON.parse(JSON.stringify(game.save.practice)); return out;
});
check(after.quiet === 'post' && /Spar/.test(after.use || ''), 'with all six lit he stands still until you ask him to spar');
check(after.on && after.n >= 12, `sparring counts what you answer right (${after.n} in ${after.rounds} rounds)`);
check(after.winds[1] < after.winds[0] * 0.85, `he gets quicker as you go (${after.winds.map((w) => w.toFixed(2))} s to wind up)`);
check(after.ended && after.best === after.n && after.saved.best === after.n && after.hp === 100, `one hit ends it, and the best run is kept (${after.best})`);
const souls = await page.evaluate(() => { const S = game.save; T.at(1.6); T.hold(200); return { s: S.souls, gift: S.practice.gift, done: S.practice.done.length }; });
check(souls.s >= 7 && souls.gift === true, `his sack gave souls for the stones and for a long run (${souls.s} now)`);

// ---------- it keeps to itself ----------
const alone = await page.evaluate(() => {
  const out = {}, S = game.straw; T.at(2.5); out.army = game.attackTarget() === S; out.tgs = game.targets().filter((e) => !e.echo && !e.sealed).includes(S); game.player.lock = null;
  Object.assign(game.player, { x: S.x + 30, z: S.z }); T.hold(5); out.awayHint = game.practiceHint(); out.away = game.targets().includes(S);
  // him in the middle and his stones are solid; you can walk between the stones
  const hit = (x, z) => game.world.obstacles.some((o) => Math.hypot(o.x - x, o.z - z) < o.r); out.solid = hit(S.x, S.z) && S.stones.every((s) => hit(s.position.x, s.position.z));
  out.gap = Math.min(...S.stones.slice(1).map((s, i) => Math.hypot(s.position.x - S.stones[i].position.x, s.position.z - S.stones[i].position.z))) - 0.9; return out;
});
check(!alone.army && !alone.tgs, 'your creatures leave him alone');
check(!alone.awayHint && !alone.away, 'away from the ring he is out of the game');
check(alone.solid && alone.gap > 1.1, `he and his stones are solid, with room to walk between (${alone.gap.toFixed(1)} m)`);
check(errs.length === 0, `no errors (${errs.slice(0, 2)})`);
await close(page);
done();
