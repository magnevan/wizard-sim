---
status: accepted
date: 2026-12-24
topic: The opening and the battery
---
# A new power is named the moment its light sets out, and its name stays

**Context.** The box that names a new power waited until the light had landed, and never came at all for whoever had cast it by then. Two runs in a row of [the cold playtest](../../explorations/2026-12-24-cold-playtest-whole-opening.md) missed it for Earth and Arcane: "Gaining a power falls flat" ([#828](https://github.com/magnevan/wizard-sim/issues/828)). The choices are the builder's, from the opening lead's brief; the user can turn them round.

**Decision.** "You've learned to call Earth" comes on the screen as the light sets out, and stays 2.5 s whatever you do. The line with its keys comes under it once the light has landed, and goes as soon as somebody has cast it, as before. It is the same for Fire, Water, Cold, Lightning, Earth and Arcane, and no word is new. The box, and every prompt like it, is drawn in the same painted frame, lettering and key caps as the bar below it; before, it was pixel letters on a flat black panel. It is a little taller than before, so it turns to glass while somebody who is speaking stands behind it. A friend who is somewhere else sees the name too, because they get the power as well.

**Why.** Gaining a power is the reward for the whole stop. Whoever is quick enough to use it at once deserves the reward most, and they were the ones who never saw it.

**Trade-offs.** For Fire the name takes the place of the hint to heal yourself for about a second.

**Rejected.** The keys at once as well: they ask for a cast you can't make until the light has landed. Bigger words, or more of them: the light is the show.

**State.** `client/src/gained.ts` holds the two times, for every power; `client/src/prompt-panel.ts` draws the box.

**Record.** [The opening thread](../../threads/opening.md).
