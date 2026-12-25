# Soulspire

A small wizard adventure for children, inspired by souls-like action games and by wizard games where you serve a
god and lead creatures. From the Hollow Vale, a misty hollow round a looming spire, you set out as a bean wizard into
the regions around it, in any order: the chapel ruins, where the rival wizard Morrow waits in a stone ring; the
Drowned Library, where Quill waits in a reading hall; and the Amber Terraces, where Tansy waits on the summit. You
fight with a staff and two spells, call a small army of creatures with the souls you gather, claim mana wells, grow
stronger at shrines, find staffs and rings off the way, and open shortcuts home. Each rival you beat kneels at an
altar: send them away there, and one of the three seals on the spire's door breaks. With all three broken, the
Soulspire opens.

Defeats are gentle: foes puff into sparkles and leave souls; rivals kneel and give up. The look is dusk and fog,
bonfire shrines, and old stone: moody, without skulls, bodies, or gore. Little reading, English and Norwegian
(bokmål), optional read-aloud. Every new thing is explained once, when it first comes up, in one sentence.

It belongs to [Couch Party Island](https://vonrotter.github.io/couch/): it reads the island's bean
profiles (name, colour, read-aloud), saves per profile, and has a way back to the island.

Live build: **https://vonrotter.github.io/soulspire/** (GitHub Actions deploys `dist` on every push to
`main`; Pages must use **Settings → Pages → Source: GitHub Actions**).

## The game in short

- **Two gods** to choose from at the start, each with two spells and four kinds of creatures:
  - **Solenne, the Hearth Lantern**: Ember Bolt (fast, light damage) and Flame Ring (a burst all round you that
    throws foes back; it also melts Tansy's amber). Creatures: Cinderpup, Sparkmoth, Coalbear, Wickling.
  - **Mirrin, the Tide Bell**: Bubble Shot (slower, slows foes) and Tide Wave (a cone that pushes foes far back,
    washes away the rivals' bolts and Tansy's amber). Creatures: Nipper, Spoutfish, Shellguard, Dewsnail.
- **The goal**: beat the three rivals, banish each at their altar (a seal breaks), and go into the open spire: climb
  it, face who waits at the top, and decide what its light shall do. The regions can be done in any order.
- **Souls** pay for everything you grow: levels at shrines and creatures in the field. Beaten foes leave them on the
  ground. If you fade, the souls you carry (and your army's worth) stay as a glowing pile where you fell: walk back
  to it to get them back. Fade again first, and that pile is gone.
- **Shrines** (one in the hub, one in each region) are bonfires in sheltered nooks. **Lighting** one makes it the
  place you come back to (saved); the foes stay as they are. **Resting** at a lit shrine fills health, magic and
  flasks, makes your creatures whole and brings them to you, and wakes the vale again (the foes come back). By the
  fire, E (B on a pad) opens the shrine's menu: grow stronger, change gear.
- **Gentle mode** (title screen or Pause, off by default, kept in the profile's save): foes hit 40% softer, every
  wind-up (the foes' and the rivals') lasts 1.5 times as long, the parry window is longer (0.32 s instead of
  0.22 s), a rest fills one more flask (four), your creatures take 40% less, a hit costs a ritual less (0.5 s), a
  well stirs one Mossling (not two), and fading keeps your souls with you. The normal game is unchanged.

## The world

One connected map round the hub. All placement is data in `src/game/layout.js`: the walkable
shapes, shrines, foe camps, shortcuts, secrets, mana wells, altars, arenas, signs and routes. `src/game/terrain.js`
builds the ground from it.

- **Size**: about 650 x 370 m of ground. At full speed (5.4 m/s) the shortest walk from the hub's shrine to each
  region's far end (its rival's altar) takes about 70 to 80 s (ruins 72 s, library 71 s, terraces 77 s). Most of each region is open ground to roam (valleys,
  shores, plazas, terraces, a flooded quarter); the paths are one way through among several.
- **The hub**: the old landing, with its shrine, round the **Soulspire** on its crag in the middle, a wide bowl
  (about 58 m across from the crag to the rim) with old trees, broken walls and a ring of fallen standing stones.
  Stairs climb to the spire's door, shut by **three seals**, one per rival: each breaks when that rival is banished at their altar, and with all three the doors swing open. A lit waystone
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
- **Camps** stay sparse over the larger ground: 32 foes in 21 camps (12, 11 and 9 a region); some stretches (the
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
- **Seven mana wells** (one in the hub, two per region) and **three altars** (one behind each rival's arena); see below.
- **Gear** lies in six side places (two a region), each on a stone in a pool of its own light; see below.
- Each region has its own fog tint and colours, and its name shows when you enter it.
- **Old saves** (from the one-valley world) start at the hub's shrine with everything they had; souls left on the
  ground come back to you.
- **Speed**: scenery is baked into 32 m tiles and only what is near is drawn (tiles to 135 m, live things to
  115 m, grass to about 75 m ahead, foes to 75 m, less inside the library's walls).

## The practice ring

A few steps from the landing, beside the way, an old straw man (Strawley, or Halmar) stands on a post with six stones
round him (`src/game/practice.js`). Each stone shows a move in a picture: a combo of three, the guard, the roll, the
charged blow, a spell, and the parry with its riposte. The one that pulses is next; it lights when the move is **done**.
His blows use the signs and the timing of real ones (gold: guard or parry, red: roll) and take no health. When it goes
wrong he says why: too early, or too late. The six stones give 4 souls once, enough for a first creature, and what
they teach is not told again out in the vale. Nobody has to stop there.

With all six lit he spars: he gets quicker with each right answer, holds blows back from 4 in a row, and strikes twice from
9. A parry counts two; a block or a roll counts one; walking away counts nothing. One hit ends it. The best run is saved,
and the first run of 12 gives 4 souls more.

## Foes

Each kind has two to four moves (see **Combat**), and every move glows before it lands: gold can be parried, red
cannot (roll).

- **Mosslings** slam, swipe twice, and leap. **Thornbulbs** spit seeds aimed ahead of you, spray three, or lash round
  when you come close. **Inkwisps** (in the library) do not walk: they shrink into a blot, pop up a few steps away (a
  puff of light shows where) and throw a slow ink bolt. The **Stonewarden** holds its shield against bolts and quick
  staff blows from the front: go round it, or break its guard with a charged heavy blow or a big spell.
- **One foe of its own in each region**, each asking for something the others do not (`src/game/foemodels.js`):
  - the **Tollkin** (the ruins), a hooded bell-ringer, keeps behind its friends and rings its great bell: every hurt foe
    within 11 m gets back a third of its health and all its balance. Any blow stops the mallet, so get to it first, or
    send the army. Alone it throws its sound at you, or rings it in your face.
  - the **Gobbletome** (the library) is a pile of books until you stand beside it: then it bites three times, gold, gold,
    and red. Nothing locks on to the pile and no prompt gives it away, but its red ribbon stirs every few seconds; walk
    up softly and strike first, from any side, and it counts as a backstab.
  - the **Amberhorn** (the terraces), a shaggy ram, paws the ground and runs along a red strip that follows the ground.
    It aims until 0.45 s before it goes: step aside then. Into a wall, a rock, or a tree it knocks itself silly (a
    riposte). Stand at its side and it trots off for a new run-up.
- Foes notice you (sight in front, hearing when you sprint, roll or fight), chase, and take turns: in a group only
  two attack at once. Run far enough and a foe goes home, healed. They notice your creatures only close by, and go
  for the nearest one that is fighting them.
- **Camps** are sparse over the large ground (32 foes in 21 camps). Beaten foes leave **souls on the ground**: 2
  each, 3 from a Stonewarden or an Amberhorn (`FOE_SOULS` in `src/game/foes.js`).

## The great beasts

One sleeps in the emptiest ground of each region (`src/game/beasts.js`, models in `beastmodels.js`). They bother nobody:
a blow wakes one, running far away sends it back to bed, and so does a rest. Each has one idea, said in one sentence the
first time it wakes:

- the **Mossback** (the ruins), a hill that turns out to be a tortoise. The shell takes nothing, and each leg has a
  balance of its own: two legs off balance at the same time and it rolls onto its back, open to all. You take one leg,
  your creatures another; alone you run between them. A parried bite throws its chin to the ground.
- the **Wader** (the library), a heron taller than a house. Your staff reaches only its legs. Roll away from its beak and
  it sticks in the ground, with the head in reach. Hurt, it stabs two or three times in a row, and flies up and comes
  down where its shadow is.
- the **Old Digger** (the terraces), a blind mole. He finds what he hears from below; when everybody is quite still (or
  walks with the guard up) he comes up to listen. Struck too often he startles, and slams. In the second half he goes
  to where he last heard you, so you slip away first.

Nobody dies: at the end it nods, gives you something (the Moss Ring, the Beak Staff, the Digger's Ring) with souls, and
sleeps for the rest of the night. On another night they can be woken again.

## The three rivals

Each waits in an arena behind a fog wall that seals when the duel starts. Your creatures come through with you (not
those holding a place). With an army, a rival has 10% more health for each creature with you (up to six) and, from
two creatures, brings two helpers of their own (Quill one), who go for your creatures first; each rival also has ways to punish
creatures that bunch together.

**The fights are meant to be lost first, and learned.** What to do is always on the screen; doing it in time is the game:

- **A rising curve, in whatever order** (`RANK` in `src/game/bosses.js`): the rival you meet second or third has 12%
  more health, 20% more balance to break and hits 8% harder for each rival already beaten (you have grown too), rests less,
  and shows moves the first one did not: blows held back a moment, a combo that may
  end in red, the hollow ring, and, met last, a second move on the heels of the first (Morrow's charge comes back,
  Quill turns two pages of your spells, Tansy walks in behind her bees).
- **Red blows flare** 0.42 s before they land (gold: 0.26 s), also those held back: answer the flare, not the swing.
- **The hollow ring**: it bursts everywhere but in its pale middle. The one danger on the floor to stay in.
- **Swinging without looking** is answered (`COUNTER`): three quick blows in a row outside an opening, or four in one,
  bring the rival's red move; and quick blows hardly shake a rival in the middle of a blow of its own (a heavy one does).
- **The thin line under the health bar** is the rival's balance. Empty, it reels.
- **A fade says why** (`src/game/lessons.js`): what felled you and what answers it, in one sentence, from what really
  happened, once for each cause in each fight.
Beaten, a rival kneels, yields, leaves souls on the ground and a gift (a piece of gear), then goes to their altar.

- **Morrow** (the chapel ruins' stone ring): volleys of bolts aimed a little ahead of you (roll through them), slams
  that mark warning circles (step out; some fall where your creatures bunch), a charge along a red strip (step
  sideways), and a red ring round himself when two or more creatures crowd him (4.5 m, 18 to you, 24 to creatures).
  Up close: a three-blow staff combo (gold) and a crushing overhead (red), and sometimes a raised guard that quick
  blows glance off (a charged heavy blow breaks it). He sidesteps some of your bolts. At half health two Mosslings
  join and he gets faster. Leaves 10 souls and the Stonehead Staff.
- **Quill, Reader of the Moon Owl** (the Drowned Library's reading hall): she reads the **last spell you cast** and
  sends it back, her staff glowing in that spell's colour first: bolts come back as three, Flame Ring as a burst
  round her after she swoops in next to you, Tide Wave as a wave along a strip. She throws fans of moon feathers
  (every other fan at one of your creatures) and calls moonlight circles (some on your creatures' clump). Up close
  she jabs twice (gold) or beats her wings all round (red). At half health two small Inkwisps join and she throws
  two fans at a time. Leaves 12 souls and the Willow Wand.
- **Tansy, Keeper of the Amber Queen** (the Amber Terraces' summit ring, two fog walls): her lesson is the ground.
  She sets sticky **amber** on the floor: in it you (and your creatures) walk at half speed and roll a quarter
  shorter, and her bees go first for whoever stands in it. Flame Ring melts the pools round you, Tide Wave washes
  away those in front. Up close: two crook sweeps (gold) and a lantern slam all round (red, leaves amber). Pressed
  hard, she **hardens in a shell of amber**: light staff blows bounce off for 6 s (spells and creatures get through);
  a charged heavy blow or a parry cracks it. From afar: amber globs lobbed where you stand and round your creatures
  (unblockable, step out), a **swarm** that follows its target (swat it, block it, or roll; it stings every creature
  round the one it reaches), and a **honey burst** on where most of you stand together (spread out). At half health
  the hive wakes: four lasting pools, more globs, two swarms, a second burst on you. Leaves 14 souls and the Banner
  Ring.

## Inside the Soulspire

With the three seals broken you walk in at the door (a second of white light) and climb: three halls, each behind a
seal you broke and each with an **echo** of the rival who held it, joined by a stair that winds round the outside of the
tower with the vale below you. A hall solved stays solved.

- **The echo hall** (Morrow): a duel with the staff alone. Creatures cannot touch an echo, and your blows hardly bite
  (a third) until it is off balance: parry the gold, step off the red, wear its poise down.
- **The amber hall** (Tansy): two scales must be down at once for 6.5 s: creatures on **hold** on one, you on the
  other, fighting off lamplings from it, while amber drips from the ceiling (a red circle 1.35 s ahead; never on the
  scales). With no creature and too few souls, the spring by the door gives enough for one.
- **The gallery** (Quill): no fight. A fire (lit as you come in: a fade above it brings you back here), three windows
  over the regions you crossed, and what happened to the keeper of the lamp.

**Alma, the Lampkeeper**, waits at the top. She lit the lamp so that lost souls could find the way home; she grew lonely
and kept them, and her three pupils sealed the door to guard her light. She is not evil: you show her she can let go.
Her fight (`KEEPER`, `ACTS`, `LAMP`, `HELP` in `src/game/keeper.js`; 1090 health, 6% more a creature) needs both the
staff and the army. A creature's blow counts 35% (70% while she is off balance), and only the staff ends a part:

1. **The keeper** (to 68%): gold sweeps that may end in a gold or a red blow, a red burst all round (sometimes held
   back), then she glides out of reach and works from afar: lights in two waves, a red beam that may come twice, or a
   hollow ring. A parry takes about half her balance, so it takes two in a row, or one and some blows, to make her reel;
   and she gets up from it with a red burst. Drink in front of her and she comes for you.
2. **The lamp**: she rises out of reach, fed by three small lamps. Whoever stands in a lamp's ring 1.9 s puts it out
   for 6 s (about 9 s while a creature keeps watch at a dark lamp), and it stays dark while they stay: creatures on **hold** at one, you at the others. Red light falls on
   creatures that stand together (2.3 s ahead: **fall back**), on you, or as a hollow ring round you, and between them she sends lights at whoever walks from lamp to lamp; lamplings run to light the lamps
   (**attack**). All three dark: she falls, open to everyone for 7 s. Twice.
3. **The ring of light** (from 36%): it closes round you and her, creatures outside, where they stop lamplings from
   bringing her light. Her combos are longer and quicker, and a great hollow ring may close round *her*: run in to her. Off balance, she drops the ring for 5.5 s and everyone can reach her.

Two souls slip free each time she loses her balance or a lamp goes out, so an army that fell can be called again.
Gentle: with a creature on watch lamps stay dark 13 s (6.4 s without), she lies 9 s, and at most two lamplings at once.

**The ending**: the lamp is yours, and you choose. *Let the souls go home*: the lamp goes out and a clear golden morning
comes, with flowers along the ways. *Turn the lamp outwards*: a clear starry night, the spire's light turning over
the vale, lanterns lit along every way. The fog lifts either way, Alma sits by the spire's stair, and you walk on with
your creatures. The choice is kept, and at the great lamp you may choose again.

## Another night

Once the lamp's choice is made, Alma (or the title screen) offers to tell the story again (`src/game/night.js`). You keep
your level, gear, and flasks, and may choose the other god; the vale starts over, but it knows you now:

- **Foes** count as two rivals beaten from the start (`NIGHT.tough`), and other foes stand in 11 of the camps
  (`CAMP_SWAP`): a book pile in the orchard, an Amberhorn on the library's shore. No more of them than before.
- **All three rivals** have every move from the first one you meet, 22% more health and 14% harder blows a night; Alma
  too. They remember you.
- **Seen through**, it gives a golden band on the hat, with a star for each night. It grows until the fourth night.

Measured with the players of `tests/profiles.js` (level 15, an army of four; 8 fights each): someone who knows the fights
won 4 of 8 against Morrow, 2 against Quill, 4 against Tansy, and 3 against Alma; someone who only presses the buttons
won none of 24 against the three rivals.

## The army

Up to six creatures, called with souls and magic (`src/game/army.js`). How many you can lead comes from Spirit (2 at
Spirit 1, then 2, 3, 3, 4, 4, 5, 5, 6, 6) and the Banner Ring (one more, never past six).

| Role | Hearth Lantern | Tide Bell | Price | What it does |
|---|---|---|---|---|
| Fighter | **Cinderpup** (40 health) | **Nipper**, a crab (46) | 2 souls, 20 magic | runs in and bites: wind-up 0.3 s, 5–6 damage, 7 poise |
| Ranged | **Sparkmoth** (24) | **Spoutfish**, in a bubble (26, slowing bubbles) | 3 souls, 25 magic | keeps 7 m off and shoots (11–12 m) |
| Sturdy | **Coalbear** (120) | **Shellguard** (130) | 4 souls, 35 magic | slow; foes within 7 m go for it; heavy blows (16–18 poise), not knocked out of them |
| Helper | **Wickling**, a candle (30) | **Dewsnail** (34) | 3 souls, 30 magic | heals: every 3 s, 10 to a creature or 4 to you, within 7 m |

- **Prices** are in one table (`ARMY_COST`). Magic is the same pool your spells use. The Banner Ring gives creatures
  25% more health (from the next rest for those already with you).
- **Summoning**: a tap of the summon button picks the kind (shown in the HUD with its price); holding it calls one
  after a short channel (0.3 s, then 1 s; you slow down). A hit or a roll breaks the channel and nothing is spent.
- **Orders** (one button each): **follow** (they fight what comes at you within 10 m, and leave sleeping camps be),
  **attack** (your locked target, else the nearest foe within 22 m), **hold here** (they stay and fight within 7 m of
  the spot), **fall back** (a double or long press of follow: close behind you, no fighting). The HUD shows the order
  and a small health bar for each creature. Creatures fight by the same rules as you (the foes' poise and stagger),
  keep out of your way, and one left far behind (a ladder, a fall) catches up.
- **Souls**: creatures that follow you fetch souls lying near them. A fallen creature leaves its price on the
  ground (not more with the Soul Ring). Fading, your army is gone (its worth goes into the pile).

## Mana wells and altars

- **Mana wells** (seven): stand in one and press use; kneel 3.5 s while the foes about notice you and two Mosslings
  stir. A hit stops the ritual and costs it 1.5 s; moving off starts it over; a raised guard only pauses it. A held
  well glows in your colour (◉ in the HUD) and gives 0.8 magic a second back on top of the 1.2 trickle. Three wells
  start held by a rival (in the ruins' quarry, the library's scriptorium, the terraces' falls; their colour, a small
  guard) and can be taken the same way.
- **Altars**: a rival who yields goes to their altar and kneels there. Bring a creature (within 10 m of the altar)
  and hold the ritual 8 s while two waves of the rival's guards come; the creature is given up (it turns into light,
  no souls), the rival is banished, and one seal on the spire's door breaks. With all three broken the door swings
  open and the climb begins (see Inside the Soulspire).

Each wave of an altar's guards comes once, until the vale wakes again: you can get up, beat them, and finish in peace.
Guards that cannot walk (spitters) come up within reach of you. If your last creature at the altar falls, getting up to
call another costs none of the ritual's progress; walking off costs all of it.

## Levelling and gear

Souls pay for levels and for creatures alike: one purse, two ways to grow (the numbers in `src/game/stats.js`; the
menus, the gear in the world and the rivals' gifts in `src/game/gear.js`).

- **Levelling**: rest at a lit shrine, then press E (B) by the fire: **Grow stronger** buys one point in a stat for
  the next level's price. Each card shows what the point gives before you buy. Every stat starts at 1 and stops at
  10; the level is 1 plus every point bought.
  - **Vigor**: +10 health a point (100 at 1, 190 at 10).
  - **Endurance**: +10 stamina a point (100 to 190).
  - **Might**: staff damage and the poise a staff blow takes off, +10% a point (a light blow 10, 11, 12 ... 19).
  - **Spirit**: +10 magic a point (100 to 190), spells +8% a point, and how many creatures you can lead.
- **Prices** (`PRICES`): the next level costs the level plus 2 souls (3 for level 2 ... 13 for level 12). Level 8
  costs 42 souls in all, level 10 63, level 12 88.
- **How the souls go** (the autopilot, which mixes both, over a whole game): about 100 to 125 souls picked up (the
  three rivals give 36 of them); about 60 to 90 spent on levels (level 10 to 12) and about 60 on creatures (some of
  it the same souls coming back from fallen creatures), with an army of 2 to 4 as each duel begins.
- **Gear** (Gear, by the fire): a staff and two rings, changed only at a shrine. Each staff looks different in the
  wizard's hand.

  | Staff | What it does | Where |
  |---|---|---|
  | Wanderer's Staff | the first staff: light blow 10, 14 stamina, 5 magic back a hit | you start with it |
  | Stonehead Staff | blows take 1.2 times as long; +30% damage, +60% poise damage, +30% stamina a blow | Morrow's gift |
  | Willow Wand | blows take 0.8 times as long; 25% less damage and poise, 25% less stamina; spells +35% | Quill's gift |
  | Wellspring Staff | a hit gives 12 magic back (not 5; 24 for a riposte or backstab), 10% less damage | the way into the old scriptorium (library, off the north shore) |
  | Beak Staff | reaches 1.1 m farther, 10% less damage | the Wader's gift |

  | Ring | What it does | Where |
  |---|---|---|
  | Guard Ring | the parry window 0.22 → 0.34 s (Gentle 0.32 → 0.44) | the end of the old town wall (ruins, west of the plaza) |
  | Hush Ring | foes see and hear you only 0.55 times as far | the watchtower lookout (ruins, off the ridge) |
  | Soul Ring | 50% more souls from foes (a half left over counts towards the next) | the reed pool (library, off the south shore) |
  | Flask Ring | a flask heals 60, not 38 | the path out to the shelf's lookout (terraces, off the switchback) |
  | Breath Ring | stamina comes back 1.35 times as fast (46 → 62 a second) | the beekeeper's hut (terraces, off the middle terrace) |
  | Banner Ring | one more creature (never past 6), creatures 25% more health | Tansy's gift |
  | Moss Ring | unhurt for 5 s, 2.5 health a second grows back, up to half | the Mossback's gift |
  | Digger's Ring | a roll ends in a thump: 16 poise from foes within 2 m | the Old Digger's gift |

- **game.stats** (one object, recomputed when the level or the gear changes) holds what the rest of the game reads:
  `maxHp`, `maxStam`, `maxMana`, `staffMul`, `poiseMul`, `spellMul`, `manaRegenMul`, `soulMul`, `armyCap`,
  `creatureHpMul`, `atkTime`, `atkStam`, `manaHit`, `manaCrit`, `parryWin`, `noticeMul`, `flaskHeal`,
  `stamRegenMul`, `reach`, `mend`, `thump`, `level` (and the combat counters the tests read). The bars grow with their most.

## Combat

Close to the souls-like games: every action commits you for a moment, and openings are what you look for.
The numbers below are for the normal game.

- **Stamina** (100 at Endurance 1, the green bar) pays for blows, rolls, sprinting, and blocking. It comes back at 46 a second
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
  Quill 55, Tansy 60); at zero it staggers and can be riposted. It comes back after a pause. A light blow makes a small foe
  flinch; the Stonewarden shrugs light blows off and needs a heavy one.
- **Getting hit**: most hits make you flinch (and give 0.6 s of grace); hits of 20 or more knock you down (safe
  while down and getting up). A flask (1.05 s) heals 38 about 0.6 s in; a hit before that spills it.
- **Lock-on** faces the foe while you strafe round it; flick the right stick (or the mouse, or Q / Z) to switch to
  the next foe left or right. When the locked foe is beaten, the lock moves to the next one near.
- **Magic** (100 at Spirit 1, the blue bar) pays for spells (Ember Bolt and Bubble Shot 12, Flame Ring 30, Tide Wave 28). It
  does not simply refill: resting fills it, each staff blow that lands gives 5 back (10 for a riposte or backstab),
  and it trickles back at 1.2 a second (0.8 more for each well you hold). A cast has a wind-up; a hit during it stops the spell (the magic is not spent).
- **Foes** notice you, chase, and take turns: in a group only two attack at once, and the second one comes round to your
  side. They harden with each rival you have beaten (25% more health, 35% more poise, 12% more damage: `TOUGH`). Run far enough and a foe goes
  home, healed. After each blow they leave an opening (a rest) to punish.
- **Feel**: a short hit-stop on every blow that lands (longer for heavy blows and ripostes), sparks, a camera shake
  on big hits, and sounds for swings, parries, guard breaks, staggers, the gold glint before a parryable blow, and
  a foe noticing you.
- **Teaching**: each new thing (attacking and lock-on, the guard, parrying, red blows, backstabs, ripostes, guard
  breaks, stamina, the shield, magic, the rivals' guard, summoning, orders, souls on the ground, wells, altars,
  levelling, gear, amber) is explained once, when it first comes up, in one sentence
  that is read aloud if read-aloud is on.

## Sound

All of it is made in code, written for this game; there are no sound files. **Everything you hear goes with something
you can see**, so the game can be played without sound.

- **Talking** (`src/core/talk.js`): Morrow, Quill, Tansy, Alma, and the tower's echoes each have a wordless voice made from
  the line itself: vowels move the mouth, s and t are breath, a question rises. It is heard when nobody reads aloud.
  **Read aloud** (`src/core/voice.js`) speaks only with a voice made for the game's language: on a device without a
  Norwegian voice the browser would read Norwegian with an English one. The menu says when there is none.
- **Music** (`src/core/music.js`): one tune runs through the game, Alma's. The hub and the tower play bits of it long
  before you meet her, her fight is a waltz in minor on it, and both endings bring it home in major.
  - *Places* (the hub, ruins, library, terraces, the tower, its crown): a few bars, then a quarter to half a minute of
    wind, water and birds. Which tune, which instrument, alone or answered: never the same twice running.
  - *Fights* (Morrow, Quill, Tansy, Alma, and Morrow's echo): a theme each, in phrases whose order changes. It follows
    the fight's part: more instruments and a little faster at half health; Alma's second part is a slow music box
    over a choir, without drums.
  - It steps back by a fire, in menus, when someone speaks, and when foes are after you in the vale.
- **The air of each place** (`AIRS` in `src/core/audio.js`): wind that rises and falls, water, and now and then a bird,
  an owl, a drip, a frog, crickets, a creak.
- **What the sounds tell you**: a foe's sounds come from its side of the picture, fainter farther off and duller behind you. A
  gold tell is two bright notes going up, and rings as it flashes; a red one is a low growl going down, and knocks twice
  as it flares. A ring on the floor hums, a hollow ring sings. Footsteps go by the ground (grass, stone, wood, water, amber); a
  Stonewarden's are heavy. Each creature and foe has a voice. Fires, wells that are not yours, altars that wait and
  the souls you left behind can be found by ear.
- **The controller shakes** briefly for a hit, a block, a parry, a heavy blow that lands, and a rival that reels (where
  the controller and the browser can).
- **Sound** in the title and pause menus: music, effects, and wind and water each have a volume (left and right), all
  sound can be switched off, and so can the shaking. Kept in the browser (`soulspire.sound`), not in the save.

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
| Use: light a shrine, rest; by the fire, the shrine's menu; take gear; a lever; a well's or an altar's ritual; the spire's door | E | B |
| Pause (graphics, Gentle mode) | Esc or P | Start |

In menus (the shrine's menu too) the D-pad, the left stick or the arrows and WASD move, A, E, Enter or Space picks,
and B or Esc goes back. While a menu is open the game stands still, so the D-pad's orders and the summon button do
nothing there.

## Save

One save per Couch profile (`soulspire.v1`): the god, souls, shrines lit, rivals beaten, shortcuts and secrets,
the souls pile, levels (`stats`, `level`), gear (`gear`, `staff`, `rings`, `soulCarry`), the army (`army`, `pick`,
`order`), souls still on the ground (`loose`), wells (`wells`), altars and seals (`altars`, `seals`), the tower (`spire`:
halls solved, whom you met, whether the last fight is won, the light chosen), and whether the game was finished
(`ended`). A save that had ended before the tower could be climbed keeps the old vale and may climb it. Old saves load with defaults for what they lack (level 1, the first staff, no army,
the wells as they start; a rival already beaten waits at their altar).

## Develop

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # dist/
```

Tests drive the game in headless Chromium (software WebGL) against a running dev server:

```sh
npx vite --port 5174 --strictPort &
npm test                         # everything below, one after another (about half an hour)
node tests/play.mjs hearth       # one god alone (hearth or tide)
SHOTS_DIR=shots node tests/play.mjs   # with screenshots
SHOTS_DIR=shots node tests/models.mjs # each foe, creature, and wizard from three sides, and in its action poses
```

- `tests/smoke.mjs`: the menus, both gods' spells, summoning at level 1, fading and the souls pile, the library's
  open way in, the water, an Inkwisp's hop, Quill copying a spell, Gentle mode, lighting versus resting, and that
  each shrine has shelter behind and beside it, an open way in front, and no foe's home within its waking range.
- `tests/combat.mjs`: the combat rules one by one on a bare field: stamina and the guard break, the light chain and
  the heavy blow (charged, and on a shield), the input buffer and the late roll cancel, block and the parry window,
  the riposte, the backstab and awareness, poise and stagger, flinch, grace and knockdown, the flask, lock-on, magic,
  the foes' gold and red tells, at most two attackers, and the leash.
- `tests/world.mjs`: the connected map with a flood of where you can walk (`tests/flood.js`): each region's shrine,
  wells, secret and rival's door reachable from the hub through the hub and that region alone; the walks; the
  shortcuts (shut from the hub's side, opened from the far side, kept); secrets, camps, the sealed spire, old saves,
  and no flat edge you cannot step on.
- `tests/practice.mjs`: the practice ring with real button presses: each move lights its stone only when it is done
  right, wrong ones say what was wrong, nothing hurts, sparring gets quicker, and it keeps out of the rest of the game.
- `tests/rollshots.mjs`: no part of the wizard dips below the feet during a roll.
- `tests/models.mjs`: each foe, creature and the five wizards in a small studio (`tests/studio.js`), each within a
  budget of triangles and draw calls; a full army of six within 36000 triangles and 192 draws.
- `tests/army.mjs`: the prices and the cap (Spirit, the Banner Ring and creature health), the summon button and the
  channel a hit or a roll breaks, each order through its button, souls on the ground (picked up by you and fetched by
  creatures; the Soul Ring counts them once), a fallen creature's price, the wells (the ritual, a hit, moving off,
  the guard, a rival's well, the magic they give back), every well, altar and guard reachable, Tansy's duel with an
  army (creatures come in, her health, her helpers, amber slowing them, her well), the altars of all three rivals,
  the seals, in and out at the spire's door, Gentle, and saving and loading all of it (and an old save).
- `tests/gear.mjs`: the price table and caps, what each stat point does, each staff and ring, putting gear on and
  off, the gear in the world, the rivals' gifts, the shrine's menu by keyboard and by gamepad, each staff on the
  wizard, and the save over a reload (and an old save).
- `tests/rival3.mjs`: Tansy's fight: the fog walls, each move's tell and timing, the amber, the swarm, the burst,
  poise, the shell, the half-health change, the yield (hooks, save, walls, the guards gone), fading and her reset,
  and Gentle mode.
- `tests/spire.mjs`: the first look of a new game; the spire's door; the tower's floors (all their ground hangs
  together, no drops, every edge drawn, running and rolling at the edges); each hall; the fire and fading; each of
  Alma's moves (glow, time, what stops it) and each part of her fight; that neither an army alone, nor standing back,
  nor a wizard without creatures wins; calling creatures again in the fight; Gentle; both endings, before and after loading; old saves; what the
  island is told.
- `tests/challenge.mjs`: how hard the rival fights and Alma are for people. Players with human limits (`tests/profiles.js`:
  reaction time, tells missed or misread, panic, one blow too many, orders used or not, and learning from try to try)
  fight each of them many times: someone who only presses the buttons, a first-time player, and one who knows the fight.
  The values are assumptions, written down there with their reasons. Without arguments a short check; `table` prints the
  whole table (over an hour), `run` and `campaign` one line of it. `tests/camps.mjs` does the same for groups of
  ordinary foes (a table only).
- `tests/camera.mjs`: the view at 48 awkward spots (by rocks, columns, cliffs, and the tower's walls), turned all the way round
  and walked past: he is never hidden, the view is never under the ground, never jumps, and seldom swings by itself.
- `tests/grass.mjs`: where grass grows (never on a road, a floor, an arena, a cliff, or in a rock), that it bends for the
  wizard and his creatures, and what it costs.
- `tests/voice.mjs`: read-aloud with different voices on the device (never an English one for Norwegian), the menu's line,
  and that characters talk in their own voices when nobody reads.
- `tests/sound.mjs`: the sound, rendered offline and measured: levels, that notes belong to their scale, that tells sound
  different, that sounds come from the side the picture shows, that nothing piles up in ten minutes, what plays
  where, the Sound page, the shaking and the cost. `node tests/sound.mjs wav <dir>` writes everything as WAV files to listen to.
- `tests/play.mjs`: an autopilot (`tests/bot.js`) plays the whole game for both gods through the real input: it
  claims the hub's well, then (Hearth: ruins, library, terraces; Tide the other way round) lights and rests at each
  region's shrine, takes a piece of gear, beats the rival, banishes them at their altar, opens the shortcut from its
  far side and takes it home, and at the end climbs the spire, wins the fight at the top,
  chooses the light and walks out into the vale. It fights like a child with a pad (light
  chains, charged heavy blows for shields and guards, parries or blocks on gold blows, rolls from red ones,
  ripostes and backstabs, a flask when nothing is flying its way), levels up at each rest through the shrine's
  menu, wears the gear it likes best, calls an army (two fighters, a sturdy one, two ranged and a helper, as the cap
  allows; outside a duel, once it leads two, only from what is left after the next level's price), orders it to
  attack in fights and follow on the way, and walks over souls on the ground. It prints each leg's time, hits and
  fades, the souls collected and where they went, the level, and the army as each duel began.

## Code

`src/game/grass.js` is the grass and flowers round the view (blades moved by the graphics card, thinner when the computer falls behind).
`src/game/camera.js` is the view behind the wizard: it feels its way back through the scenery that is really drawn
(`src/core/trace.js`), glides in before a wall instead of jumping, and lets what stands between open up round him.
`src/game/game.js` runs the game (shrines, souls, camera, fading, the save) and mixes in the rest:
`src/game/combat.js` (the wizard: stamina, staff, guard and parry, lock-on, spells, getting hit), `src/game/foes.js`
(the foes' moves, awareness, turns, poise, souls), `src/game/bosses.js` (Morrow's duel and the rivals' close
fighting, `RANK` and `COUNTER`), `src/game/lessons.js` (what a fade says), `src/game/library.js` (the library and Quill), `src/game/rival3.js` and `src/game/rival3model.js`
(Tansy), `src/game/army.js` (creatures, summoning, orders, souls on the ground), `src/game/sacrifice.js` (wells,
altars, seals), `src/game/towermap.js`, `src/game/tower.js` and `src/game/spire.js` (the tower: where, how it looks, the
climb), `src/game/keeper.js` and `src/game/keepermodel.js` (Alma), `src/game/ending.js` (the choice and the changed vale;
words in `src/game/strings-spire.js`), `src/game/island.js` (what Couch Party Island hears of), `src/game/stats.js` and `src/game/gear.js` (levelling and gear; words in
`src/game/strings-gear.js`), `src/game/places.js` (shortcuts, secrets, the save's migration), `src/game/soundscape.js` (what
you hear where, the Sound page; `src/core/audio.js` plays it, `src/core/music.js` has the pieces and `src/core/instruments.js` the
instruments). The map's placements
are in `src/game/layout.js`; the models in `src/game/models.js` and `src/core/bean.js`; words in
`src/game/strings.js`.

## Graphics and speed

**High** (the default): physically based materials, ACES tone mapping, fog, a sky dome, bloom at half
resolution, a vignette that flashes red when you are hit, light shafts, and grass. **Low**: no
post-processing or light shafts, a thin ring of grass near the wizard, fewer embers, a pixel ratio of 1, and a brighter exposure.
The game steps down to low by itself if the first seconds of play run slower than about 22 frames a
second; the pause menu switches by hand (remembered), and `?gfx=low` or `?gfx=high` forces it.

On both: the characters' parts are merged per joint (one mesh per joint and material; colours that differ
only in hue are stored in the vertices), and only their bigger parts cast shadows. No point lights (glows are emissive materials, bloom, and see-through light pools), one
1024 shadow map that follows the wizard, and the scenery merged into a few meshes.
