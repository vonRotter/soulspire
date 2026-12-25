import { t, addStrings } from '../core/i18n.js';

// What felled you, and what answers it: one short line on the fade screen, from what really happened (this.lastHit,
// set in hurtPlayer: who, what kind of attack, and what you were doing). Each cause is told once per fight, not every
// time, and forgotten when the fight is won: a line you have read, you know.

addStrings({
  en: {
    'les.by': '{what} ({who}). {how}',
    'les.gold': 'A golden blow felled you', 'les.gold.how': 'Raise your guard just as the gold flashes, or hold it up in good time.',
    'les.goldHeld': 'A golden blow that waited felled you', 'les.goldHeld.how': 'Do not answer the swing. Wait for the flash!',
    'les.red': 'A red blow felled you', 'les.red.how': 'No guard stops red. Roll to the side when it flares.',
    'les.redHeld': 'A red blow that waited felled you', 'les.redHeld.how': 'Do not roll at once. Wait until it flares!',
    'les.around': 'A red burst all round felled you', 'les.around.how': 'Get away from it, or roll right as it bursts.',
    'les.circle': 'A red circle felled you', 'les.circle.how': 'It fills up before it bursts. Step out of it in time.',
    'les.hollow': 'A hollow ring felled you', 'les.hollow.how': 'Its pale middle is safe. Stand there until it bursts.',
    'les.strip': 'A red strip felled you', 'les.strip.how': 'Step out of it to the side, not backwards.',
    'les.shots': 'Shots felled you', 'les.shots.how': 'Face them with your guard up, or roll to the side.',
    'les.swarm': 'A swarm of bees felled you', 'les.swarm.how': 'Swing your staff at it when it comes close.',
    'les.leap': 'A leap felled you', 'les.leap.how': 'Roll to the side when it takes off.',
    'les.guard': 'Your guard was tired', 'les.guard.how': 'Lower it when nothing is coming, so your strength comes back.',
    'les.swinging': 'You were hit in the middle of a swing', 'les.swinging.how': 'When the staff over there starts to glow, stop striking and get ready.',
    'les.stuck': 'The amber held your feet', 'les.stuck.how': 'Fight on clean ground, and roll out of the amber first.',
    'les.amber': 'dripping amber', 'foe.moss': 'a Mossling', 'foe.spit': 'a Thornbulb', 'foe.wisp': 'an Inkwisp', 'foe.toll': 'a Tollkin', 'foe.tome': 'a Gobbletome', 'foe.horn': 'an Amberhorn', 'foe.lampling': 'a lampling', 'echo.name3': 'Tansy',
    'tip.hollow': 'A hollow ring! Its pale middle is the safe place. Stand in it.',
    'tip.balance': 'Well parried! The thin bar shows how much balance is left. Empty it, and strike.',
    'boss.intro3': 'You have beaten others already? Then I will hold nothing back!',
    'quill.intro3': 'I have read about you. You are getting good. So I have read two pages ahead.',
    'third.intro3': 'You have come far. Then I shall not go easy on you, dear.',
  },
  no: {
    'les.by': '{what} ({who}). {how}',
    'les.gold': 'Et gyllent slag felte deg', 'les.gold.how': 'Løft vernet akkurat når gullet blinker, eller hold det oppe i god tid.',
    'les.goldHeld': 'Et gyllent slag som ventet, felte deg', 'les.goldHeld.how': 'Ikke svar på svingen. Vent på blinket!',
    'les.red': 'Et rødt slag felte deg', 'les.red.how': 'Vernet stopper ikke rødt. Rull til siden når det blusser opp.',
    'les.redHeld': 'Et rødt slag som ventet, felte deg', 'les.redHeld.how': 'Ikke rull med en gang. Vent til det blusser opp!',
    'les.around': 'Et rødt smell på alle kanter felte deg', 'les.around.how': 'Kom deg unna, eller rull akkurat når det smeller.',
    'les.circle': 'En rød sirkel felte deg', 'les.circle.how': 'Den fylles opp før den smeller. Gå ut av den i tide.',
    'les.hollow': 'En hul ring felte deg', 'les.hollow.how': 'Den lyse midten er trygg. Stå der til den smeller.',
    'les.strip': 'En rød stripe felte deg', 'les.strip.how': 'Gå ut av den til siden, ikke bakover.',
    'les.shots': 'Skudd felte deg', 'les.shots.how': 'Vend deg mot dem med vernet oppe, eller rull til siden.',
    'les.swarm': 'En bisverm felte deg', 'les.swarm.how': 'Sving staven mot den når den kommer nær.',
    'les.leap': 'Et sprang felte deg', 'les.leap.how': 'Rull til siden når den hopper.',
    'les.guard': 'Vernet ditt var slitent', 'les.guard.how': 'Senk det når ingenting kommer, så får du kreftene tilbake.',
    'les.swinging': 'Du ble truffet midt i et slag', 'les.swinging.how': 'Når staven der borte begynner å gløde, slutt å slå og gjør deg klar.',
    'les.stuck': 'Ravet holdt føttene dine fast', 'les.stuck.how': 'Slåss der bakken er ren, og rull ut av ravet først.',
    'les.amber': 'rav som drypper', 'foe.moss': 'en mosegubbe', 'foe.spit': 'en tornknoll', 'foe.wisp': 'en blekkvette', 'foe.toll': 'en klokkeling', 'foe.tome': 'en slukebok', 'foe.horn': 'en ravbukk', 'foe.lampling': 'en lykteling', 'echo.name3': 'Tansy',
    'tip.hollow': 'En hul ring! Den lyse midten er det trygge stedet. Stå i den.',
    'tip.balance': 'Godt parert! Den tynne linja viser hvor mye balanse som er igjen. Tøm den, og slå.',
    'boss.intro3': 'Har du alt slått andre? Da holder jeg ingenting tilbake!',
    'quill.intro3': 'Jeg har lest om deg. Du begynner å bli flink. Så jeg har lest to sider fram.',
    'third.intro3': 'Du har kommet langt. Da skal jeg ikke spare deg, kjære.',
  },
});

const NAMES = { morrow: 'rival.morrow', quill: 'rival.quill', third: 'echo.name3', alma: 'keeper.short', echo: 'echo.morrow', amber: 'les.amber' };

/** Which lesson a felling blow calls for (exported for the tests). */
export function lessonOf(h) {
  if (!h) return null;
  if (h.kind === 'guard' || h.kind === 'swarm' || h.kind === 'leap' || h.kind === 'shots' || h.kind === 'hollow') return h.kind;
  if (h.kind === 'circle' || h.kind === 'strip') return h.stuck ? 'stuck' : h.kind;
  if (!['gold', 'red', 'around'].includes(h.kind)) return null;
  if (h.swinging) return 'swinging';
  return h.kind === 'around' ? 'around' : h.held ? `${h.kind}Held` : h.kind;
}

export const LessonsMixin = {
  /** The line for this fade, or '' (nothing to say, or said before in this fight). */
  fadeLesson() {
    const h = this.lastHit, k = lessonOf(h), B = this.rivals().find((q) => q.state === 'duel'), fight = B ? this.rivalId(B) : 'vale';
    this.lastHit = null;
    if (!k) return '';
    const told = ((this.taught ??= {})[fight] ??= new Set());
    if (told.has(k)) return '';
    told.add(k);
    const key = NAMES[h.who] || `foe.${h.who}`, who = t(key);
    return who === key ? `${t(`les.${k}`)}. ${t(`les.${k}.how`)}` : t('les.by', { what: t(`les.${k}`), who, how: t(`les.${k}.how`) });
  },
  rivals() { return [this.boss, this.quill, this.third, this.keeper].filter(Boolean); },
  rivalId(B) { return B === this.boss ? 'morrow' : B === this.quill ? 'quill' : B === this.third ? 'third' : 'alma'; },
};
