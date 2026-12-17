// The foes' and friends' models: each one is built, posed (rest, wind-up, strike) and measured. Prints the size,
// triangles and draw calls of each, and checks they stay within a budget for slow computers.
// SHOTS_DIR=dir saves a contact sheet per model (three sides, then the wind-up and the strike).
// Needs the dev server: npx vite --port 5174 --strictPort
import { writeFileSync } from 'fs';
import { open, close, check, done, SHOTS } from './helper.mjs';

const page = await open({ width: 480, height: 480, query: '?studio' });
await page.evaluate(() => { game.loop = () => {}; game.renderer.setSize(480, 480, false); game.renderer.setPixelRatio(1); });
const names = ['makeMossling', 'makeSpitter', 'makeWarden', 'makePup', 'makeShell', 'makeInkwisp'];
const BUDGET = { tris: 9500, draws: 46 }; // the Stonewarden is the biggest; a fight has a few of them at most
for (const n of names) {
  const r = await page.evaluate(async (n) => {
    const Mo = await import('/src/game/models.js');
    const { studio } = await import('/tests/studio.js');
    const rest = studio(game.renderer, Mo[n]);
    const wind = studio(game.renderer, Mo[n], { angles: [0.9], pose: { wind: 0.9 }, h: rest.tall * 1.15 });
    const strike = studio(game.renderer, Mo[n], { angles: [0.9], pose: { strike: 0.7 }, h: rest.tall * 1.15 });
    return { ...rest, shots: [...rest.shots, ...wind.shots, ...strike.shots] };
  }, n);
  console.log(`  ${n.slice(4).padEnd(9)} size ${r.size.join(' x ')}  ${r.tris} triangles, ${r.draws} draws`);
  check(r.tris <= BUDGET.tris && r.draws <= BUDGET.draws, `${n.slice(4)}: within ${BUDGET.tris} triangles and ${BUDGET.draws} draws`);
  if (SHOTS) r.shots.forEach((s, i) => writeFileSync(`${SHOTS}/${n.slice(4).toLowerCase()}-${i}.png`, Buffer.from(s.split(',')[1], 'base64')));
}
check(page.errors.length === 0, 'no console errors' + (page.errors.length ? ': ' + page.errors.join(' | ') : ''));
await close(page);
done();
