# Soulspire

A small wizard adventure for children, inspired by souls-like action games and by wizard games where
you serve a god. You walk up the Hollow Vale as a bean wizard, fight Mosslings and Thornbulbs with two
spells, call a creature friend to fight beside you, light shrines, and duel a rival wizard, Morrow, in
the stone ring at the end. Defeats are gentle: foes puff into sparkles and turn into souls; the rival
kneels and gives up. Little reading, English and Norwegian (bokmål), optional read-aloud.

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
- **Shrines**: the landing shrine and the ruins shrine. Resting fills health, magic and flasks and
  wakes the vale again (the foes come back). You come back at the last shrine you rested at.
- **Combat**: lock-on, a roll that dodges through attacks and costs stamina, magic that fills by
  itself, and three healing flasks. Every attack glows before it lands.
- **The duel**: Morrow throws volleys of bolts (aimed a little ahead of you: roll through them) and
  slams warning circles on the ground (step out before they fill). At half health two Mosslings join.
- **No invisible walls**: the vale's edges are slopes and rocks you can see.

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
| Pause | Esc or P | Start |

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

## Speed

Made for slow computers too: no point lights (glows are see-through spheres), one 1024 shadow map
that follows the wizard, a pixel ratio of at most 1.5, and the scenery merged into a few meshes.
