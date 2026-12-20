# Soulspire

A small wizard adventure for children, inspired by souls-like action games and by wizard games where
you serve a god. From the Hollow Vale, a misty hollow round a looming spire, you set out as a bean wizard into the
regions around it, in any order: the chapel ruins, where the rival wizard Morrow waits in a stone ring; the Drowned
Library, where Quill waits; and the Amber Terraces. You fight Mosslings, Thornbulbs, Inkwisps and Stonewardens with
two spells, call a creature friend to fight beside you, light shrines, open shortcuts home, and find what is hidden
off the way. Defeats are gentle: foes puff into sparkles and turn into souls; the rival
kneels and gives up. The look is dusk and fog, bonfire shrines, and old stone: moody, without skulls,
bodies, or gore. Little reading, English and Norwegian (bokmål), optional read-aloud.

It belongs to [Couch Party Island](https://vonrotter.github.io/couch/): it reads the island's bean
profiles (name, colour, read-aloud), saves per profile, and has a way back to the island.

Live build: **https://vonrotter.github.io/soulspire/** (GitHub Actions deploys `dist` on every push to
`main`; Pages must use **Settings → Pages → Source: GitHub Actions**).

## Milestone 1: one area and a boss

- **Two gods** to choose from at the start, each with two spells and a friend:
  - **Solenne, the Hearth Lantern**: Ember Bolt (fast, light damage) and Flame Ring (a burst all
    around you that throws foes back). Friend: **Cinderpup**, a quick fire dog that runs at foes.
  - **Mirrin, the Tide Bell**: Bubble Shot (slower, slows foes) and Tide Wave (a cone that pushes
    foes far back and washes away the rival's bolts). Friend: **Shellguard**, a sturdy turtle that
    keeps foes busy.
- **Souls**: each foe you beat gives a soul. A friend costs 3 souls (two friends at most). If you
  fade, your souls stay where you fell as a glowing pile: walk back to it to get them back. Fade
  again first, and that pile is gone.
- **Foes**: Mosslings lunge and sometimes strike twice; Thornbulbs spit seeds aimed ahead of you; the
  **Stonewarden** in the chapel blocks spells from the front with its shield. Hit it from the side,
  or break its guard with a big spell, and back away from its heavy swing.
- **Shrines**: the landing shrine and the ruins shrine (bonfires), each in a sheltered nook off the way (the
  landing's among boulders against the east slope, the ruins' in an old masonry corner under the gatehouse's west
  tower, with a fallen slab for a roof), and no foe close enough to wake while you sit there. An unlit shrine still
  smoulders, so you can spot it. **Lighting** one only lights it: it becomes the place you come back to if you fade
  (saved), and the foes stay as they are. **Resting** at a lit shrine is a choice of its own: the wizard sits down by
  the fire, health, magic and flasks fill, and the vale wakes again (the foes come back; the game says so the first
  time you light one). Move to get up.
- **Combat**: lock-on, a roll that dodges through attacks and costs stamina, magic that fills by
  itself, and three healing flasks (drinking takes a moment: not in the middle of a fight). Every attack glows or
  marks the ground before it lands. Hits are hard: expect to fade a few times while learning.
- **The duel**: a fog wall seals the ring. Morrow throws volleys of bolts (aimed a little ahead of
  you: roll through them), slams warning circles on the ground (step out before they fill), and
  charges along a red strip (step sideways). Morrow also sidesteps some of your bolts. At half health
  two Mosslings join and Morrow gets faster.
- **Characters**: the wizards keep the Couch bean as torso and face (the profile's colour shows there) with
  jointed arms and legs, a robe, a mantle, a belt with pouches, a cape, and a staff in the hand; Morrow has
  a tall collar, a spiked mantle, and a crescent staff. The foes have skeletons too: the Mossling swings its
  club overhead, the Thornbulb pulls back on its jointed stem and opens its sepals, the Stonewarden raises
  its maul and holds its shield across its body (knocked aside when its guard breaks). Every wind-up shows
  in the limbs as well as the glow.
- **No invisible walls**: the edges are slopes, cliffs, water and rocks you can see.
- **Gentle mode** (title screen or Pause, off by default, kept in the profile's save): foes hit 40% softer,
  every wind-up (the foes' and Morrow's) lasts 1.5 times as long, a rest fills one more flask (four), and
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
  strip (step out of it). She also throws fans of moon feathers and calls down moonlight circles. At half
  health two Inkwisps join, and she throws two fans at a time.
- Beating Quill ends the road for now (the Soulspire is still sealed).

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
  Stonewarden to a summit ring of standing stones, the arena of the rival to come, with its altar beyond. Off the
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

## Controls

| | Keyboard and mouse | Gamepad |
|---|---|---|
| Move | WASD or arrows | Left stick |
| Turn the view | Mouse (click to capture), Q and Z | Right stick |
| Spell 1 / Spell 2 | Left / right mouse button, J / K | X / Y (or the triggers) |
| Roll | Space | A |
| Lock on | Tab, F, or middle mouse | RB or right stick click |
| Call a friend | R | B |
| Flask | H or C | LB |
| Light a shrine, rest at it | E | X |
| Pause (graphics, Gentle mode) | Esc or P | Start |

## Develop

```sh
npm install
npm run dev        # http://localhost:5173
npm run build      # dist/
```

Tests drive the game in headless Chromium (software WebGL) against a running dev server:

```sh
npx vite --port 5174 --strictPort &
npm test                         # smoke test, the world, the roll, the models, then a play-through of both gods
SHOTS_DIR=shots node tests/play.mjs   # with screenshots
SHOTS_DIR=shots node tests/models.mjs # each foe, friend, and wizard from three sides, and in its action poses
```

`tests/rollshots.mjs` checks that no part of the wizard dips below the feet during a forward or backward
roll. `tests/models.mjs` builds each foe and friend, and the three wizards (you, Morrow,
and Quill), in a small studio (`tests/studio.js`) and checks each stays within a budget of triangles and
draw calls, so a crowd still runs on slow computers. The shape helpers the models share are in
`src/core/shapes.js`.

`tests/world.mjs` checks the connected map with a flood of where you can walk (`tests/flood.js`, the game's own
rules: walkable space, obstacles, shut doors). Each region's shrine, wells, secret and rival's door are reachable
from the hub through the hub and that region alone, with no arena crossed. It also checks the walk to each far
end, that each shortcut is shut from the hub's side and opens from the far side (and stays open after reloading),
the secrets, the camps, that the spire is sealed, old saves, and that no edge of the walkable space is flat ground
you cannot step on.

`tests/play.mjs` uses an autopilot (`tests/bot.js`) that plays through the real input over the connected world:
Hearth goes ruins, library, terraces; Tide the other way round. In each region it lights and rests at the shrine,
beats the rival (or reaches the summit), opens the shortcut from its far side and takes it home. It prints how
long each leg took and how often it was hit. The smoke test also checks the library's open way in, the water, an Inkwisp's hop, Quill copying a spell,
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
