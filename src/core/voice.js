import { getLang } from './i18n.js';

// Read-aloud with the browser's own voices. It speaks only with a voice made for the game's language: asked for
// Norwegian on a device without a Norwegian voice, a browser reads the Norwegian with an English one, and that is
// worse than silence. The menu says so instead (voiceState).

let voices = [];
const synth = typeof window !== 'undefined' ? window.speechSynthesis : null;
const load = () => { try { voices = synth?.getVoices() || []; } catch { voices = []; } };
if (synth) { load(); try { synth.addEventListener('voiceschanged', load); } catch { /* old browsers */ } }

/** The best voice for a language ('en' | 'no'), or null: the device's own first (it works offline), British for English. */
export function pickVoice(list, lang) {
  const tag = (v) => String(v.lang).replace('_', '-').toLowerCase();
  const fits = list.filter((v) => (lang === 'no' ? /^(nb|no|nn)(-|$)/ : /^en(-|$)/).test(tag(v)));
  const score = (v) => (/natural|neural|premium|enhanced/i.test(v.name) ? 4 : 0) + (v.localService ? 2 : 0) + (tag(v) === 'en-gb' || tag(v) === 'nb-no' ? 1 : 0);
  return fits.sort((a, b) => score(b) - score(a))[0] || null;
}

/** 'ok', or 'none' when this device has no voice for the game's language. */
export function voiceState() { if (!voices.length) load(); return pickVoice(voices, getLang()) ? 'ok' : 'none'; }

/** Stop reading. */
export function quiet() { try { synth?.cancel(); } catch { /* nothing to stop */ } }

/** Read a line (instead of whatever is being read). Returns true if it is read. */
export function speak(text) {
  if (!synth || !text) return false;
  try {
    synth.cancel();
    if (!voices.length) load();
    const v = pickVoice(voices, getLang()); if (!v) return false;
    const u = new SpeechSynthesisUtterance(String(text).replace(/<[^>]*>/g, ' '));
    u.voice = v; u.lang = v.lang; u.rate = 0.95;
    synth.speak(u);
    return true;
  } catch { return false; }
}
