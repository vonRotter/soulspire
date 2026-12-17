// The player's roll stays above the ground: the lowest point of the model at 41 points of a forward and a backward
// roll, measured on its vertices. SHOTS_DIR=dir also saves a side view of the forward roll, frame by frame.
// Needs the dev server: npx vite --port 5174 --strictPort
import { open, close, check, done, SHOTS } from './helper.mjs';

const page = await open({ width: 900, height: 600 });
await page.evaluate(() => { localStorage.clear(); game.save = { ...game.save, god: 'hearth' }; game.begin(); });
await page.waitForTimeout(500);
const frames = [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9];
const worst = await page.evaluate(async (frames) => {
  const THREE = await import('/node_modules/three/build/three.module.js');
  game.loop = () => {}; // hold the game still: the frames are posed by hand
  const P = game.player, M = P.model;
  const box = new THREE.Box3();
  const out = [];
  for (const back of [false, true]) for (let i = 0; i <= 40; i++) {
    M.roll(1, back); M.rollT = 1 - i / 40; M.update(0, 0);
    M.group.updateMatrixWorld(true);
    box.setFromObject(M.group, true);
    out.push(+(box.min.y - M.group.position.y).toFixed(3));
  }
  M.rollT = 0; M.update(0, 0);
  return out;
}, frames);
console.log('lowest point above the feet, forward and backward roll: min', Math.min(...worst), 'max', Math.max(...worst));
check(Math.min(...worst) > -0.02, 'the rolling wizard stays above the ground under the feet (forward and backward)');
check(Math.max(...worst) < 0.6, 'and does not hop high to do it');
if (SHOTS) {
  for (const k of frames) {
    await page.evaluate((k) => {
      const P = game.player, M = P.model;
      M.roll(1); M.rollT = 1 - k; M.update(0, 0);
      const f = P.face, s = Math.sin(f + Math.PI / 2), c = Math.cos(f + Math.PI / 2);
      game.camera.position.set(P.x + s * 4.2, P.y + 1.1, P.z + c * 4.2);
      game.camera.lookAt(P.x, P.y + 0.9, P.z);
      game.render();
    }, k);
    await page.screenshot({ path: `${SHOTS}/roll-${String(Math.round(k * 100)).padStart(2, '0')}.png` });
  }
}
check(page.errors.length === 0, 'no console errors' + (page.errors.length ? ': ' + page.errors.join(' | ') : ''));
await close(page);
done();
