# Soulspire rework

The owner's direction (December 2026): the game is too linear and the combat is boring. Push the combat much
closer to Dark Souls, make the world more open (within reason), bring in mechanics from Sacrifice, and replace
the pet with a small army. Soulspire stays an original game for children (about 8 to 12): accessible, not
necessarily easy; no gore; every attack readable; little reading; English and Norwegian.

Decisions the owner made:

- **Own combat:** staff melee plus spells. Spells are a resource, not the main attack.
- **Army:** up to 6 creatures, simple orders (follow, attack my target, hold here, fall back).
- **Sacrifice mechanics:** souls and mana to summon; mana wells to claim; rival altars to desecrate.
  (Not chosen: converting enemy souls.)
- **World:** connected regions in any order, from a central hub, with shortcuts that loop back.

## Phases

1. In parallel:
   - **1a Combat** (player, foes, rivals; in the main branch).
   - **1b World** (connected map, regions, shortcuts, and layout data; on its own branch, merged after). **Done**
     on branch `soul-world`, and merged with 1a (the foe camps in `layout.js` carry 1a's `face`; Morrow waits at
     `ARENA.wait` in `bosses.js`; the combat tests stand on open ground in the hub; the autopilot fights with 1a's
     staff, guard and rolls and finds its way over the map with 1b's flood of walking distances).
2. **Army and Sacrifice**, after 1a and 1b are merged: summoning, orders, souls and mana, wells, altars, and the
   third rival.

## 1a Combat

**Status: done** (December 2026). Every item below is in, with the numbers in the README's **Combat** section and
checks in `tests/combat.mjs`. The code is split out of `game.js`: `combat.js` (the player), `foes.js` (the foes,
and the Inkwisp's turn, moved from `library.js`), `bosses.js` (Morrow's duel, moved from `game.js`, and both
rivals' close fighting). Still open: the Inkwisp shows its moves by glow and timing only (no pose of its own per
move); Quill's spells (`library.js`) are as they were, with her close fighting laid on top; the rivals were made
easier to fit the staff (Morrow 760 to 620 health, Quill 820 to 700).

- **Stamina** pays for everything: light attack, heavy attack, roll, sprint, and blocking a hit (by the hit's
  weight). It refills fast after a short pause, slower while blocking. With none left you cannot attack or roll,
  and a blocked hit breaks your guard (you stagger). *Done.*
- **Staff attacks** commit you: wind-up, hit, recovery. Light attacks chain (three hits, the last a sweep); the
  heavy attack can be held to charge and breaks poise; there is a running attack and a roll attack. Inputs are
  buffered briefly. A roll can cancel only the late part of a recovery. *Done.*
- **Block** (hold): covers the front, takes most damage off, costs stamina per hit. **Parry:** a block raised just
  before a parryable hit lands (a short window) staggers the attacker and opens a **riposte** (light attack: a big
  hit). Parryable attacks flash gold; unparryable ones glow red. *Done.*
- **Backstab:** a light attack from behind on a foe that is unaware or turned away is a critical hit. *Done.*
- **Poise:** foes have poise that drops with hits and comes back; at zero they stagger and can be riposted. Big foes
  need heavy hits. The player flinches from most hits; big hits knock you down (safe while getting up). *Done.*
- **Lock-on** with target switching and strafing. *Done.*
- **Spells** cost magic. Magic does not just refill: resting fills it, staff hits give a little back, and it trickles
  back slowly. Casting commits you and can be interrupted. (Phase 2 joins magic and summoning into one mana pool;
  wells raise its refill.) *Done* (one pool for spells only, so far).
- **Foes:** every kind gets two or three moves with clear, different tells, delays and combos, and openings to
  punish. Foes notice you by sight and sound, can be caught unaware (backstab), and go home when you run far.
  In a group only a couple attack at once. *Done* (at most two).
- **Feel:** hit-stop, a small camera shake on big hits, sparks, flinches, sounds. *Done.*
- **Rivals** (Morrow, Quill) are re-tuned for this: parryable and unparryable moves, openings, and guard breaks. *Done.*
- **Teaching:** each new move (block, parry, backstab, heavy attack) is introduced once, in a safe place, in a
  sentence. Gentle mode still softens hits and slows wind-ups. *Done* (Gentle also widens the parry window).

## 1b World

**Status: done on branch `soul-world`**, merged with 1a. What was built, item by item:

- [x] One connected map: hub with shrine, the sealed spire in the middle (door and three seal marks).
- [x] Three regions, any order: chapel ruins (Morrow), Drowned Library (Quill, open from the start), Amber Terraces
  (new; summit arena and altar site left for its rival).
- [x] A shortcut per region, shut from the hub's side, opened from the far side, kept in the save: ruins gate (lever),
  library dead tree, terraces ladder.
- [x] A secret per region: ruins cache (6 souls), library flask (+1 flask), terraces cache (8 souls).
- [x] Phase 2 sites as data and placeholders: 7 wells, 3 altars (`layout.js`: `WELLS`, `ALTARS`).
- [x] Layout in one module (`src/game/layout.js`); the game reads foe camps and places from it.
- [x] No invisible walls (checked by `tests/world.mjs`), region looks and signs, the spire as landmark.
- [x] Slow computers: tiles and distance culling; the hub draws faster than the old landing did.
- [x] Walking from the hub's shrine to a region's far end at full speed: ruins 72 s (390 m), library 71 s (386 m),
  terraces 77 s (414 m); each rival's door at 64 to 69 s (checked by `tests/world.mjs`, which wants 60 to 120 s).
- [x] Second pass (the owner: "the world can be bigger", "narrow corridors", "branches that lead nowhere"):
  - Bigger: the map is about 650 x 370 m. Walkable ground per region: ruins about 11,100 m² (was 2,800),
    library about 12,600 m² (was 1,800), terraces about 8,900 m² (was 2,600), hub about 9,900 m² (was 5,100).
  - Open ground instead of corridors: meadows, a lake with a shore on each side, an old town and a plaza, a mere with
    a south shore and a north shore, orchards and broad terraces. Several ways to the same place: the ruins' west
    shore, east shore or ridge (a high way); the library's causeway (high) or south shore (low), and the north shore
    back; the terraces' stair or cart track, and the bridge or the gorge's foot.
  - Side ways that end in a view, a ruin, a dead end or a quiet place: the ruins' watchtower lookout, wall's end and
    cleft; the library's jetty and reed pool; the terraces' shelf lookout, beekeeper's hut and bench.
  - More optional areas: the ruins' quarry (a well), walled garden and old town; the library's scriptorium (a well),
    bell isle and north field; the terraces' press house (a well).
  - Camps: 21 camps of 31 foes (ruins 11, library 11, terraces 9), at most three a camp.
  - Slow computers: the hub still draws faster than the old landing (about 155 against 195 ms a frame in the
    software renderer on high, 98 against 130 on low); the library hall is about 5 to 10% slower than before the
    rework, as it was after the first pass.

The plan as it was written:

- **One connected map.** The landing in the Hollow Vale is the hub, with a shrine. The Soulspire stands in the middle
  and is seen from everywhere; three seals close it (one per rival altar, opened in phase 2).
- **Three regions** reachable in any order from the hub: the ruins and Morrow's ring, the Drowned Library (Quill;
  no longer behind Morrow's gate), and a new third region (its rival comes in phase 2).
- Each region has at least one **shortcut** back to the hub, opened from the far side (a gate, a lift, a ladder, a
  fallen tree), and at least one **hidden or optional path** with something worth finding.
- **Sites for phase 2** as data: mana wells (about two per region and one in the hub) and one altar per rival.
- **Within reason:** walking from the hub to a region's far end takes about a minute or so.
- **No invisible walls**; edges are slopes, cliffs, water, and ruins. Landmarks make it easy to find your way.
- **Slow computers:** only nearby regions are drawn; keep the frame rate at least what it is today.
- **Layout data** lives in one module (shrines, foe camps, wells, altars, arenas, shortcuts), and the game reads
  foe placements from it.

## Phase 2: Army and Sacrifice

- Each god gives three or four creature kinds (a fighter, a ranged one, a sturdy one, and maybe a helper).
  Summoning costs souls and mana; at most six creatures.
- Orders, one button each: follow me, attack my locked target, hold here, fall back.
- Beaten foes leave souls you must walk to (your creatures pick them up when near); your fallen creatures leave
  their souls behind too.
- Mana wells: claim one with a short ritual while foes come; each well you hold raises mana refill. Rivals can hold
  wells.
- Rival altars: beat a rival, then bring a creature to the rival's altar and hold the ritual while their guards
  come. The rival is banished and the seal on the spire opens.

## Phase 2 split (three agents in parallel, merged after)

The owner added, after phase 1 started: **levelling** with souls at shrines, four stats (Vigor: health;
Endurance: stamina; Might: staff damage and poise; Spirit: mana, spell power, and how many creatures you can lead,
up to 6), and **gear**: a few staffs with different strengths and rings (two slots).

- **2a Army and Sacrifice** (main checkout, branch ccr-75b43f72-qvrr8g): creatures, summoning, orders, souls,
  one mana pool (the player's existing `P.mana`), mana wells, rival altars and the spire's seals, the ending.
- **2b Levelling and gear** (worktree soul-gear): stats, levelling at shrines, staffs, rings, where gear is found.
- **2c The third rival** (worktree soul-rival): the Amber Terraces' rival wizard, its model and fight.

Shared rules so the three can be merged:

- **Stats** live in `src/game/stats.js` (2b). It keeps `game.stats`, a plain object recomputed whenever level or
  gear changes, with at least: `maxHp`, `maxStam`, `maxMana`, `staffMul` (staff damage), `poiseMul` (poise damage),
  `spellMul` (spell damage), `manaRegenMul`, `soulMul` (souls gained), `armyCap` (creatures you can lead). Others
  read it with defaults: `(game.stats?.armyCap ?? 6)`, `(game.stats?.manaRegenMul ?? 1)`, and so on.
- **Souls** stay in the save as today; 2a and 2b both spend them. Each keeps its prices in one table so they can be
  balanced together after the merge.
- **Rival hooks** (all optional calls): when a rival yields, the fight code calls `this.rivalYielded?.(id)`;
  2a implements it (the rival goes to its altar) and 2b adds `this.rivalReward?.(id)` for the gear a rival gives.
  Rival ids: `morrow`, `quill`, `third` (2c may rename `third` in its own code but keeps that id).
- **Save:** each adds its own fields with defaults and a migration (old saves must load).
- **Tests:** each adds its own test file (`tests/army.mjs`, `tests/gear.mjs`, `tests/rival3.mjs`) and adds it to
  `npm test`; each keeps the autopilot playing through.
- **Ports:** 2a 5174, 2b 5175, 2c 5176.

## 2a status: the army and Sacrifice (done on branch ccr-75b43f72-qvrr8g)

- **Creatures** (`src/game/army.js`, `CREATURES`): Hearth: Cinderpup (fighter), Sparkmoth (ranged), Coalbear
  (sturdy), Wickling (helper); Tide: Nipper (fighter), Spoutfish (ranged), Shellguard (sturdy), Dewsnail (helper).
  Six new models; a full army of six is checked within 36000 triangles and 192 draws (`tests/models.mjs`).
- **Prices** (`ARMY_COST`, one table): fighter 2 souls 20 magic, ranged 3/25, sturdy 4/35, helper 3/30. Magic is
  `P.mana`, shared with the spells. Cap: `min(6, game.stats?.armyCap ?? 6)`.
- **Summon button**: tap picks the kind, hold calls (0.3 s, then a 1 s channel a hit or a roll breaks).
- **Orders**: follow (G, D-pad up; double or long press: fall back), attack (T, D-pad right), hold (X, D-pad left).
- **Souls** drop on the ground (creatures on follow fetch them within 8 m); fallen creatures drop their price.
  Foes' souls go through `game.stats?.soulMul ?? 1`.
- **Wells** (`src/game/sacrifice.js`, `WELL`): 3.5 s ritual, hits cost 1.5 s, +0.8 magic a second each on top of
  the 1.2 trickle, times `game.stats?.manaRegenMul ?? 1`. Three start held by a rival, with a small guard.
- **Altars** (`ALTAR`): `rivalYielded(id)` sends the rival to their altar; an 8 s ritual with a creature within 10 m,
  two waves of guards; the creature is given up, the rival banished, a seal broken. All three: the door opens, and
  `enterSpire()` plays the ending.
- **Rivals with an army** (`RIVAL_ARMY`, `NOVA` in bosses.js): +10% health a creature, two helpers from two creatures,
  Morrow's ring against crowds, slams and moons aimed at clumps, Quill's feathers at creatures.
- **Save**: `army`, `pick`, `order`, `wells`, `altars`, `seals`, `loose` (souls on the ground), `called`, `ended`,
  with defaults and a migration (a save where Morrow or Quill was beaten has them waiting at their altar).

For the merge:

- `game.stats` in game.js is today the tests' counter object (blocks, parries, ripostes...). 2b's stats object
  takes that name; the counters need another name (2a only reads `game.stats?.armyCap`, `manaRegenMul`, `soulMul`).
- The third rival: 2a finds its object with `this.rivalById?.(id)` or `this.third` (for kneeling at the altar and
  hiding it when banished). Its fight code should call `this.rivalYielded?.('third')` and `this.rivalDuelStart?.(B,
  'third')` when its duel starts (creatures come in, health per creature, helpers). Its altar, guards and arena are
  already in `sacrifice.js` (`ALTARS`, `GUARDS.third`, `ARENAS.third`, at the summit).
- Souls are spent by both 2a (`ARMY_COST`) and 2b (levelling): balance the two tables together.
- The autopilot banishes Morrow and Quill; once the third rival exists it should fight it and do its altar too.
