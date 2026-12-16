# Soulspire

A small wizard adventure for children, inspired by souls-like action games and by wizard games where
you serve a god. You walk up the Hollow Vale, a misty valley of mossy ruins under a looming spire, as a bean wizard,
fight Mosslings, Thornbulbs, and a Stonewarden with two spells, call a creature friend to fight beside you, light shrines, and duel a rival wizard, Morrow, in
the stone ring at the end. Defeats are gentle: foes puff into sparkles and turn into souls; the rival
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
- **Shrines**: the landing shrine and the ruins shrine (bonfires). Resting fills health, magic and flasks and
  wakes the vale again (the foes come back). You come back at the last shrine you rested at.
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
- **No invisible walls**: the vale's edges are slopes and rocks you can see.
- **Gentle mode** (title screen or Pause, off by default, kept in the profile's save): foes hit 40% softer,
  every wind-up (the foes' and Morrow's) lasts 1.5 times as long, a rest fills one more flask (four), and
  fading keeps your souls with you instead of leaving them where you fell. The normal game is unchanged.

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
| Rest at a shrine | E | X |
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
npm test                         # smoke test, then a play-through of both gods
SHOTS_DIR=shots node tests/play.mjs   # with screenshots
```

`tests/play.mjs` uses an autopilot (`tests/bot.js`) that plays through the real input from the landing
stone to the rival's surrender and prints how long it took and how often it was hit.

## Graphics and speed

**High** (the default): physically based materials, ACES tone mapping, fog, a sky dome, bloom at half
resolution, a vignette that flashes red when you are hit, light shafts, and grass. **Low**: no
post-processing, grass, or light shafts, fewer embers, a pixel ratio of 1, and a brighter exposure.
The game steps down to low by itself if the first seconds of play run slower than about 22 frames a
second; the pause menu switches by hand (remembered), and `?gfx=low` or `?gfx=high` forces it.

On both: the characters' parts are merged per joint (one mesh per joint and material; colours that differ
only in hue are stored in the vertices), and only their bigger parts cast shadows. No point lights (glows are emissive materials, bloom, and see-through light pools), one
1024 shadow map that follows the wizard, and the scenery merged into a few meshes.
