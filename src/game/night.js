import { freshSave } from './game.js';
import { t, addStrings } from '../core/i18n.js';
import { sfx } from '../core/audio.js';
import { CAMPS } from './layout.js';
import { costOf } from './army.js';

// Another night: once the story has ended, Alma tells it again, and this time the vale knows you. You keep what you have
// become (your level, your gear, the extra flask you found) and may choose the other god. Everything else is as it was
// before: the regions, the wells, the seals. What is different:
//   - every foe is tougher from the start (it counts as two rivals beaten, on top of the ones you do beat: NIGHT.tough),
//     and other foes stand in many places (CAMP_SWAP): a Tollkin behind a Thornbulb, a book pile in an orchard
//   - all three rivals fight as they do when met last (rank 2: every move they have), harder (NIGHT.hp, NIGHT.dmg)
//   - whoever finishes it wears a golden band on the hat ever after
// The save's `night` counts from 0 (the first); each one after is harder still, up to NIGHT.most. Nothing here changes the
// first night.

export const NIGHT = { tough: 2, hp: 0.22, dmg: 0.14, most: 3 };

/** Who stands where on a later night (the camps not named here are as ever). */
export const CAMP_SWAP = {
  'r-stream': ['tome'], 'r-aqueduct': ['spit', 'toll'], 'r-shore': ['horn'], 'r-nave': ['wisp', 'moss'],
  'l-shore': ['horn'], 'l-west': ['tome'], 'l-quarter': ['toll', 'spit'], 'l-landing': ['moss', 'toll'],
  't-orchard': ['tome'], 't-middle': ['spit', 'toll'], 't-shelf': ['wisp'],
};

addStrings({
  en: {
    'night.item': 'Another night (harder)', 'night.title': 'Tell it again?', 'night.count': 'Night {n}',
    'night.text': 'You keep your level and your gear, and you may choose the other god. But this time the vale knows you: the foes are stronger and stand in other places, and the three rivals hold nothing back from the start. Whoever sees the night through wears a golden band on the hat.',
    'night.yes': 'Begin another night', 'night.no': 'Not now',
    'night.toast': 'The vale knows you now.', 'night.band': 'A golden band on your hat, for a second night seen through.',
    'alma.again': 'Shall I tell it again, from the beginning? This time the vale knows you.', 'alma.yes': 'Yes, tell it again', 'alma.no': 'I will stay here',
    'boss.introN': 'You again! I have practised every night since. Have you?', 'quill.introN': 'I have read the book about you to the end. I liked it. Now I shall write the next page.', 'third.introN': 'Back so soon, dear? The bees remember you. So do I.', 'keeper.introN': 'I know how this ends. Show me anyway. I do so love this part.',
  },
  no: {
    'night.item': 'En natt til (vanskeligere)', 'night.title': 'Fortelle den en gang til?', 'night.count': 'Natt {n}',
    'night.text': 'Du beholder nivået og utstyret ditt, og kan velge den andre guden. Men denne gangen kjenner dalen deg: fiendene er sterkere og står andre steder, og de tre rivalene holder ingenting tilbake fra første stund. Den som kommer gjennom natten, får et gullbånd på hatten.',
    'night.yes': 'Begynn på en natt til', 'night.no': 'Ikke nå',
    'night.toast': 'Nå kjenner dalen deg.', 'night.band': 'Et gullbånd på hatten, for en natt til som du kom gjennom.',
    'alma.again': 'Skal jeg fortelle den en gang til, fra begynnelsen? Denne gangen kjenner dalen deg.', 'alma.yes': 'Ja, fortell den en gang til', 'alma.no': 'Jeg blir her',
    'boss.introN': 'Du igjen! Jeg har øvd hver natt siden sist. Har du?', 'quill.introN': 'Jeg har lest boka om deg helt ut. Jeg likte den. Nå skal jeg skrive neste side.', 'third.introN': 'Tilbake allerede, kjære? Biene husker deg. Det gjør jeg også.', 'keeper.introN': 'Jeg vet hvordan dette ender. Vis meg det likevel. Jeg er så glad i akkurat denne delen.',
  },
});

/** The save another night starts from: what you have become, and the vale as it was (fresh: a new game's save). */
export function nextNight(s, fresh) {
  const keep = ['voice', 'gentle', 'tips', 'stats', 'level', 'gear', 'staff', 'rings', 'flasksFound', 'souls', 'practice', 'faded', 'collected', 'called', 'bands'];
  const out = { ...fresh, god: s.god, night: (s.night || 0) + 1 };
  for (const k of keep) if (s[k] !== undefined) out[k] = s[k];
  // (the flask is yours already: it does not lie there twice. The souls' urns are full again)
  if (s.secrets?.['library-flask']) out.secrets = { 'library-flask': true };
  return out;
}

export const NightMixin = {
  /** Which night this is: 0 the first; as hard as it gets at NIGHT.most. */
  get nightK() { return Math.min(NIGHT.most, this.save.night || 0); },
  /** How many beaten rivals a foe of the vale counts (their toughness: foes.js TOUGH). */
  foeRank() { return this.rivalRank() + NIGHT.tough * this.nightK; },
  /** What a rival's health and blows are multiplied by. */
  nightHp() { return 1 + NIGHT.hp * this.nightK; },
  nightDmg() { return 1 + NIGHT.dmg * this.nightK; },
  /** A rival's first words tonight. */
  introKey(who, normal) { return this.nightK ? `${who}.introN` : normal; },

  /** The camps as they stand tonight. */
  campsNow() {
    if (!this.nightK) return CAMPS;
    return CAMPS.map((c) => (CAMP_SWAP[c.id] ? { ...c, foes: c.foes.map((f, i) => ({ ...f, kind: CAMP_SWAP[c.id][i] || f.kind })) } : c));
  },

  /** May another night begin? Once the lamp's choice is made. */
  nightReady() { return !!(this.save.ended && this.save.spire?.choice); },

  askNight(back) {
    this.hud.menu({ cls: 'night', title: t('night.title'), text: t('night.text'), row: true, back, items: [
      { label: t('night.no'), act: back },
      { label: t('night.yes'), cls: 'primary', act: () => this.startNight() },
    ] });
    this.say(`${t('night.title')} ${t('night.text')}`);
  },

  startNight() {
    sfx('bell');
    // (what your fallen or present army is worth comes along as souls)
    this.save.souls += this.friends.reduce((n, c) => n + costOf(c.kind).souls, 0) + this.souls.length;
    for (const c of [...this.friends]) this.scene.remove(c.obj);
    for (const q of this.souls) this.scene.remove(q.obj);
    this.friends = []; this.souls = [];
    this.save = nextNight(this.save, freshSave());
    this.taught = {};
    this.store();
    this.nightNews = true;
    this.chooseGod();
  },

  /** On the way in: which night this is, said once. */
  nightBegins() {
    this.wearBand();
    if (!this.nightNews) return;
    this.nightNews = false;
    this.hud.toast(`${t('night.count', { n: (this.save.night || 0) + 1 })}. ${t('night.toast')}`, 5); this.say(t('night.toast'));
  },

  /** A later night seen through: the golden band. */
  nightWon() {
    if (!this.nightK || (this.save.bands || 0) >= this.save.night) return;
    this.save.bands = this.save.night;
    this.wearBand();
    this.hud.toast(t('night.band'), 6);
  },
  wearBand() { if (this.save.bands) this.player.model.goldBand?.(Math.min(3, this.save.bands)); },
};
