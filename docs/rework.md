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

## 2b Levelling and gear

**Status: done on branch `soul-gear`** (December 2026). The numbers and tables are in the README's **Levelling and
gear** section; checks in `tests/gear.mjs`.

- [x] `src/game/stats.js`: the stats, the price table (`PRICES`: the next level costs the level plus 2), the staffs
  (`STAFFS`), the rings (`RINGS`), the rivals' gifts (`RIVAL_GEAR`), the save's fields (`gearSave`: defaults and
  migration in one), and `computeStats`.
- [x] `game.stats` as agreed: `maxHp`, `maxStam`, `maxMana`, `staffMul`, `poiseMul`, `spellMul`, `manaRegenMul` (1
  from gear for now: the wells multiply it), `soulMul`, `armyCap` (Spirit 2 to 6, the Banner Ring +1, never past 6),
  and `creatureHpMul`, `atkTime`, `atkStam`, `manaHit`, `manaCrit`, `parryWin`, `noticeMul`, `flaskHeal`,
  `stamRegenMul`, `level`. Note: `game.stats` already held the combat counters (`blocks`, `parries`, ...: the combat
  test reads them); they stay in the same object, and the recompute assigns into it.
- [x] The combat code reads it: the bars' most, stamina refill, magic trickle, the parry window, the flask, a staff
  blow's timing, stamina, damage, poise and magic back (`atkDef(id)` gives a blow's numbers for the staff worn),
  spell damage, souls picked up (`gainSoul`), and how far foes notice you (`foes.js`).
- [x] Levelling at a lit shrine: rest, then E / B by the fire opens the shrine's menu (Grow stronger, Gear, Done),
  steered by the stick, the D-pad, the arrows or the mouse; big cards with icons; each stat card shows what a point
  gives. The first rest says it in one sentence (read aloud).
- [x] Gear: 4 staffs (the first plus 3), 6 rings, two ring slots; changed in the shrine's menu; each staff its own
  look in the wizard's hand (`Wizard.setStaff` in `core/bean.js`, which measures the roll's lift again).
- [x] Where: six pieces in side branches and optional places (two a region: the ruins' watchtower lookout and wall's
  end, the library's reed pool and scriptorium, the terraces' beekeeper's hut and shelf lookout; `layout.js`
  `GEAR_SPOTS`), and one gift per rival through `rivalReward(id)` (Morrow: Stonehead Staff, Quill: Willow Wand, the
  third: Banner Ring). The fight code calls `this.rivalReward?.(id)` when Morrow and Quill yield (in the dialog's
  end, next to where 2a's `rivalYielded` belongs).
- [x] Save fields with defaults; old saves load at level 1 with the first staff.
- [x] The autopilot levels up at every rest through the menu, takes one piece of gear in each region, and wears what
  it likes best.

Changes in shared files (for the merge):

- `game.js`: imports and mixes in `GearMixin`; `recomputeStats()` after making the player and in `begin()`, then
  `applyGear()`; `rest()` and `afterFade()` fill magic and stamina to `stats.maxMana` / `stats.maxStam`; the first
  rest also says the levelling sentence (`levelTip`); `updateSouls` calls `gainSoul()` instead of `souls++`;
  `nearUse()` asks `nearGear()` before `nearPlace()`; the resting prompt is `p.restMenu` with its key; the hint
  falls back to `gearHint()`; `step()` calls `updateGear(dt)`.
- `combat.js`: reads `this.stats` (with defaults) for the magic and stamina most and refill, the parry window, the
  flask, staff damage, poise and magic back, spell damage; `startAttack` takes `this.atkDef(id)`; by the fire, `use`
  opens `shrineMenu()` instead of getting up.
- `core/bean.js`: the staff is built by `buildStaff(look)` into its own group; `setStaff(look)` swaps it.
- `bosses.js`, `library.js`: one line each, `this.rivalReward?.('morrow' / 'quill')`.
- `foes.js`: `foeSense` scales sight and hearing by `stats.noticeMul`.
- `hud.js`: the bars' lengths follow their most; `style.css`: the bars' frame and the shrine menu's cards.
- `layout.js`: `GEAR_SPOTS` (new, before `SIGNS`). New files: `stats.js`, `gear.js`, `strings-gear.js` (its words,
  apart from `strings.js` to keep the merge simple), `tests/gear.mjs`.
- `tests/bot.js`, `tests/play.mjs`: the menu, the gear legs, souls kept for levels (summons from what is left over,
  or in a duel); a region now has four legs before going home (its gear leg).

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

For the merge (all done in the merge below):

- `game.stats` in game.js was then the tests' counter object (blocks, parries, ripostes...). 2b's stats object
  takes that name; the counters need another name (2a only reads `game.stats?.armyCap`, `manaRegenMul`, `soulMul`).
- The third rival: 2a finds its object with `this.rivalById?.(id)` or `this.third` (for kneeling at the altar and
  hiding it when banished). Its fight code should call `this.rivalYielded?.('third')` and `this.rivalDuelStart?.(B,
  'third')` when its duel starts (creatures come in, health per creature, helpers). Its altar, guards and arena are
  already in `sacrifice.js` (`ALTARS`, `GUARDS.third`, `ARENAS.third`, at the summit).
- Souls are spent by both 2a (`ARMY_COST`) and 2b (levelling): balance the two tables together.
- The autopilot banishes Morrow and Quill; once the third rival exists it should fight it and do its altar too.
### 2c done: Tansy, Keeper of the Amber Queen

- [x] Model: `HiveWizard` (`src/game/rival3model.js`), a Wizard with a straw skep hat, net veil, honeycomb collar,
  a crook with an amber lantern, and a ring of bees (12674 triangles, 50 draws; budget 14000 / 60).
- [x] Fight (`src/game/rival3.js`, `ThirdMixin`): her lesson is the ground. Amber pools (walk 0.5x, roll 0.72x, at
  most 10 loose pools; Flame Ring melts, Tide Wave washes); bees go for whoever stands in amber.
  Close (`rivalCombat`, table `RIVAL3`): crook (gold, 0.5 s, 13) into crook2 (gold, 0.36 s, 14, sometimes held
  0.4 s), slam (red, 0.85 s, 20, ring 3 m, leaves amber); poise 60, stagger 1.7 s. Shell when pressed (45 damage
  within a few seconds; 0.55 s to harden, 6 s, every 10 s at most): light staff blows bounce off from any side (spells and creatures get through); a
  charged heavy blow or a parry cracks it into a stagger. From afar: lob (0.8 s, 3 globs, 1.7 m, 12, unblockable),
  swarm (1.0 s, 4.2 m/s, turns 2 rad/s, 7 s, 10 to you, 14 to every creature within 2.5 m of the one it reaches;
  swatted by the staff, blocked, lost for 1 s by a roll), burst (0.5 s, 3.4 m, 18, on the biggest clump; picked
  more often with two or more creatures out). Half health: four 60 s pools round the ring, 5 globs, 2 swarms
  (4.8 m/s), a second burst circle on you, crook3 (gold, 0.45 s, 15), a shell at once.
- [x] Arena: the summit ring with two fog walls (west from the climb, east to the altar stub), sealed when she
  speaks. Meeting lines name the rivals you have beaten. Yield: kneels, 14 souls, `save.third = true`,
  `this.rivalYielded?.('third')` and `this.rivalReward?.('third')`; the climb's camp (`t-climb`) stays away after.
  Fading: back at the upper terrace's shrine, she resets. Gentle: 1.5x wind-ups, 0.6x damage.
- [x] Shared files touched (small, guarded with `?.`): `combat.js` (amber slows walking and rolls via
  `stickyAt`; Tansy in `targets()` and the bolt dodge list; the shell counts as a guard from every side; yield
  dispatch), `bosses.js` (`mv.land?.()` after a rival's blow lands), `game.js` (mixin, `save.third`, make / reset /
  update, `campAsleep` filter in `spawnFoes`), `places.js` (cull list), `audio.js` (`buzz`, `glob`),
  `tests/models.mjs`, `tests/bot.js`, `tests/play.mjs`, `package.json`.
- Tests: `tests/rival3.mjs` (in `npm test`). The autopilot beats her for both gods in the terraces leg.

## Phase 2 merged: one game (branch ccr-75b43f72-qvrr8g)

The three parts were merged with `git merge --no-ff soul-gear` (soul-gear already held 2b and 2c). Conflicts were
in README.md, docs/rework.md, package.json, combat.js, foes.js, game.js, places.js, tests/bot.js, tests/models.mjs and
tests/play.mjs; each was resolved by keeping both sides. What had to be made to work together:

- **Stats**: `game.stats` is 2b's derived object (with the combat counters kept in it). The army reads `armyCap`
  (Spirit 2 to 6, the Banner Ring +1), `creatureHpMul` (a creature's health; those already called get it at the next
  rest), `manaRegenMul` (with the wells: (1.2 + 0.8 a well) × it), and `soulMul`.
- **Souls**: foes' souls lie on the ground and count through `gainSoul()` when picked up (by you or a creature), so
  the Soul Ring counts once; a fallen creature's price comes back as it was (not through the ring). The magic cap,
  the rest and the fade fill to `stats.maxMana` / `maxStam`.
- **Tansy**: her duel start calls `rivalDuelStart(T, 'third')` (creatures come in through her fog wall, +10% health
  a creature, two Mosslings from two creatures; she already punishes clumps with her burst and swarms); her yield
  calls `rivalYielded('third')` and `rivalReward('third')`; the altar finds her as `this.third`; her well (the
  terraces' falls) starts hers with a guard; her amber slows your creatures (checked in `tests/army.mjs`).
- **Keys**: the shrine's menu holds the game still (only the menu steers), so the D-pad's orders and the summon
  button cannot fire under it; no other clash.
- **Autopilot**: claims the hub's well; per region: gear, shrine, rival, altar, shortcut, hub; all three rivals
  banished; into the open spire for the ending. It levels at every rest (Vigor 3, Might 2, Spirit 2.5, Endurance 1
  by weight), wears the Banner Ring first, and fills its army from what is left after the next level's price once
  it leads two (always in a duel). When a fight leaves it in a nook the walking flood does not reach, it walks back
  along its own trail.

**The souls economy**, measured with the autopilot over whole games (souls picked up; spent on levels; spent on
creatures, some of it the same souls coming back from fallen creatures; the army as each duel began):

| | Hearth | Tide |
|---|---|---|
| Before (merged, foes 1 soul, a Stonewarden 2) | 76 picked up; levels 42 (level 8); creatures 42; army 2, 2, 2 | stuck in the library (a nook): 49 picked up, level 6, army 2, 2 |
| After (foes 2 souls, a Stonewarden 3), run 1 | 100; levels 63 (level 10); creatures 61; army 2, 3, 3 | 125; levels 88 (level 12); creatures 67; army 2, 2, 4 |
| After, run 2 (the full `npm test`) | 109; levels 75 (level 11); creatures 55; army 2, 3, 3 | 109; levels 63 (level 10); creatures 67; army 2, 4, 4 |

The level prices (the level plus 2) and the creature prices (2 to 4) stayed; the foes' souls doubled
(`FOE_SOULS` in foes.js). What binds the army in the late fights is Spirit (the cap), not the souls.


## Phase 3: the Soulspire itself (branch ccr-75b43f72-qvrr8g)

Before, the open door played three lines and the game ended. Now it leads in. What was decided, and why:

- **Where it is**: the world has one height per place, so the tower's inside is its own ground far east of the vale
  (`towermap.js`: x 700, 900, 1100, 1300; floors at 4, 16, 28 and 40 m). A veil of light covers each step between
  floors for about a second. The view out is a small model of the vale, seen from higher up on each floor.
- **The halls** each ask for one thing learned: parry and poise (Morrow's echo), hold and ground (Tansy's scales), and
  then nothing at all (Quill's windows, the fire). A solved hall stays solved; a fade comes back at the last fire lit.
- **Alma** is lonely, not evil: the three rivals were her pupils and sealed the door to guard her. She is won over, not
  killed, and sits in the vale afterwards.
- **Staff and army**: only the staff ends a part of the fight, and creatures' blows count a third, so an army alone
  cannot win. In the second part she is out of reach until three lamps are dark at once. An unwatched lamp lights
  again after 6 s (Gentle 6.4), less than a perfect sprint round all three takes, so one wizard alone cannot do it
  (at first it was 9 and 13 s, and a sprinting wizard could); with a creature on watch it is about 9 (13). The souls that come free in the fight rebuild an army from nothing.
- **The ending** is a choice between two lights, kept in the save (`spire.choice`), and it can be made again.
- **The view on the tower's stairs** turns with the way you walk (until you turn it yourself, and not while you walk
  towards it), and keeps off the wall's lit windows and the parapet's lamps, which could fill the whole picture.
- **The first look**: straight behind a wizard who stands at a shrine is the fire's nook, so the camera was pulled in
  to its shortest and raised, looking down at the ground. A shrine now opens on a view of its own, low and to the
  side, until you move or turn (`openView` in `game.js`).
- **The island** (`island.js`): first times go to `island.from.soulspire` in the Couch profile.
- **Found on the way**: Tansy's staff light had come off her staff (fixed in `rival3model.js`); Alma's model stood
  drawn inside the crag in the vale until you reached the top (112 draw calls; now hidden, with a test).

## The challenge: rival fights and Alma (branch ccr-75b43f72-qvrr8g)

The owner's rule: accessible, not simple. The controls, what a sign means, what to do next and why you lost stay easy;
timing, planning, reading an opponent and learning from a loss stay hard. Nothing in the usual game is made weaker to
help beginners; the help is Gentle, and the player chooses it.

**How it is measured.** The autopilot reads the game's own timers, so its win rate says nothing about people. Three
players with human limits (`tests/profiles.js`) fight through the real input instead. They start to answer a tell only
some time after it shows, press early or late, miss tells or take one for another, panic, and swing once too often.

- *Masher*: walks up and presses the attack button, never looks at a tell.
- *First-time*: starts to answer 0.50 s after a tell begins, misses 22% of new tells and misreads 35%, and learns each
  move by meeting it, also from one try to the next.
- *Learned*: the same model of a person after some thirty meetings with every move, waiting for the tell (0.28 to
  0.42 s), still with misses and greed.

**These numbers are assumptions, not facts about children or old people.** What they lean on: adults answer one light
with one button in 0.231 s on average (Woods et al. 2015, doi 10.3389/fnhum.2015.00131, 1469 people aged 18 to 65);
choosing among several answers is slower, and slows further with age (Der & Deary 2006, doi 10.1037/0882-7974.21.1.62).
We found no norms for six to eight year olds to lean on. Each fight starts with what the autopilot's play-throughs had
by then (level 4, 7, 9 and 11, two or three creatures). Only people playing it will show whether the model is right.

**What it showed before.** The curve fell: the first rival was the hardest and each later one easier, because you grew
and they did not. The masher won about half the fights against a second or third rival. Alma, the last fight, was the
easiest of all: the learned player won 40 of 40 and the first-time player won on the first try every time. Quill met
first was the other way round, unfair: two Inkwisps shot at you while she did.

| Fight (met as) | Masher wins | | Learned: wins, time, hits taken | | First-time: won by try 1, 3, 5; middle try | |
| --- | --- | --- | --- | --- | --- | --- |
| | before | after | before | after | before | after |
| Morrow, first | 0/20 | 0/20 | 35/40, 78 s, 7.5 | 29/40, 87 s, 8.5 | 4, 9, 15 of 16; 2 | 0, 9, 16 of 16; 3 |
| Morrow, second | 6/20 | 1/20 | 37/40, 76 s, 7.3 | 31/40, 107 s, 9.4 | 5, 16, 16 of 16; 2 | 2, 5, 11 of 16; 4 |
| Morrow, third | 9/20 | 0/20 | 38/40, 70 s, 7.2 | 24/40, 97 s, 9.9 | 13, 16, 16 of 16; 1 | 2, 7, 8 of 16; 6 |
| Quill, first | 0/20 | 0/20 | 7/40, 58 s, 10.7 | 27/40, 90 s, 10.2 | 0, 3, 6 of 16; 11 | 1, 9, 14 of 16; 3 |
| Quill, second | 11/20 | 0/20 | 34/40, 62 s, 7.9 | 26/40, 98 s, 10.9 | 9, 14, 16 of 16; 1 | 0, 7, 9 of 16; 5 |
| Quill, third | 8/20 | 0/20 | 29/40, 54 s, 8.8 | 26/40, 98 s, 13.5 | 10, 15, 16 of 16; 1 | 0, 4, 10 of 16; 5 |
| Tansy, first | 0/20 | 1/20 | 26/40, 123 s, 13.3 | 30/40, 114 s, 12.5 | 3, 9, 13 of 16; 3 | 4, 7, 13 of 16; 4 |
| Tansy, second | 10/20 | 0/20 | 35/40, 96 s, 9.7 | 33/40, 137 s, 13.7 | 8, 15, 16 of 16; 2 | 0, 9, 14 of 16; 3 |
| Tansy, third | 11/20 | 0/20 | 40/40, 76 s, 7.9 | 30/40, 117 s, 14.8 | 15, 16, 16 of 16; 1 | 0, 4, 11 of 16; 5 |
| Alma | 0/20 | 0/20 | 40/40, 80 s, 2.8 | 21/40, 159 s, 11.8 | 16, 16, 16 of 16; 1 | 0, 0, 5 of 16; 6 |

(20 fights each for the masher, 40 for the learned player, 16 first-time players who each try until they win, twelve times at most. The shares swing by some eight points either way from run to run; "middle try" is the median.)

On Gentle the first-time player won every rival fight on the first try (10 of 10 against each rival met first) and Alma
9 times of 10 on the first try and the tenth on the second or third.

**What changed, and why:**

- **A rival met later is a harder rival** (`RANK` in `bosses.js`): 12% more health, 20% more balance and 8% more damage
  for each rival beaten before (about what you have gained by then), shorter rests, and moves the first one does not
  have. Second: the hollow ring, blows held back a moment, a combo that ends in red. Third: Morrow charges back, Quill
  waits with her second fan and may read two pages, Tansy comes in with the crook behind her honey. Any order works.
- **The hollow ring** is the one new kind of sign: it bursts everywhere but in its pale middle. It asks for the
  opposite of the other rings (stand still), so nobody can just roll at everything.
- **Mashing has an answer** (`COUNTER`): three quick blows in a row outside an opening, and the rival's red move comes.
  Quick blows also hardly shake a rival in the middle of its own blow. So: a few blows, then look.
- **Red blows flare** 0.42 s before they land (gold already flashed 0.26 s before), and a held blow dims and breathes
  until it does. Held blows punish rolling at the first sign, and can still be read.
- **Per rival**: Morrow's combo hits a little softer (13 for 14) and his crush harder (27 for 24), so reading red counts
  for more. Tansy has 700 health for 760 and winds up more slowly when met first (then 8% and 16% faster), because she
  took a first-time player longer than Alma did. Quill's feathers do 9 for 11 and her wingbeat 20 for 18.
- **Balance shows**: a thin line under a rival's health. It says when a heavy blow will pay.
- **Helpers** go for your creatures, never strike at you while the rival does, and their shots do 60%. Quill has one
  Inkwisp (two at half health when she is met later).
- **Alma**: a parry costs her half her balance and no longer stops her at once; her sweeps may end in gold or red; she
  gets up with a red burst; after two close moves she glides away and works from afar, never the same thing twice; a
  sip from the flask in front of her is answered. While she stands in the lamp, lights come at whoever walks between
  the lamps. Health went from 980 to 1090 only.
- **No blow fells you from full health**: the hardest one takes 31 of the 130 you have by then.
- **Why you lost** (`lessons.js`): the fade screen shows one short line about the blow that felled you, and only when
  the cause is known (a red blow while your guard was up, a held blow you rolled too early for, greed, the hollow ring,
  standing in amber). The same line comes once in a fight, then another cause or none.
- **Ordinary foes** (`tests/camps.mjs`): the first lone Mossling teaches well (everyone wins, hit less than once). In a
  camp the second foe now comes round to your side, and camps grow a little with each rival beaten. Pairs of small foes
  are still quick work for everyone, masher too; the groups with a Stonewarden are where tactics are needed.

**What the table says now.** Morrow and Quill rise with the order for both players. Tansy is about as hard first,
second and third for the learned player (she takes longer and hits more often each time). Alma is the hardest for both,
by a little for the first-time player (Morrow met last is close). A campaign's player starts each fight as if new to
the game, so someone who has beaten two rivals will do better against the third than the last columns say.
The masher still won 2 of 180 fights against rivals and none against Alma: it is luck, not a plan, but it is not zero.
(Measured again later with more fights: 7 of 200, 100 each against Morrow met first and Quill met second.)

## The sound (branch ccr-75b43f72-qvrr8g)

Before: one drone for the vale, one for the duels, and synthesized effects in the middle of the head. What was decided:

- **Sparse on the walks.** Someone hears the vale for hours, so its music is a few bars and then silence that belongs to
  the wind. Each place has four or five short tunes, two or three instruments and four ways of playing them.
- **One tune, Alma's**, in pieces, in minor and in major, so that the ending answers something you already know.
- **Fights loop by phrase, not by recording**: three phrases (two for Alma) in changing order, a bar of drums between, small gaps.
  The part of the fight changes the instruments at the next bar line.
- **Instruments are computed once** into short samples (`instruments.js`) by a worker (`soundworker.js`), because it takes
  most of a second. A note is then two nodes (a sample and a gain). The room is two crossed echoes, not a reverb.
- **Information first**: the music steps back when foes hunt you, effects are limited to `MAX_LIVE` at once and the small
  ones give way first.
- **What plays is worked out from where you are** (`soundscape.js`, four times a second), not switched on and off by each scene; the old
  `drone()` calls are gone.
- **Nobody has listened to it yet.** It was written and checked by measuring: levels, scales, pitch of the tells, sides, what is left
  sounding. Whether it is beautiful, and whether it tires, only ears can say.

Measured (a four-core machine that was busy with other work):

- **Script time**: 0.07 to 0.14 ms a frame in a duel, 95 of 100 frames under 0.3 ms, the worst one 6 ms.
- **The sound thread**: a minute of sound takes 0.7 to 1.4 s of one core's time in the hub (1 to 2%), 1.8 to
  2.5 s in the fullest fights (3 to 4%).
- **Voices at once**: about 13 in the hub, 40 to 50 in the fullest fights; 36 notes and 13 effects at most over ten
  minutes of changing places and fights, none left at the end.
- **Loudness** (all volumes as set from the start): places -24 to -27 dB, the crown's lone music box -30, fights -22 to
  -25. The highest peak of any piece is about half of full scale; a busy fight with blows and tells over its music
  peaks at 0.75, and at 0.89 with every volume at its highest.
- **Tells over music**: weighted for how the ear hears (A), the tells are at -18 to -25 dB and blows at -27 to -33, the
  fights' music at -26 to -28. (Blows are short, and placed close by.) The first version had the red tell and the blows
  about 10 dB weaker, under the music.

## The great beasts (branch ccr-75b43f72-qvrr8g)

The vale had camps, wells, and rivals, but nothing big to come upon between them. Decided:

- **Asleep until struck.** The fight is a choice, made with a blow, and leaving is one too. No banner, no gate.
- **A fight that is not a rival's.** The rivals ask you to read blows. Each beast asks something else: to be in two places
  (Mossback), to make it miss (Wader), to be quiet (Old Digger).
- **Parts, not a body.** A beast lists the parts that can be reached now (`beastParts`), and those are what the lock, the
  staff, spells and creatures go for. The lock moves with the part that matters: from the Wader's legs to its head.
- **No gore.** It nods, and goes back to sleep.

Measured with the players of `tests/profiles.js` (stated assumptions, not children; eight tries each, no memory between
tries). Wins, with what one has before the first rival / after one:

| | knows the fight | first time | presses buttons |
|---|---|---|---|
| Mossback | 7 / 8 of 8 | 4 / 8 of 8 | - / 1 of 8 |
| Wader | 7 / 7 of 8 | 4 / 6 of 8 | - / 0 of 8 |
| Old Digger | 8 / - of 8 | 8 / - of 8 | 0 of 6 (Gentle) |

A first-time player won all eight against the Mossback and the Wader in Gentle. For comparison the same first-time player
won none of eight against each rival met second. The Old Digger is the mildest, on purpose: he teaches a new rule.
A fight takes about 40 to 100 seconds. Alone, without creatures, the Mossback takes about three minutes.
