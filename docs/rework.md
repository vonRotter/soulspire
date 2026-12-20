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
   - **1b World** (connected map, regions, shortcuts, and layout data; on its own branch, merged after).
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
