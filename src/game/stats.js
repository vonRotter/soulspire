// Levelling and gear (phase 2b of the rework): four stats you raise one point at a time with souls at a shrine, four
// staffs, six rings (two worn at once), and game.stats, the numbers the rest of the game reads.
//
// game.stats is one plain object, recomputed whenever the level or the gear changes (recomputeStats). Besides the
// combat counters the game already kept there (blocks, parries, ripostes, backstabs, guardBreaks: tests and curious
// grown-ups), it holds:
//   maxHp, maxStam, maxMana       the bars' lengths
//   staffMul, poiseMul           staff damage and the poise a staff blow takes off (Might and the staff)
//   spellMul                     spell damage (Spirit and the staff)
//   manaRegenMul                 how fast magic trickles back (rings; mana wells may multiply it too)
//   soulMul                      souls gained (the Soul Ring)
//   armyCap                      creatures you can lead (Spirit: 2 to 6; the Banner Ring one more, never past 6)
//   creatureHpMul                creatures' health (the Banner Ring)
//   atkTime, atkStam             how long a staff blow takes, and its stamina (the staff)
//   manaHit, manaCrit            magic back from a staff blow that lands (a riposte or backstab: manaCrit)
//   parryWin                     added to the parry window, in seconds (the Guard Ring)
//   noticeMul                    how far foes see and hear you (the Hush Ring)
//   flaskHeal                    what a flask heals (the Flask Ring)
//   stamRegenMul                 how fast stamina comes back (the Breath Ring)
//   reach                        how much farther the staff reaches, in metres (the Beak Staff)
//   mend                         health a second that grows back while nothing hits you, up to half (the Moss Ring)
//   thump                        the balance the end of a roll takes from what is next to you (the Digger's Ring)
//   level
// Others read it with defaults: (game.stats?.armyCap ?? 6), (game.stats?.manaRegenMul ?? 1), and so on.

export const STAT_IDS = ['vigor', 'endurance', 'might', 'spirit'];
/** Every stat starts at 1 and stops at 10. */
export const STAT_MIN = 1, STAT_MAX = 10;
/** What one point gives, all in round numbers. */
export const PER_POINT = { hp: 10, stam: 10, staff: 0.1, mana: 10, spell: 0.08 };
/** The price in souls of the next level, by the level you have now: PRICES[1] takes you from level 1 to 2. The level
 * is 1 plus every point bought, so the most is 37 (all four at 10). It is simply the level plus 2. */
export const PRICES = [0,
  3, 4, 5, 6, 7, 8, 9, 10, 11, 12, // levels 1-10
  13, 14, 15, 16, 17, 18, 19, 20, 21, 22, // 11-20
  23, 24, 25, 26, 27, 28, 29, 30, 31, 32, // 21-30
  33, 34, 35, 36, 37, 38, // 31-36
];
export const BASE = { hp: 100, stam: 100, mana: 100, heal: 38, manaHit: 5, manaCrit: 10 };

/** Creatures you can lead, by Spirit: 2, 2, 3, 3, 4, 4, 5, 5, 6, 6. */
export const armyCapOf = (spirit) => Math.min(6, 1 + Math.ceil(spirit / 2));

/**
 * The staffs. dmg / poise: staff damage and poise damage (times); time: how long each blow takes (times: wind-up,
 * blow and recovery); stam: stamina per blow (times); spell: spell damage (times); manaHit / manaCrit: magic back
 * from a blow that lands. look: the head the wizard's staff wears (core/bean.js).
 */
export const STAFFS = {
  oak: { look: 'oak', dmg: 1, poise: 1, time: 1, stam: 1, spell: 1, manaHit: 5, manaCrit: 10, color: 0xc9a45a },
  stone: { look: 'stone', dmg: 1.3, poise: 1.6, time: 1.2, stam: 1.3, spell: 1, manaHit: 5, manaCrit: 10, color: 0xb0a898 },
  wand: { look: 'wand', dmg: 0.75, poise: 0.7, time: 0.8, stam: 0.75, spell: 1.35, manaHit: 5, manaCrit: 10, color: 0xa0e0ff },
  well: { look: 'well', dmg: 0.9, poise: 1, time: 1, stam: 1, spell: 1, manaHit: 12, manaCrit: 24, color: 0x60d0e8 },
  beak: { look: 'beak', dmg: 0.9, poise: 1, time: 1.05, stam: 1.05, spell: 1, manaHit: 5, manaCrit: 10, reach: 1.1, color: 0xe0a24a },
};
/** The rings: two at most, never the same one twice. */
export const RINGS = {
  guard: { parryWin: 0.12, color: 0xffd24a },
  hush: { noticeMul: 0.55, color: 0x9a8ad0 },
  soul: { soulMul: 1.5, color: 0xb8d4ff },
  flask: { flaskHeal: 60, color: 0xff9a5a },
  breath: { stamRegenMul: 1.35, color: 0x7fd87a },
  banner: { army: 1, creatureHpMul: 1.25, color: 0xe06050 },
  moss: { mend: 2.5, color: 0x8ab84a },
  thump: { thump: 16, color: 0xc89058 },
};
/** What each rival gives when it yields (rivalReward). */
export const RIVAL_GEAR = { morrow: 'stone', quill: 'wand', third: 'banner' };
export const GEAR_KIND = (id) => (STAFFS[id] ? 'staff' : RINGS[id] ? 'ring' : null);

/** The save's levelling and gear fields, with their defaults (a new game, and old saves that have none). */
export function gearSave(s) {
  const st = (s.stats && typeof s.stats === 'object') ? s.stats : {};
  s.stats = {};
  for (const k of STAT_IDS) s.stats[k] = Math.max(STAT_MIN, Math.min(STAT_MAX, Math.round(+st[k] || STAT_MIN)));
  s.level = levelOf(s.stats);
  s.gear = Array.isArray(s.gear) ? s.gear.filter((id) => GEAR_KIND(id)) : [];
  if (!s.gear.includes('oak')) s.gear.unshift('oak');
  if (!STAFFS[s.staff] || !s.gear.includes(s.staff)) s.staff = 'oak';
  const r = Array.isArray(s.rings) ? s.rings : [];
  s.rings = [0, 1].map((i) => (RINGS[r[i]] && s.gear.includes(r[i]) && (i === 0 || r[i] !== r[0]) ? r[i] : null));
  return s;
}

export function levelOf(stats) { return 1 + STAT_IDS.reduce((n, k) => n + (stats[k] - STAT_MIN), 0); }
export function priceOf(level) { return PRICES[level] ?? Infinity; }

/** The numbers the game reads, from the stats and the gear (a save with gearSave's fields). */
export function computeStats(save) {
  const s = save.stats, staff = STAFFS[save.staff] || STAFFS.oak, rings = save.rings.filter(Boolean).map((id) => RINGS[id]);
  const ring = (k, none) => rings.reduce((v, r) => (r[k] === undefined ? v : r[k]), none);
  const might = 1 + PER_POINT.staff * (s.might - 1);
  return {
    level: levelOf(s),
    maxHp: BASE.hp + PER_POINT.hp * (s.vigor - 1),
    maxStam: BASE.stam + PER_POINT.stam * (s.endurance - 1),
    maxMana: BASE.mana + PER_POINT.mana * (s.spirit - 1),
    staffMul: might * staff.dmg,
    poiseMul: might * staff.poise,
    spellMul: (1 + PER_POINT.spell * (s.spirit - 1)) * staff.spell,
    manaRegenMul: 1,
    soulMul: ring('soulMul', 1),
    armyCap: Math.min(6, armyCapOf(s.spirit) + rings.reduce((n, r) => n + (r.army || 0), 0)),
    creatureHpMul: ring('creatureHpMul', 1),
    atkTime: staff.time,
    atkStam: staff.stam,
    manaHit: staff.manaHit,
    manaCrit: staff.manaCrit,
    parryWin: ring('parryWin', 0),
    noticeMul: ring('noticeMul', 1),
    flaskHeal: ring('flaskHeal', BASE.heal),
    stamRegenMul: ring('stamRegenMul', 1),
    reach: staff.reach ?? 0,
    mend: ring('mend', 0),
    thump: ring('thump', 0),
  };
}

/** A light blow's damage (the chain's first) with these numbers: what the menus show for Might and the staffs. */
export const lightHit = (st) => Math.round(10 * st.staffMul);
