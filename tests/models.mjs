// The foes', friends' and wizards' models: each one is built, posed (rest, wind-up, strike; a wizard casting and
// drinking) and measured. Prints the size, triangles and draw calls of each, and checks they stay within a budget for
// slow computers (the wizards: you, Morrow, Quill, Tansy and Alma). SHOTS_DIR=dir saves a contact sheet per model (three sides, then the two poses).
// Needs the dev server: npx vite --port 5174 --strictPort
import { writeFileSync } from 'fs';
import { open, close, check, done, SHOTS } from './helper.mjs';

const page = await open({ width: 480, height: 480, query: '?studio' });
await page.evaluate(() => { game.loop = () => {}; game.renderer.setSize(480, 480, false); game.renderer.setPixelRatio(1); });
const names = ['makeMossling', 'makeSpitter', 'makeWarden', 'makePup', 'makeShell', 'makeInkwisp', 'makeMoth', 'makeCoalbear', 'makeWick', 'makeCrab', 'makeFish', 'makeSnail', 'wizardYou', 'wizardMorrow', 'wizardQuill', 'wizardTansy', 'wizardAlma', 'makeLampling', 'makeTollkin', 'makeGobbletome', 'makeAmberhorn'];
const BUDGET = { tris: 9500, draws: 46 }; // the Stonewarden is the biggest foe; a fight has a few of them at most
const WIZARD = { tris: 14000, draws: 60 }; // a wizard is on screen alone or with one rival
const BEAST = { tris: 15000, draws: 80 };
// the army's creatures: up to six of them beside a camp of foes, so each is held to less than a foe
const ARMY = { tris: 6000, draws: 32 };
const CREATURES = new Set(['makePup', 'makeShell', 'makeMoth', 'makeCoalbear', 'makeWick', 'makeCrab', 'makeFish', 'makeSnail']);
const SIX = { tris: 0, draws: 0 };
for (const n of names) {
  const r = await page.evaluate(async (n) => {
    const Mo = await import('/src/game/models.js');
    const { Wizard } = await import('/src/core/bean.js');
    const { studio } = await import('/tests/studio.js');
    const { HiveWizard } = await import('/src/game/rival3model.js');
    const { LampWizard } = await import('/src/game/keepermodel.js');
    const outfits = {
      wizardYou: [0xa050e0, { hat: 0x8a2a2a, band: 0xffc93c, cape: 0x6a1e2a, orb: 0xffa040 }],
      wizardMorrow: [0xb8a9d9, { hat: 0x2b2340, band: 0xd9d4ee, cape: 0x4a2c6b, orb: 0x9cffb0, rival: true }],
      wizardQuill: [0xe6d3a3, { hat: 0x26304a, band: 0xd8e0f0, cape: 0x34406a, orb: 0xdfe8ff, owl: true }],
      wizardAlma: [], // (the keeper at the top of the Soulspire)
      wizardTansy: [], // (the third rival: her own model, a Wizard dressed as a beekeeper)
    };
    // a wizard: its pose is set through its own calls (cast, drink), then update() poses the limbs
    const wiz = (pose) => () => {
      const w = n === 'wizardAlma' ? new LampWizard() : n === 'wizardTansy' ? new HiveWizard() : new Wizard(...outfits[n]);
      w.group.userData.anim = () => { if (pose === 'cast') { w.cast(); w.update(0.12, 0); } else if (pose === 'drink') { w.drink(1); w.update(0.1, 0); } else w.update(0.4, 0); };
      return w.group;
    };
    const make = (pose) => (outfits[n] ? wiz(pose) : Mo[n]);
    const rest = studio(game.renderer, make('rest'));
    const a = studio(game.renderer, make('cast'), { angles: [0.9], pose: { wind: 0.9 }, h: rest.tall * 1.15 });
    const b = studio(game.renderer, make('drink'), { angles: [0.9], pose: { strike: 0.7 }, h: rest.tall * 1.15 });
    return { ...rest, wizard: !!outfits[n], shots: [...rest.shots, ...a.shots, ...b.shots] };
  }, n);
  const name = n.replace(/^make|^wizard/, ''), B = r.wizard ? WIZARD : CREATURES.has(n) ? ARMY : BUDGET;
  if (CREATURES.has(n)) { SIX.tris = Math.max(SIX.tris, r.tris); SIX.draws = Math.max(SIX.draws, r.draws); }
  console.log(`  ${name.padEnd(9)} size ${r.size.join(' x ')}  ${r.tris} triangles, ${r.draws} draws`);
  check(r.tris <= B.tris && r.draws <= B.draws, `${name}: within ${B.tris} triangles and ${B.draws} draws`);
  if (SHOTS) r.shots.forEach((s, i) => writeFileSync(`${SHOTS}/${name.toLowerCase()}-${i}.png`, Buffer.from(s.split(',')[1], 'base64')));
}
// the great beasts: one is on screen at a time, with an army beside it, but no camp
for (const n of ['makeMossback', 'makeWader', 'makeDigger']) {
  const r = await page.evaluate(async (n) => { const Mo = await import('/src/game/beastmodels.js'), { studio } = await import('/tests/studio.js'); const pose = n === 'makeDigger' ? { up: 1, ridge: 0 } : n === 'makeWader' ? { tip: { x: 0, y: 5.1, z: 2.9 }, pitch: 0.35 } : { y: 1 }; const { size, tris, draws, shots } = studio(game.renderer, Mo[n], { pose }); return { size, tris, draws, shots }; }, n);
  console.log(`  ${n.slice(4).padEnd(9)} size ${r.size.join(' x ')}  ${r.tris} triangles, ${r.draws} draws`);
  check(r.tris <= BEAST.tris && r.draws <= BEAST.draws, `${n.slice(4)}: within ${BEAST.tris} triangles and ${BEAST.draws} draws`);
  if (SHOTS) r.shots.forEach((q, i) => writeFileSync(`${SHOTS}/${n.slice(4).toLowerCase()}-${i}.png`, Buffer.from(q.split(',')[1], 'base64')));
}
// a full army of the biggest creature, and the biggest camp (a Stonewarden and two Mosslings), together
console.log(`  six of the biggest creature: at most ${SIX.tris * 6} triangles, ${SIX.draws * 6} draws`);
check(SIX.tris * 6 <= 36000 && SIX.draws * 6 <= 192, 'a full army of six stays within 36000 triangles and 192 draws');
check(page.errors.length === 0, 'no console errors' + (page.errors.length ? ': ' + page.errors.join(' | ') : ''));
await close(page);
done();
