---
status: accepted
date: 2026-12-31
topic: Spell grammar and elements
fights: [spells]
---
# A cast goes where you pointed when you let the button go

**Decision.** A spell keeps the aim it had when its button was let go (or pressed, for a cast that goes on the press), through its wind-up and through any wait behind another cast. Turn away at once and it still goes there, and your wizard faces that way until it is off.

- **At the same spot.** It is the spot on the ground that is kept, so a few steps in between don't make it miss. A cast on yourself, or at a spot you have all but walked onto (`SHAPES.selfBurst`), keeps its direction instead, so it never flips round behind you. So does Shield's curved wall, which stands round you.
- **Whom you warded is whom you pressed on.** A ward, an aura or a dispel for a friend is theirs however far they walk before it goes off.
- **What you hold still follows the cursor:** beams, sprays, streams, arcs and a charging rock, until you let go.
- **The mouse's own moment counts.** The cursor is read where it was as the button went up, not where it is when the next tick looks.
- **A held rock's mark stops where the rock stops.** It was worked out along a thin line, while the rock is wide enough to catch a corner beside it.

**Why.** The user, after playing: "Sometimes my targeting receticle would go further than the spell actually would land, causing me to miss" and "Sometimes if i turned quickly after launching a spell, it would go in the wrong direction". The aim was read as the wind-up ended, 0.11 s after the click for one rune and 0.03 s more for each further one, and later still behind another cast. A burst's reach goes by how far off you point, so a cursor that came closer in that time also made it shorter than its mark: one Fire rune drawn at 8.1 u reached 5.3.

**Measured.** 250 rocks thrown past the walls of the `trip4` road: 29 stopped 0.8 u or more short of their mark before, none now.

In the oath's king fight a scripted wizard alone with Fire now needs 45 s on average where it needed 51 (16 seeds), because its slowest runs are gone; with Lightning and Water, which are held, it still takes 74. So the test that no answer to the doors is much slower than Fire allows 1.75 times instead of 1.6. In waves of goblins two scripted wizards clear 4.7 in five minutes instead of 5.15 (40 runs each): they used to follow their target through the wind-up, tick by tick, which no hand does. At the wilds camp four scripted wizards win 31 of 36 fights, 33 before.

**Trade-off.** You can no longer correct a shot during its wind-up. The mark shows where most casts go before you let go, and a beam or a charged rock is still steered while held.

**Rejected.** A shorter wind-up: it makes the miss rarer, not gone, and every cast animation is timed to it. Keeping only the direction: a placed spell and a rock beside you would still slip by as far as you walk.

**Not covered.** Weapon blows still land where you point at contact. Under the Stillness, a button let go in a step that stands still is aimed by the next step that runs ([#1309](https://github.com/magnevan/wizard-sim/issues/1309)). The Echo perk's repeats go along your aim as they go off, as its text says.

**Record.** `lockAim` and `asAimed` in `game/packages/sim/src/cast.ts`, `heldSplash` in `effects.ts` and `stopAlong` in `walls.ts`, `clicked` in `game/packages/client/src/input.ts`; tests in `game/packages/sim/test/cast-aim.test.ts`.
