import * as THREE from 'three';
import { t, addStrings } from '../core/i18n.js';
import { sfx, rumble } from '../core/audio.js';
import { heightAt } from './terrain.js';
import { PRACTICE } from './layout.js';
import { inTower } from './towermap.js';
import { makeQuintain, makePracticeStone, setGlow } from './models.js';
import { turnTo } from './combat.js';
import { RED_CUE } from './bosses.js';

// The practice ring in the hub, a few steps off the way from the landing: an old straw man on a post, and a stone for
// each thing a wizard has to be able to do. You learn by doing it: the stone that waits shows what in a picture, and
// lights when you have done it. The straw man's blows have the timing and the signs of real ones (gold: guard, red:
// roll) but take no health, and he tells you what went wrong: too early, or too late. Nobody has to stop here, and it is
// never used up: with every stone lit he spars, faster and trickier for as long as you answer him right.

export const STEPS = ['strike', 'guard', 'roll', 'heavy', 'spell', 'parry'];
/** How many times each has to be done (strike: a whole combo; parry: with its riposte). */
const NEED = { strike: 3, guard: 2, roll: 2, heavy: 1, spell: 1, parry: 1 };
/** What a stone teaches need not be told again out in the vale. */
const TOLD = { strike: ['attack'], guard: ['block', 'guard'], roll: ['red'], heavy: [], spell: ['magic'], parry: ['parry', 'riposte'] };
const BLOW = { gold: { wind: 1.05, reach: 2.3, arc: 0.1, rest: 1.1, weight: 12 }, red: { wind: 1.15, ring: 2.9, rest: 1.3 } };
/** Sparring: each right answer makes him a little quicker (down to `least` of the time); from `hold` he may hold a blow
 * back, from `twice` strike again at once. A parry counts two, a block or a roll one. */
export const SPAR = { quick: 0.018, least: 0.6, hold: 4, twice: 9, gift: 12, souls: 4 };
const NEAR = 3.7, GOLD = 0xffb52a, RED = 0xff3a28;

addStrings({
  en: {
    'pr.name': 'Strawley', 'pr.hello': 'An old straw man, and six stones. Step up to him.', 'pr.closer': 'Step closer to Strawley',
    'pr.strike': 'Strike three times, one after the other', 'pr.guard': 'Hold up your guard when he glows gold', 'pr.roll': 'He glows red: roll when it flares',
    'pr.heavy': 'Hold it, and let go when the staff shines', 'pr.spell': 'Cast a spell at him', 'pr.parry': 'Raise your guard just as the gold flashes, then strike',
    'pr.early': 'Too early! Wait for the flash.', 'pr.late': 'Too late! Go at the flash.', 'pr.earlyRoll': 'Too early! Roll when the red flares.', 'pr.lateRoll': 'Roll when the red flares!',
    'pr.stay': 'Stay close, and roll right through it!', 'pr.again': 'Strike again at once!', 'pr.longer': 'Hold it longer!', 'pr.held': 'Blocked! To parry, raise it just as it flashes.', 'pr.redGuard': 'No guard stops red. Roll!',
    'pr.good': 'Good!', 'pr.done': 'All six stones are lit! Strawley will spar with you whenever you like.', 'pr.spar': 'Spar with Strawley', 'pr.count': '{n} in a row. Best: {best}',
    'pr.end': '{n} in a row!', 'pr.best': '{n} in a row: your best!', 'pr.gift': 'Souls from Strawley\'s sack!', 'pr.lmb': 'Left mouse', 'pr.rmb': 'Right mouse', 'pr.space': 'Space',
  },
  no: {
    'pr.name': 'Halmar', 'pr.hello': 'En gammel halmmann og seks steiner. Gå bort til ham.', 'pr.closer': 'Gå nærmere Halmar',
    'pr.strike': 'Slå tre ganger, rett etter hverandre', 'pr.guard': 'Hold vernet oppe når han lyser gyllent', 'pr.roll': 'Han lyser rødt: rull når det blusser opp',
    'pr.heavy': 'Hold inne, og slipp når staven skinner', 'pr.spell': 'Kast en trylleformel på ham', 'pr.parry': 'Løft vernet akkurat når gullet blinker, og slå så',
    'pr.early': 'For tidlig! Vent på blinket.', 'pr.late': 'For sent! Gjør det når det blinker.', 'pr.earlyRoll': 'For tidlig! Rull når det røde blusser opp.', 'pr.lateRoll': 'Rull når det røde blusser opp!',
    'pr.stay': 'Bli stående nær, og rull tvers gjennom!', 'pr.again': 'Slå igjen med en gang!', 'pr.longer': 'Hold lenger!', 'pr.held': 'Blokkert! For å parere må du løfte vernet akkurat når det blinker.', 'pr.redGuard': 'Vernet stopper ikke rødt. Rull!',
    'pr.good': 'Bra!', 'pr.done': 'Alle seks steinene lyser! Halmar øver med deg når du vil.', 'pr.spar': 'Øv mot Halmar', 'pr.count': '{n} på rad. Beste: {best}',
    'pr.end': '{n} på rad!', 'pr.best': '{n} på rad: ny rekord!', 'pr.gift': 'Sjeler fra sekken til Halmar!', 'pr.lmb': 'Venstre mus', 'pr.rmb': 'Høyre mus', 'pr.space': 'Mellomrom',
  },
});

export const PracticeMixin = {
  makePractice() {
    const { x, z, face } = PRACTICE, obj = makeQuintain(), y = heightAt(x, z), group = new THREE.Group();
    obj.position.set(x, y, z); obj.scale.setScalar(1.42); // (his face and glow show over your hat from right behind you)
    const stones = STEPS.map((id, i) => {
      const a = face + Math.PI + (i - (STEPS.length - 1) / 2) * -0.5, sx = x + Math.sin(a) * PRACTICE.stones, sz = z + Math.cos(a) * PRACTICE.stones, s = makePracticeStone(id, i);
      s.position.set(sx, heightAt(sx, sz) - 0.08, sz); s.rotation.y = a + Math.PI; group.add(s);
      this.world.block(sx, sz, 0.45, true);
      return s;
    });
    this.world.block(x, z, 0.42, true);
    group.add(obj); this.scene.add(group);
    this.straw = {
      kind: 'straw', practice: true, sealed: true, alive: true, def: { r: 0.45, noBackstab: true }, obj, group, stones, x, z, hp: 1, max: 1, face, state: 'post', t: 0, cool: 1.2, push: { x: 0, z: 0 }, ripost: 0, held: 0, flash: 0, strike: 0, reel: 0,
      n: 0, note: '', noteT: 0, guardAt: -9, rollAt: -9, clock: 0, spar: null,
      armor: (dmg, o) => { this.strawHit(o); return 0; }, // (nothing hurts him; it only counts)
    };
  },

  /** What is saved: the stones lit, the longest run in sparring, and whether his sack's extra souls are given. */
  practiceState() { return (this.save.practice ||= { done: [], best: 0 }); },
  /** The stone that waits, or null when all are lit. */
  practiceStep() { return STEPS.find((id) => !this.practiceState().done.includes(id)) || null; },
  inPractice(r = PRACTICE.r) { const P = this.player; return Math.hypot(P.x - PRACTICE.x, P.z - PRACTICE.z) < r; },

  updatePractice(dt) {
    const S = this.straw, P = this.player, d = Math.hypot(P.x - S.x, P.z - S.z), step = this.practiceStep();
    S.group.visible = d < 120 && !inTower(P.x);
    if (!S.group.visible) return;
    S.clock += dt; S.t -= dt; S.cool -= dt; S.noteT -= dt; S.flash -= dt; S.ripost = Math.max(0, S.ripost - dt); S.strike = Math.max(0, S.strike - dt * 1.7);
    // when the guard went up and the roll began: whether it was too early or too late is told from these
    if (P.block && !S.wasBlock) S.guardAt = S.clock;
    if (P.roll > 0 && !S.wasRoll) S.rollAt = S.clock;
    S.wasBlock = P.block; S.wasRoll = P.roll > 0;
    const here = d < PRACTICE.r;
    if (!here && S.spar) this.sparEnd();
    if (here && step && S.step !== step) this.practiceStart(step);
    if (S.held > 0) { S.held -= dt; if (S.held <= 0) { S.state = 'post'; S.cool = 1.2; } } else if (S.state === 'wind') this.strawWind(dt, here);
    else if (S.state === 'stagger') { if (S.t <= 0) { S.state = 'post'; S.cool = 1; if (step === 'parry' && here) this.practiceNote('pr.parry'); } } else {
      if (d < 16) S.face = turnTo(S.face, Math.atan2(P.x - S.x, P.z - S.z), dt * (here ? 5 : 1.6));
      if (S.state === 'rest' && S.t <= 0) S.state = 'post';
      const hits = S.spar || ['guard', 'roll', 'parry'].includes(step);
      if (here && hits && d < NEAR && S.state === 'post' && S.cool <= 0 && !P.ritual) this.strawStart(S.spar ? (Math.random() < 0.42 ? 'red' : 'gold') : step === 'roll' ? 'red' : 'gold');
    }
    // his looks
    if (S.state !== 'wind') setGlow(S.obj, S.flash > 0 ? 0.8 : S.ripost > 0 ? 0.4 + 0.25 * Math.sin(this.time * 14) : 0, S.flash > 0 ? 0xffffff : 0xffe08a);
    S.reel += ((S.state === 'stagger' || S.held > 0 ? 1 : 0) - S.reel) * Math.min(1, dt * 9);
    S.obj.rotation.y = S.face;
    S.obj.userData.anim({ t: this.time, wind: S.state === 'wind' ? Math.min(1, (S.wind - S.t) / S.windBase) : -1, red: S.kindOf === 'red', strike: S.strike, stagger: S.reel, hit: Math.max(0, S.flash), wave: d < 13 && !here && !this.save.practice?.done.length });
    S.stones.forEach((s, i) => s.userData.light(this.practiceState().done.includes(STEPS[i]) ? 1 : 0, here && STEPS[i] === step ? 0.6 + 0.4 * Math.sin(this.time * 4) : 0, this.time + i, S.pop === i ? Math.max(0, (S.popT -= dt)) : 0));
  },

  practiceStart(step) {
    const S = this.straw; S.step = step; S.n = 0; S.cool = 1.6;
    for (const id of TOLD[step]) this.save.tips[id] = true;
    this.say(t(`pr.${step}`));
  },
  practiceNote(key, s = 2) { const S = this.straw; S.note = key; S.noteT = s; },

  /** One right answer: the stone fills, and lights when it has enough. */
  practiceGood(step, n = this.straw.n + 1) {
    const S = this.straw;
    if (this.practiceStep() !== step || !this.inPractice()) return;
    S.n = n;
    if (S.n < NEED[step]) { sfx('select'); if (step !== 'strike') this.practiceNote('pr.good', 1); return; }
    const i = STEPS.indexOf(step), s = S.stones[i], SV = this.practiceState();
    SV.done.push(step); S.n = 0; S.pop = i; S.popT = 0.6; S.cool = 2; S.note = 'pr.good'; S.noteT = 1.1;
    this.fx.poof(s.position.x, s.position.y + 1.7, s.position.z, 0xffd27a, 16, 0.09, 2.4);
    sfx('lampOn'); rumble(0.2, 0.4, 120);
    if (!this.practiceStep()) {
      this.fx.ring(S.x, heightAt(S.x, S.z), S.z, PRACTICE.stones, 0xffd27a, 0.8); sfx('win');
      this.hud.toast(t('pr.done'), 6); this.say(t('pr.done')); this.strawGift(SPAR.souls);
    }
    this.store();
  },

  /** Souls out of his sack, onto the ground (enough to call a first creature). */
  strawGift(n) { const S = this.straw, f = S.face; this.releaseSoul(S.x + Math.sin(f) * 1.6, S.z + Math.cos(f) * 1.6, n, true); },

  /** A blow of yours reaches him. */
  strawHit(o) {
    const S = this.straw, P = this.player, step = this.practiceStep();
    if (o.creature) return;
    S.flash = 0.12;
    if (S.state === 'post') { S.reel = Math.max(S.reel, o.heavy ? 0.9 : 0.45); }
    if (o.crit) { S.ripost = 0; S.reel = 1.4; if (step === 'parry') this.practiceGood('parry'); return; }
    if (step === 'strike' && o.staff && !o.heavy) {
      const n = { l1: 1, l2: 2, l3: 3 }[P.atk?.id] || 1;
      if (n === 1 && S.n === 1) this.practiceNote('pr.again');
      this.practiceGood('strike', n);
    } else if (step === 'heavy' && o.staff) { if (o.charged) this.practiceGood('heavy'); else this.practiceNote('pr.longer'); } else if (step === 'spell' && !o.staff) this.practiceGood('spell');
  },

  /** He winds up: gold (guard it, or parry it) or red (roll). */
  strawStart(kind, again = false) {
    const S = this.straw, n = S.spar?.n || 0, k = (S.spar ? Math.max(SPAR.least, 1 - n * SPAR.quick) : 1) * (again ? 0.65 : 1) * this.windK;
    S.kindOf = kind; S.mv = BLOW[kind]; S.state = 'wind'; S.cue = false;
    S.windBase = S.mv.wind * k; S.hold = S.spar && !again && n >= SPAR.hold && Math.random() < 0.35 ? 0.3 + Math.random() * 0.35 : 0;
    S.wind = S.t = S.windBase + S.hold;
    S.next = S.spar && !again && n >= SPAR.twice && Math.random() < 0.4;
    sfx(kind, S);
  },

  strawWind(dt, here) {
    const S = this.straw, P = this.player, red = S.kindOf === 'red', cue = S.t <= (red ? RED_CUE : 0.26);
    if (!here) { S.state = 'post'; S.cool = 1; setGlow(S.obj, 0); return; }
    if (cue && !S.cue) { S.cue = true; this.fx.poof(S.x + Math.sin(S.face) * 0.5, heightAt(S.x, S.z) + 2.7, S.z + Math.cos(S.face) * 0.5, red ? 0xff8a70 : 0xffe9a0, 8, 0.08, 1.2); sfx(red ? 'redcue' : 'glint', S); }
    const k = Math.min(1, (S.wind - S.t) / S.windBase);
    setGlow(S.obj, cue ? 1.4 : k * (0.9 + 0.1 * Math.sin(this.time * 20)), red ? RED : GOLD);
    if (S.t > 0.22) S.face = turnTo(S.face, Math.atan2(P.x - S.x, P.z - S.z), dt * 3);
    if (S.t <= 0) this.strawStrike();
  },

  strawStrike() {
    const S = this.straw, P = this.player, mv = S.mv, red = S.kindOf === 'red', y = heightAt(S.x, S.z), dx = P.x - S.x, dz = P.z - S.z, d = Math.hypot(dx, dz) || 1, fx = Math.sin(S.face), fz = Math.cos(S.face);
    setGlow(S.obj, 0); S.strike = 1; S.state = 'rest'; S.t = mv.rest * (S.spar ? 0.6 : 1); S.cool = S.t + 0.3; sfx('swing', S);
    const step = this.practiceStep(), guarding = P.block, since = S.clock - S.rollAt, rolled = since < RED_CUE + 0.12, early = !rolled && since < 1.3, inside = red ? d < mv.ring + 0.4 : d < mv.reach + 0.6 && (dx * fx + dz * fz) / d > mv.arc;
    if (red) this.fx.ring(S.x, y, S.z, mv.ring, 0xff7060, 0.3); else this.fx.ring(S.x + fx * 1.3, y, S.z + fz * 1.3, 1.5, 0xfff0a0, 0.25);
    const res = inside ? this.hurtPlayer(0, { x: (dx / d) * 0.6, z: (dz / d) * 0.6 }, { from: S, parry: !red, weight: mv.weight, unblockable: red, by: { who: 'straw', kind: S.kindOf } }) : 'out';
    if (S.spar) { this.sparAnswer(res, red, rolled); return; }
    if (red) {
      if (res === 'hit') this.practiceNote(guarding ? 'pr.redGuard' : early ? 'pr.earlyRoll' : 'pr.lateRoll');
      else if (rolled) this.practiceGood('roll'); else if (step === 'roll') this.practiceNote(early ? 'pr.earlyRoll' : 'pr.stay');
      return;
    }
    if (res === 'parry') { S.state = 'stagger'; S.t = S.ripost = 2.2; sfx('stagger', S); if (step === 'guard') this.practiceGood('guard'); return; }
    if (res === 'block') { if (step === 'guard') this.practiceGood('guard'); else if (step === 'parry') this.practiceNote(S.clock - S.guardAt < 1 ? 'pr.early' : 'pr.held', 2.6); return; }
    if (res === 'hit') this.practiceNote(step === 'parry' ? 'pr.late' : 'pr.guard');
  },

  // ---------- sparring ----------

  /** With every stone lit: E by him starts it. */
  nearPractice() {
    const S = this.straw;
    return !S.spar && !this.practiceStep() && this.inPractice(3) && S.state === 'post' ? { label: t('pr.spar'), act: () => this.sparStart() } : null;
  },
  sparStart() { const S = this.straw; S.spar = { n: 0 }; S.cool = 1.1; S.noteT = 0; this.player.lock = S; sfx('notice', S); },
  sparAnswer(res, red, rolled) {
    const S = this.straw, Q = S.spar;
    if (res === 'hit' || res === 'guard') { this.sparEnd(); return; }
    const pts = res === 'parry' ? 2 : res === 'block' || (red && rolled) ? 1 : 0; // (walking out of reach is safe, but does not count)
    Q.n += pts;
    if (pts) sfx('select');
    if (Q.n >= SPAR.gift && !this.practiceState().gift) { this.practiceState().gift = true; this.hud.toast(t('pr.gift'), 3); this.strawGift(SPAR.souls); this.store(); }
    if (S.next) this.strawStart(Math.random() < 0.3 ? 'red' : 'gold', true);
  },
  sparEnd() {
    const S = this.straw, n = S.spar?.n || 0, SV = this.practiceState(), best = n > SV.best;
    S.spar = null; S.state = 'post'; S.cool = 1.5; setGlow(S.obj, 0);
    if (this.player.lock === S) this.player.lock = null;
    if (best) { SV.best = n; this.store(); }
    if (n) { this.hud.toast(t(best ? 'pr.best' : 'pr.end', { n }), 3); sfx(best ? 'win' : 'shrine'); }
  },

  /** What the line at the bottom says here: { text, key } (key: the button to press, false: none), or null. */
  practiceHint() {
    const S = this.straw, pad = this.input.usedPad, step = this.practiceStep();
    if (!this.inPractice()) return step === 'strike' && this.inPractice(PRACTICE.r + 5) ? { text: t('pr.hello'), key: false } : null;
    if (S.spar) return { text: t('pr.count', { n: S.spar.n, best: Math.max(this.practiceState().best, S.spar.n) }), key: false };
    if (S.noteT > 0) return { text: t(S.note), key: false };
    if (!step) return null;
    if (step !== 'spell' && !this.inPractice(NEAR)) return { text: t('pr.closer'), key: false };
    const key = { strike: ['RB', t('pr.lmb')], guard: ['LB', t('pr.rmb')], roll: ['A', t('pr.space')], heavy: ['RT', 'F'], spell: ['X', '1'], parry: ['LB', t('pr.rmb')] }[step][pad ? 0 : 1];
    return { text: `${t(`pr.${step}`)}${NEED[step] > 1 ? ` (${S.n}/${NEED[step]})` : ''}`, key };
  },
};
