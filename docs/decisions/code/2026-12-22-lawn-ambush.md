---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# The lawn ambush is its own state beside the battery's fight, and starts just off screen

**Context.** [Walk B's ambush](../../explorations/2026-12-18-walk-b-ambush.md) is the first fight in the opening's one world that isn't a place's lesson. The [encounter director](2026-12-18-encounter-director.md) had only its dev drill, and the world's one wave runner (`w.enc`) is the battery's fight there.

**Decision.**
- `sim/src/ambush.ts` holds its staging, rules and numbers (`AMBUSH`); `withAmbush(mode)` (modes.ts) adds it to a mode whose room has the marker `ambush-b`, as [the infirmary's wrapper](2026-12-21-infirmary-in-the-one-world.md) does. Its state is `w.ambush`: a phase, the ticks of the soldier's thanks and first healing, who healed him, how far he is on his way to the camp, and a tag per body. Tagged bodies don't count as the battery's (`encounter.ts` `inFight`).
- The director's drill is the same staging and rules with its own numbers.
- It starts when a wizard comes into a box round the soldier's spot a little past the screen's edge, so the party walks up on a fight that has just begun.
- The soldier starts hurt (85 %), deals half his usual damage and has 25 % more health per wizard past the first. At his full strength he beat the solo scrum of two alone, and with four wizards the scrum of five killed him before anyone could reach him.
- A goblin drawn `AMBUSH.leash` (40 u) from the soldier's spot turns back; a body of the ambush with no wizard near is removed (50 u, or 30 u for one that turned back, just off screen).
- Nobody stays downed on its ground (`Mode.sheltered`), as at the infirmary: a wizard at 0 hp gets straight up. A placeholder, until reviving is designed.

**Why.** `w.enc` turned on would start the battery's downing rules and lesson. Left alone, goblins ordered at the party would follow it into the battery's fight, and a soldier left standing would draw that fight's goblins off across the map whenever no wizard could be targeted.

**Rejected.** A script on `encounter.ts`: it runs on `w.enc`. Starting it when the party leaves the infirmary: the soldier would be dead on arrival. New scenery to break: the lilacs on the lawn's edge serve, and the map stays as it is.

**Consequences.** One ambush per world and director: another encounter that orders groups at the same time would share its groups and fired rules. The skulkers' "in view" is the director's box, which reaches 24 u to each side; the camera shows about 19 u to each side at the middle of the screen (its `viewH` of 30 u is the ground's depth, seen 46° down); from this approach they are on screen anyway.
