---
status: accepted
date: 2026-12-22
topic: Runes and economy
---
# The opening starts with one Sigil, and the well gives one Life

**Decision.** On the campaign's route you hold one Binding (one blade), and the infirmary's well gives a pool of one Life. Free play, Survive and the Sanctum keep what they had. Numbers: `CAMPAIGN` in `game/packages/sim/src/config.ts`. The infirmary is being planned again around one Life.

**Why.** Magne, F9 pins p27 and p28: "We start with 3 sigil, but for this stage of the game 1 is probably the right amount" and "we start with 2 heal instead of 1".

**Consequences.** A wizard holding the plain blade can't swap straight to a Fire blade after the battery's infusion: the blade is dismissed first (Sigil twice) and the Binding takes `CASTING.bindCooldown` to come back.

**Record.** Issue [#567](https://github.com/magnevan/wizard-sim/issues/567).
