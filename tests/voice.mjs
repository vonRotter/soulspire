// Read-aloud: Norwegian is read by a Norwegian voice or not at all (never by an English one), and the menu says when
// the device has none. The same for English. Usage: node tests/voice.mjs
import { createRequire } from 'module';
import { BASE, check, done } from './helper.mjs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch { pw = require('playwright-core'); }

/** A page script: a speech engine with these voices, that notes what it is asked to say. */
function fakeSpeech(list) {
  window.__said = [];
  const voices = list.map(([lang, name, localService = true]) => ({ lang, name, localService, default: false, voiceURI: name }));
  const synth = { getVoices: () => voices, speak: (u) => window.__said.push({ text: u.text, lang: u.lang, voice: u.voice && u.voice.name }), cancel() {}, pause() {}, resume() {}, addEventListener() {}, removeEventListener() {} };
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth });
  window.SpeechSynthesisUtterance = function (text) { this.text = text; };
}

const UK = ['en-GB', 'George'], US = ['en-US', 'Zira'], NB = ['nb-NO', 'Jon'], WEB = ['nb-NO', 'Web', false], DROID = ['nb_NO', 'Android'];
const CASES = [
  ['Norwegian, only English voices', 'no', [UK, US], null, 'ingen norsk stemme'],
  ['Norwegian, no voices at all', 'no', [], null, 'ingen norsk stemme'],
  ['Norwegian, with a Norwegian voice', 'no', [UK, NB], 'Jon', 'Lese høyt: på'],
  ['Norwegian, an online and a local voice', 'no', [WEB, UK, NB], 'Jon', 'Lese høyt: på'],
  ['Norwegian, an Android tag (nb_NO)', 'no', [UK, DROID], 'Android', 'Lese høyt: på'],
  ['English', 'en', [NB, US, UK], 'George', 'Read aloud: on'],
  ['English, only a Norwegian voice', 'en', [NB], null, 'no English voice'],
];
const browser = await pw.chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const errors = [];
for (const [name, lang, voices, want, label] of CASES) {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(fakeSpeech, voices);
  await page.addInitScript((l) => localStorage.setItem('soulspire.lang', l), lang);
  await page.goto(BASE);
  await page.waitForFunction(() => !!window.game, null, { timeout: 30000 });
  const r = await page.evaluate(() => { const g = window.game; g.voice = true; g.showTitle(); window.__said.length = 0; g.say('Hei <b>du</b>'); return { said: window.__said.slice(), text: document.body.innerText }; });
  check(want ? r.said.length === 1 && r.said[0].voice === want && !/</.test(r.said[0].text) : r.said.length === 0, `${name}: ${want ? `read by ${want}` : 'silent'} (${JSON.stringify(r.said)})`);
  check(r.text.toLowerCase().includes(label.toLowerCase()), `${name}: the menu says "${label}"`);
  const off = await page.evaluate(() => { const g = window.game; g.voice = false; window.__said.length = 0; g.say('Hei'); return window.__said.length; });
  check(off === 0, `${name}: off is off`);
  await page.close();
}
check(!errors.length, `no page errors ${errors.join(' | ')}`);
await browser.close();
done();
