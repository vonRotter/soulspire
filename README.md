# Soulspire

A small wizard adventure for children, inspired by souls-like action games and by wizard games where
you serve a god. From the Hollow Vale, a misty hollow round a looming spire, you set out as a bean wizard into the
regions around it, in any order: the chapel ruins, where the rival wizard Morrow waits in a stone ring; the Drowned
Library, where Quill waits; and the Amber Terraces. You fight Mosslings, Thornbulbs, Inkwisps and Stonewardens with
a staff and two spells, call a small army of creatures with the souls you gather, claim mana wells, light shrines,
open shortcuts home, and find what is hidden off the way. Each rival you beat waits at an altar: send them away
there, and one of the three seals on the spire breaks. Defeats are gentle: foes puff into sparkles and turn into souls; the rival
Library, where Quill waits; and the Amber Terraces, where Tansy waits on the summit. You fight Mosslings, Thornbulbs, Inkwisps and Stonewardens with
a staff and two spells, call a creature friend to fight beside you, light shrines, open shortcuts home, and find
what is hidden off the way. Defeats are gentle: foes puff into sparkles and turn into souls; the rival
kneels and gives up. The look is dusk and fog, bonfire shrines, and old stone: moody, without skulls,
bodies, or gore. Little reading, English and Norwegian (bokmål), optional read-aloud.

It belongs to [Couch Party Island](https://vonrotter.github.io/couch/): it reads the island's bean
profiles (name, colour, read-aloud), saves per profile, and has a way back to the island.

Live build: **https://vonrotter.github.io/soulspire/** (GitHub Actions deploys `dist` on every push to
`main`; Pages must use **Settings → Pages → Source: GitHub Actions**).

## Milestone 1: one area and a boss

(Milestone 1 had one creature friend at a time; the rework's part 2a below replaced it with a small army.)

- **Two gods** to choose from at the start, each with two spells and a friend:
  - **Solenne, the Hearth Lantern**: Ember Bolt (fast, light damage) and Flame Ring (a burst all
    around you that throws foes back). Friend: **Cinderpup**, a quick fire dog that runs at foes.
  - **Mirrin, the Tide Bell**: Bubble Shot (slower, slows foes) and Tide Wave (a cone that pushes
    foes far back and washes away the rival's bolts). Friend: **Shellguard**, a sturdy turtle that
    keeps foes busy.
- **Souls**: each foe you beat gives a soul. A friend costs 3 souls (two friends at most). If you
  fade, your souls stay where you fell as a glowing pile: walk back to it to get them back. Fade
  again first, and that pile is gone.
- **Foes**: each kind has two to four moves (see **Combat** below). Mosslings slam, swipe twice, and leap;
  Thornbulbs spit seeds aimed ahead of you, spray three, or lash round when you come close; the **Stonewarden** in
  the chapel holds its shield against bolts and quick staff blows from the front. Go round it, or break its guard
  with a charged heavy blow or a big spell.
- **Shrines**: the landing shrine and the ruins shrine (bonfires), each in a sheltered nook off the way (the
  landing's among boulders against the east slope, the ruins' in an old masonry corner under the gatehouse's west
  tower, with a fallen slab for a roof), and no foe close enough to wake while you sit there. An unlit shrine still
  smoulders, so you can spot it. **Lighting** one only lights it: it becomes the place you come back to if you fade
  (saved), and the foes stay as they are. **Resting** at a lit shrine is a choice of its own: the wizard sits down by
  the fire, health, magic and flasks fill, and the vale wakes again (the foes come back; the game says so the first
  time you light one). Move to get up.
- **Combat**: the staff, a guard, a roll, and spells, all paid for with stamina or magic; three healing flasks.
  Every attack glows (gold: it can be parried; red: it cannot) or marks the ground before it lands. Hits are hard:
  expect to fade a few times while learning. The details are in **Combat** below.
- **The duel**: a fog wall seals the ring. Morrow throws volleys of bolts (aimed a little ahead of
  you: roll through them), slams warning circles on the ground (step out before they fill), and
  charges along a red strip (step sideways). Morrow also sidesteps some of your bolts. Up close Morrow fights
  with the staff (a three-blow combo, gold; a crushing overhead, red) and sometimes raises a guard that quick blows
  glance off (a charged heavy blow breaks it). At half health two Mosslings join and Morrow gets faster.
- **Characters**: the wizards keep the Couch bean as torso and face (the profile's colour shows there) with
  jointed arms and legs, a robe, a mantle, a belt with pouches, a cape, and a staff in the hand; Morrow has
  a tall collar, a spiked mantle, and a crescent staff. The wizards swing the staff for real (each blow of the
  chain, the heavy blow, the riposte), raise it across the body to guard, reel, and get knocked flat. The foes have
  skeletons too, and each move has its own wind-up pose: the Mossling raises its club overhead to slam, draws it
  back to one side and then the other to swipe, and crouches to leap; the Thornbulb pulls back on its jointed stem
  and swells (bigger for a spray), or bends low and winds sideways to lash; the Stonewarden raises its maul, draws
  its shield in to shove, or swings the maul far out to the side to sweep. Staggered foes rock back.
- **No invisible walls**: the edges are slopes, cliffs, water and rocks you can see.
- **Gentle mode** (title screen or Pause, off by default, kept in the profile's save): foes hit 40% softer,
  every wind-up (the foes' and the rivals') lasts 1.5 times as long, the parry window is longer (0.32 s instead of
  0.22 s), a rest fills one more flask (four), and
  fading keeps your souls with you instead of leaving them where you fell. The normal game is unchanged.

## Milestone 2: the Drowned Library

- **The way in** (since the connected world): west from the hub, over a causeway across a mere (or round its
  south shore) and through the drowned quarter, into a sunken library whose roof is gone: tall shelves are its walls (with the rock rising behind them),
  two great broken arches span it, and paper lanterns drift over the water.
- **Water**: between the dry stone aisles (the way in, the middle aisle, one cross aisle, and the north
  landing) the floor has sunk and the water stands knee deep. Wading is slow (about 60% speed), rolling in it
  too, and ripples show round your legs. Mosslings wade slowly as well; Inkwisps float.
- **Inkwisps**: drops of living ink in a paper ruff and a hood with a quill. They do not walk: they shrink
  into a blot, pop up a few steps away to one side (a puff of light shows where), wind up, and throw a slow
  ink bolt. Two in the hall, with two Mosslings and a Thornbulb: one Inkwisp alone first, to learn the hop (and a Mossling
  and a Thornbulb in the flooded quarter outside).
- **The library shrine** in a masonry corner to the right of the way in, away from the Inkwisps: light it, and you
  come back there; rest at it to heal (the library's foes come back too).
- **Quill, Reader of the Moon Owl**: a second rival in round spectacles, a feathered mantle, and a hat with
  feather tufts, in the round reading hall behind a fog wall. She reads the **last spell you cast** and
  sends it back, her staff glowing in that spell's colour first: bolts come back as three bolts, Flame Ring
  as a burst round her after she swoops in next to you (get out of the circle), Tide Wave as a wave along a
  strip (step out of it). She also throws fans of moon feathers and calls down moonlight circles. Up close she
  jabs twice with her staff (gold) or beats her wings all round (red), and she does not shoot point-blank between
  blows. At half health two small Inkwisps (20 health) join, and she throws two fans at a time.
- Beating Quill ends the road for now in the library (the Soulspire is still sealed).

## The third rival: Tansy, on the Amber Terraces (rework, phase 2c)

- **Tansy, Keeper of the Amber Queen**: a patient beekeeper in a coiled straw skep hat with a net veil, a honeycomb
  collar and a moss-green cape, with a shepherd's crook that carries a lantern of amber, and six bees circling her
  hat. She waits in the ring of standing stones on the summit; two fog walls (the climb, and the stub to the altar)
  shut when she speaks. She notices the rivals you have already beaten.
- **What she teaches: the ground.** She sets sticky **amber** on the floor. In amber you walk at half speed and roll
  about a quarter shorter, and her bees go first for whoever stands in it (you or a creature). Keep moving, fight on
  clean ground, and clear it: Flame Ring melts the pools round you, Tide Wave washes away those in front.
- **Up close** (the same rules as the other rivals): a crook sweep and a second sweep (gold, 0.5 s and 0.36 s
  wind-ups: parry them; the second is sometimes held a moment) and a lantern slam all round her (red, 0.85 s: roll
  away), which leaves amber at her feet. Pressed hard (about 45 damage in a few seconds), she **hardens in a shell
  of amber** (0.55 s): quick staff blows bounce off it from any side for 6 s (spells and creatures still get through), but a charged heavy blow or a parry
  cracks it, and she reels, open to a riposte. Her poise (60) breaks after about five light blows.
- **From afar**: amber globs lobbed where you stand and round your creatures (0.8 s, circles show where they land,
  12 each; they cannot be blocked, step out); a **swarm** that follows its target at about walking pace (swat it with
  the staff, block it, or roll and it loses you a moment; 10 to you, and 14 to every creature round the one it
  reaches); and a **honey burst** that lands where most of you stand together (0.5 s, 3.4 m, 18): spread out.
- **At half health** the hive wakes: four amber pools that stay round the ring, five globs at a time, two swarms, a
  second burst circle on you, a third crook sweep, and a shell at once.
- Beaten, she kneels and yields, gives 14 souls, and the guards on the climb stay away after. Fading in the fight
  brings you back at the upper terrace's shrine, and she waits again, at full health. In Gentle mode her wind-ups are
  1.5 times as long and her hits softer.

## The connected world (rework, part 1b)

One map instead of one valley (see `docs/rework.md`). All placement is data in `src/game/layout.js`: the walkable
shapes, shrines, foe camps, shortcuts, secrets, mana wells, altars, arenas, signs and routes. `src/game/terrain.js`
builds the ground from it.

- **Size**: about 650 x 370 m of ground. At full speed (5.4 m/s) the shortest walk from the hub's shrine to each
  region's far end (its rival's altar) takes about 70 to 80 s (ruins 72 s, library 71 s, terraces 77 s). Most of each region is open ground to roam (valleys,
  shores, plazas, terraces, a flooded quarter); the paths are one way through among several.
- **The hub**: the old landing, with its shrine, round the **Soulspire** on its crag in the middle, a wide bowl
  (about 58 m across from the crag to the rim) with old trees, broken walls and a ring of fallen standing stones.
  Stairs climb to the spire's door, shut by **three seals** (one per rival; they open in phase 2). A lit waystone
  stands at each region's way in, each in its region's colour.
- **The chapel ruins** (north): up a wide valley with a stream and an aqueduct to a lake. Go round it by the west
  or the east shore (the low ways), or along the ridge above it (the high way, past an old wall and a watchtower; a brook at its foot keeps the lake in view).
  Beyond: a fallen old town, a plaza with a dry fountain, then the chapel nave and the gatehouse into Morrow's
  ring. The bars behind the ring rise when Morrow yields, onto Morrow's altar. Off the ways: the watchtower's
  lookout (the ground falls away west of it), the town wall's end, a quarry (a mana well) and, on the lane back, a walled garden.
- **The Drowned Library** (west, open from the start): across a mere, on the causeway's arcade over two islands (the high
  way; a bell tower's stump on the second) or round the reed meadows of its south shore (the low way), to the
  flooded quarter and the library. Its side door lets you out onto the north shore, the long way back east to the
  channel. Off the ways: a jetty, a reed pool in a hollow, and the old scriptorium (a mana well).
- **The Amber Terraces** (east): a lowland under the terraces, an orchard slope, two ways up to the middle terrace
  (a stone stair, or the cart track round the east), a plank bridge over a gorge (or the low way down round the
  gorge's foot), a waterfall terrace, a switchback past a shelf to the upper terrace (its shrine), and a climb past a
  Stonewarden to a summit ring of standing stones, Tansy's arena, with its altar beyond. Off the
  ways: the old press house (a mana well), the beekeeper's hut, the shelf's lookout (over the low hills to the east), and a bench under a tree.
- **Camps** stay sparse over the larger ground: 31 foes in 21 camps (11, 11 and 9 a region); some stretches (the
  far shores, the lookouts, the quiet places) have none.
- **Shortcuts home**, each shut from the hub's side and opened from the far side (and kept in the save):
  - the ruins: an iron gate across the lane back from the chapel, opened by its lever;
  - the library: a dead tree on the far bank of a channel, pushed over to bridge it;
  - the terraces: a ladder pulled up at the top of a cliff, kicked down to the lane below.

  From the hub's side the gate's bars, the standing tree and the pulled-up ladder show they are shut, and standing
  there says "Closed. It opens from the other side."
- **Secrets** off the way: an urn of 6 souls at the end of a narrow cleft behind the aqueduct's east pier in the
  ruins; a glow flask (one more flask for good) in a hidden room behind a broken shelf in the library; an urn of 8
  souls on a ledge behind the waterfall.
- **Phase 2 sites** stand as dim placeholders: seven mana wells (one in the hub, two per region) and three altars.
- Each region has its own fog tint and colours, and its name shows when you enter it.
- **Old saves** (from the one-valley world) start at the hub's shrine with everything they had; souls left on the
  ground come back to you.
- **Speed**: scenery is baked into 32 m tiles and only what is near is drawn (tiles to 135 m, live things to
  115 m, grass in 40 m patches, foes to 75 m, less inside the library's walls).

## The army and the Sacrifice rules (rework, part 2a)

- **A small army** of up to six creatures (the stats can lower the cap; levelling, later, reads `armyCap`). Each god
  calls four kinds, one of each role:

  | Role | Hearth Lantern | Tide Bell | Price | What it does |
  |---|---|---|---|---|
  | Fighter | **Cinderpup** (40 health, quick bites) | **Nipper**, a crab (46 health) | 2 souls, 20 magic | runs in and bites: wind-up 0.3 s, 5–6 damage, 7 poise |
  | Ranged | **Sparkmoth** (24 health, sparks) | **Spoutfish**, in a bubble (26 health, slowing bubbles) | 3 souls, 25 magic | keeps 7 m off and shoots (11–12 m) |
  | Sturdy | **Coalbear** (120 health) | **Shellguard** (130 health) | 4 souls, 35 magic | slow; foes within 7 m go for it; heavy blows (16–18 poise), not knocked out of them |
  | Helper | **Wickling**, a candle (30 health) | **Dewsnail** (34 health) | 3 souls, 30 magic | heals: every 3 s, 10 to a creature or 4 to you, within 7 m |

  The prices are in one table (`ARMY_COST` in `src/game/army.js`). Magic is the one pool your spells use too.
- **Summoning**: a tap of the summon button picks the kind (shown in the HUD with its price); holding it calls one
  after a short channel (0.3 s hold, then 1 s; you slow down). A hit or a roll breaks the channel and nothing is
  spent.
- **Orders** (one button each): **follow** (they fight what comes at you within 10 m, and leave sleeping camps be),
  **attack** (your locked target, else the nearest foe within 22 m), **hold here** (they stay and fight within 7 m
  of the spot), **fall back** (a double or long press of follow: close behind you, no fighting). The HUD shows the
  order and a small health bar for each creature. Creatures fight by the same rules as you (the foes' poise and
  stagger), keep out of your way, and come with you through fog walls into a rival's arena (not those holding a
  place). A creature left far behind (a ladder, a fall) catches up.
- **Souls on the ground**: beaten foes leave their souls where they fell (a Stonewarden 2, others 1); walk over them,
  or let a creature that follows you fetch them. A fallen creature leaves its price in souls. If you fade, the souls
  you carry (and your army's worth) stay as a pile where you fell, as before; your army is gone.
- **Mana wells** (seven: one in the hub, two in each region): stand in one and press use; kneel 3.5 s while the foes
  about notice you and two Mosslings stir (one in Gentle). A hit stops the ritual and costs it 1.5 s (0.5 in Gentle);
  moving off starts it over; a raised guard only pauses it. A held well glows in your colour (◉ in the HUD) and gives
  0.8 magic a second back on top of the 1.2 trickle. Three wells start held by a rival (their colour, a small guard)
  and can be taken the same way.
- **Altars and seals**: a rival who yields goes to their altar and kneels there. Bring a creature (within 10 m of
  the altar) and hold the ritual 8 s while two waves of the rival's guards come; the creature is given up (it turns
  into light, no souls), the rival is banished, and one seal on the spire's door breaks. With all three broken the
  door swings open; going in plays a short ending (English and Norwegian).
- **The rivals with an army**: a rival has 10% more health for each creature with you (up to six) and, from two
  creatures, brings two helpers of their own. Morrow has a new move against crowds (a red ring, 4.5 m, 18 damage to
  you and 24 to creatures, when two or more stand close to him) and aims his slams at where your creatures bunch;
  Quill's moons fall on clumps and every other fan of feathers goes at a creature. Both strike a creature at their
  side when you keep away. Foes notice creatures only close by, and target the nearest one that is fighting them.
- **Teaching**: summoning, orders, souls on the ground, a fallen creature, wells (and their ritual) and altars (and
  theirs) are each explained once, when they first come up, in one sentence (read aloud if read-aloud is on).
## Levelling and gear (rework, part 2b)

Souls pay for growing stronger (and, after the army part of the rework, for creatures too: the same souls). The
numbers are in `src/game/stats.js`; the menus, the gear in the world and the rivals' gifts in `src/game/gear.js`.

- **Levelling**: rest at a lit shrine, then press E (B on a pad) by the fire: **Grow stronger** buys one point in a
  stat for the next level's price. Each card shows what the point gives before you buy (for example "Health 120 →
  130"). The first rest says so in one sentence (read aloud). Every stat starts at 1 and stops at 10; the level is 1
  plus every point bought (37 at most).
  - **Vigor**: +10 health a point (100 at 1, 190 at 10).
  - **Endurance**: +10 stamina a point (100 to 190).
  - **Might**: staff damage and the poise a staff blow takes off, +10% a point (a light blow 10, 11, 12 ... 19).
  - **Spirit**: +10 magic a point (100 to 190), spells +8% a point (Ember Bolt 12 to 21 at 10), and how many
    creatures you can lead: 2, 2, 3, 3, 4, 4, 5, 5, 6, 6.
- **Prices** (one table, `PRICES`): the next level costs the level plus 2 souls: 3 souls for level 2, 4 for level 3,
  ... 9 for level 8, 13 for level 12. Level 8 costs 42 souls in all, level 10 60, level 12 88.
- **Gear** (Gear, by the fire): a staff and two rings, changed only at a shrine. Each staff looks different in the
  wizard's hand.

  | Staff | What it does | Where |
  |---|---|---|
  | Wanderer's Staff | the first staff: light blow 10, 14 stamina, 5 magic back a hit | you start with it |
  | Stonehead Staff | blows take 1.2 times as long; +30% damage, +60% poise damage, +30% stamina a blow | Morrow's gift |
  | Willow Wand | blows take 0.8 times as long; 25% less damage and poise, 25% less stamina; spells +35% | Quill's gift |
  | Wellspring Staff | a hit gives 12 magic back (not 5; 24 for a riposte or backstab), 10% less damage | the way into the old scriptorium (library, off the north shore) |

  | Ring | What it does | Where |
  |---|---|---|
  | Guard Ring | the parry window 0.22 → 0.34 s (Gentle 0.32 → 0.44) | the end of the old town wall (ruins, west of the plaza) |
  | Hush Ring | foes see and hear you only 0.55 times as far | the watchtower lookout (ruins, off the ridge) |
  | Soul Ring | 50% more souls (a half left over counts towards the next) | the reed pool (library, off the south shore) |
  | Flask Ring | a flask heals 60, not 38 | the path out to the shelf's lookout (terraces, off the switchback) |
  | Breath Ring | stamina comes back 1.35 times as fast (46 → 62 a second) | the beekeeper's hut (terraces, off the middle terrace) |
  | Banner Ring | one more creature (never past 6), creatures 25% more health | the third rival's gift |

  Gear in the world lies on a stone in a pool of its own light, with a faint shaft above it; a few steps away it
  says what it is. The first piece found says how to put it on. Not every side way has something: the jetty, the
  bench, the walled garden, the quarry, the bell isle and the north field have none.
- **game.stats** (one object, recomputed when the level or the gear changes) holds what the rest of the game reads:
  `maxHp`, `maxStam`, `maxMana`, `staffMul`, `poiseMul`, `spellMul`, `manaRegenMul`, `soulMul`, `armyCap`,
  `creatureHpMul`, `atkTime`, `atkStam`, `manaHit`, `manaCrit`, `parryWin`, `noticeMul`, `flaskHeal`,
  `stamRegenMul`, `level` (and the combat counters that were kept there before). The health, stamina and magic
  bars grow with their most.
- **Save**: `stats`, `level`, `gear` (what you have), `staff` and `rings` (what you wear), `soulCarry`; old saves
  load at level 1 with the first staff.

## Combat

Closer to the souls-like games now: every action commits you for a moment, and openings are what you look for.
The numbers below are for the normal game.

- **Stamina** (100, the green bar) pays for blows, rolls, sprinting, and blocking. It comes back at 46 a second
  after a pause of about half a second (14 a second with the guard up). With none left you cannot strike or roll.
- **The staff**: a light chain of three blows (10, 11, 15 damage; 14, 14, 18 stamina; the third a wide sweep),
  each with a wind-up, the blow, and a recovery. A **heavy blow** (22 damage, 26 stamina) can be held for 0.7 s to
  charge (34 damage) and breaks poise and shields. Sprinting into a blow is a **running attack** (14), and a blow
  straight after a roll is a **roll attack** (12). A press during a blow waits its turn for 0.35 s; a roll cuts
  into a blow only in the last half of its recovery.
- **Roll** (22 stamina): through attacks for its first 0.32 s. Hold the button while moving to **sprint** (17 a second).
- **Guard** (hold): covers the front, takes 85% of a blow off, and costs stamina by the blow's weight. With no
  stamina left the guard breaks: you reel for a second. Raised just before a gold blow lands (a 0.22 s window), it
  **parries**: the foe staggers, and a light blow then is a **riposte** (45 damage; you cannot be hit meanwhile).
  Red blows, rings, and leaps cannot be parried (roll); shots can be blocked but not parried.
- **Backstab**: walk up behind a foe that has not noticed you (or has turned its back) and strike: 50 damage. Foes
  see you in front of them and hear you sprint, roll, or fight nearby; sneaking (walking slowly) is quiet.
- **Poise**: blows wear a foe's poise down (Mossling 26, Thornbulb 18, Inkwisp 16, Stonewarden 70, Morrow 70,
  Quill 55); at zero it staggers and can be riposted. It comes back after a pause. A light blow makes a small foe
  flinch; the Stonewarden shrugs light blows off and needs a heavy one.
- **Getting hit**: most hits make you flinch (and give 0.6 s of grace); hits of 20 or more knock you down (safe
  while down and getting up). A flask (1.05 s) heals 38 about 0.6 s in; a hit before that spills it.
- **Lock-on** faces the foe while you strafe round it; flick the right stick (or the mouse, or Q / Z) to switch to
  the next foe left or right. When the locked foe is beaten, the lock moves to the next one near.
- **Magic** (100, the blue bar) pays for spells (Ember Bolt and Bubble Shot 12, Flame Ring 30, Tide Wave 28). It
  does not simply refill: resting fills it, each staff blow that lands gives 5 back (10 for a riposte or backstab),
  and it trickles back at 1.2 a second. A cast has a wind-up; a hit during it stops the spell (the magic is not spent).
- **Foes** notice you, chase, and take turns: in a group only two attack at once. Run far enough and a foe goes
  home, healed. After each blow they leave an opening (a rest) to punish.
- **Feel**: a short hit-stop on every blow that lands (longer for heavy blows and ripostes), sparks, a camera shake
  on big hits, and sounds for swings, parries, guard breaks, staggers, the gold glint before a parryable blow, and
  a foe noticing you.
- **Teaching**: each new thing (attacking and lock-on, the guard, parrying, red blows, backstabs, ripostes, guard
  breaks, stamina, the shield, magic, the rivals' guard) is explained once, when it first comes up, in one sentence
  that is read aloud if read-aloud is on.

## Controls

| | Keyboard and mouse | Gamepad |
|---|---|---|
| Move | WASD or arrows | Left stick |
| Turn the view | Mouse (click to capture), Q and Z | Right stick |
| Light attack | Left mouse button or J | RB |
| Heavy attack (hold to charge) | F or K | RT |
| Guard (hold; parry by timing) | Right mouse button or L | LB |
| Spell 1 / Spell 2 | 1 / 2, or U / I | X / Y |
| Roll (tap), sprint (hold while moving) | Space | A |
| Lock on / switch target | Tab or middle mouse / flick the mouse, Q or Z | Right stick click / flick the right stick |
| Flask | H or C | D-pad down |
| Summon: tap to pick the kind, hold to call it | R | LT |
| Order: follow (double or long press: fall back) | G | D-pad up |
| Order: attack (the locked target, else the nearest) | T | D-pad right |
| Order: hold here | X | D-pad left |
| Light a shrine, rest at it; a well's or an altar's ritual | E | B |
| Call a friend | R | LT |
| Light a shrine, rest at it; by the fire: grow stronger, gear | E | B |
| Pause (graphics, Gentle mode) | Esc or P | Start |

In menus the D-pad and the left stick
move, A or Enter picks, and B or Esc goes back.

## Develop

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # dist/
```

Tests drive the game in headless Chromium (software WebGL) against a running dev server:

```sh
npx vite --port 5174 --strictPort &
npm test                         # smoke test, combat rules, the world, the roll, the models, the army, then a play-through of both gods
npm test                         # smoke test, combat rules, the world, the roll, the models, levelling and gear, Tansy, then a play-through of both gods
SHOTS_DIR=shots node tests/play.mjs   # with screenshots
SHOTS_DIR=shots node tests/models.mjs # each foe, creature, and wizard from three sides, and in its action poses
```

`tests/combat.mjs` checks the combat rules one by one on a bare field: stamina costs and the guard break, the
light chain and the heavy blow (charged, and on a shield), the input buffer and the late roll cancel, block and the
parry window, the riposte, the backstab and awareness, poise and stagger (foes and rivals), flinch, grace and
knockdown, the flask's timing, lock-on and switching, magic (what refills it, an interrupted cast), the foes' gold
and red tells, at most two attackers at once, and the leash.

`tests/rollshots.mjs` checks that no part of the wizard dips below the feet during a forward or backward
roll. `tests/models.mjs` builds each foe and creature (and checks a full army of six stays within 36000 triangles
and 192 draws), and the three wizards (you, Morrow,
and Quill), in a small studio (`tests/studio.js`) and checks each stays within a budget of triangles and
roll. `tests/models.mjs` builds each foe and friend, and the four wizards (you, Morrow,
Quill and Tansy), in a small studio (`tests/studio.js`) and checks each stays within a budget of triangles and
draw calls, so a crowd still runs on slow computers. The shape helpers the models share are in
`src/core/shapes.js`.

`tests/world.mjs` checks the connected map with a flood of where you can walk (`tests/flood.js`, the game's own
rules: walkable space, obstacles, shut doors). Each region's shrine, wells, secret and rival's door are reachable
from the hub through the hub and that region alone, with no arena crossed. It also checks the walk to each far
end, that each shortcut is shut from the hub's side and opens from the far side (and stays open after reloading),
the secrets, the camps, that the spire is sealed, old saves, and that no edge of the walkable space is flat ground
you cannot step on.

`tests/army.mjs` checks the army and the Sacrifice rules: the prices and the cap, the summon button (a tap picks,
holding calls; a hit or a roll breaks the channel), each order through its button, souls on the ground (picked up
by you and fetched by creatures), a fallen creature's souls, the wells (the ritual, a hit, moving off, the guard,
a rival's well, the magic they give back), that every well, altar and guard can be walked to, the altars for Morrow
and Quill (through their own fight code) and for the third rival (through `rivalYielded('third')`), all three seals
opening the spire and the ending, Gentle, and saving and loading all of it (and an old save).

`tests/play.mjs` uses an autopilot (`tests/bot.js`) that plays through the real input over the connected world:
first it claims the hub's well, then Hearth goes ruins, library, terraces; Tide the other way round. In each region
it lights and rests at the shrine, beats the rival (or reaches the summit), banishes the rival at their altar,
opens the shortcut from its far side and takes it home. It calls an army as souls and magic allow (two fighters, a
sturdy one, two ranged and a helper), orders it to attack in fights and to follow on the way, and walks over the
souls on the ground. It prints how
long each leg took and how often it was hit. It fights like a child with a pad: light chains, a charged heavy blow
`tests/gear.mjs` checks levelling and gear: the price table and the caps, what each stat point does (health,
stamina, a staff blow's damage and poise, magic, a spell's damage, creatures), each staff (damage, poise, stamina,
timing, magic back, spells) and ring, putting on and taking off (a staff, two ring slots, a ring moving between
hands), the gear in the world (reachable from the hub through its region with the flood, off the main ways, taken
once, says what it is), the rivals' gifts (also when Morrow and Quill yield in the duel), the shrine's menu by
keyboard and by gamepad (D-pad and stick), each staff on the wizard (triangles, draw calls, the roll above the
ground), and the save over a reload (and an old save).

`tests/rival3.mjs` checks Tansy's fight: the fog walls seal the summit (and the flood finds no way out), each
move's tell, timing and gold or red, the amber (slower walking, a shorter roll, Flame Ring melting it), the swarm
(following, stinging, swatted, going for a creature in amber), the burst on a crowd, poise, the shell and the
heavy blow that cracks it, the half-health change, the yield (hooks, save, walls, the guards gone), old saves,
fading and her reset, and Gentle mode.

`tests/play.mjs` uses an autopilot (`tests/bot.js`) that plays through the real input over the connected world:
Hearth goes ruins, library, terraces; Tide the other way round. In each region it lights and rests at the shrine,
beats the rival (or reaches the summit), opens the shortcut from its far side and takes it home. It prints how
long each leg took, how often it was hit and how often it faded, and how many tries Tansy took. It fights like a child with a pad: light chains, a charged heavy blow
for shields and guards, parries (often) or blocks on gold blows, rolls from red ones, ripostes and backstabs when
they open, and a flask when nothing is flying its way. At each rest it opens the shrine's menu and levels up with
the menu's own keys (Vigor and Might first), and puts on the staff and rings it likes best; it takes one piece of
gear off the way in each region, and keeps its souls for levels (summoning only with what is left over, or in a duel).

The code: `src/game/game.js` runs the game (shrines, souls, camera, fading); the army (creatures, summoning, orders,
souls on the ground) is in `src/game/army.js`, the wells, altars, seals and the ending in `src/game/sacrifice.js`; the map's placements are in `src/game/layout.js` and its places (shortcuts, secrets, the save's migration) in `src/game/places.js`; the player's
The code: `src/game/game.js` runs the game (shrines, souls, friends, camera, fading); levelling and gear are in `src/game/stats.js` (the numbers) and `src/game/gear.js` (the menus, the gear in the world, the gifts), with their words in `src/game/strings-gear.js`; the map's placements are in `src/game/layout.js` and its places (shortcuts, secrets, the save's migration) in `src/game/places.js`; the player's
combat (stamina, the staff, guard and parry, lock-on, spells, getting hit) is in `src/game/combat.js`, the foes
(their moves, awareness, turns, poise) in `src/game/foes.js`, and Morrow's duel and both rivals' close fighting in
`src/game/bosses.js`; Quill's spells are in `src/game/library.js`; Tansy's fight (amber, swarms, globs, the burst, the shell, the summit's
fog walls) is in `src/game/rival3.js` and her model in `src/game/rival3model.js`. The smoke test also checks the library's open way in, the water, an Inkwisp's hop, Quill copying a spell,
and Gentle mode, that lighting a shrine leaves the foes as they are while resting brings them back (the wizard
sitting by the fire until you move), and that each shrine has shelter behind and beside it, an open way in front,
and no foe's home within its waking range.

## Graphics and speed

**High** (the default): physically based materials, ACES tone mapping, fog, a sky dome, bloom at half
resolution, a vignette that flashes red when you are hit, light shafts, and grass. **Low**: no
post-processing, grass, or light shafts, fewer embers, a pixel ratio of 1, and a brighter exposure.
The game steps down to low by itself if the first seconds of play run slower than about 22 frames a
second; the pause menu switches by hand (remembered), and `?gfx=low` or `?gfx=high` forces it.

On both: the characters' parts are merged per joint (one mesh per joint and material; colours that differ
only in hue are stored in the vertices), and only their bigger parts cast shadows. No point lights (glows are emissive materials, bloom, and see-through light pools), one
1024 shadow map that follows the wizard, and the scenery merged into a few meshes.
