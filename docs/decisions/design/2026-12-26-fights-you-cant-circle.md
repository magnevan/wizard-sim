---
status: accepted
date: 2026-12-26
topic: Enemies
---
# Fights on the roads you can't win by walking in a circle

**Decision.** Three changes to the fights on the [roads through the wilds](2026-12-26-roads-dealt-from-a-story.md):

- **The heavy ones charge.** The cult's bruiser and the dead knight still strike as before up close. From a few units off they now stop, mark a straight strip on the ground that fills up, and run down it. They hit the first wizard they meet. Backing away down the line loses, and so does walking a circle at that distance; a step to the side makes them run past you, and they stand still for a moment after it. The numbers are `charge` in `sim/src/archetypes.ts`, and in the Tune panel.
- **A fight that beats the party twice brings fewer the next time**, and fewer again after each time more, down to the smallest size a game master can give it. Whoever is left also has less health each time (`TRIP.eases`, `weaker`).
- **Fights are sized for two.** On the second road fewer get up at the barricade, and later. On the fourth the first friend brings small goblins to the callers and the toll gate instead of a brute, and the archers on the slope are two for one wizard and three for two.

**Why.** Playing the first road, the user found that "everyone is kind of doing the same thing, so I just kind of walk in a circle and kite them" (2026-12-25), and is to play the roads with a friend on 2026-12-26. Reinforcements came with the [roads' stops](2026-12-26-roads-dealt-from-a-story.md); what was missing was somebody who punishes the circle itself. Two scripted wizards fell twelve times at the second road's barricade and never got past it. They play worse than people do, so they were used only to find such walls and to compare before with after.

**The cost.** One more thing to read on the ground. It is the grabber's and brute's language (a shape on the ground says where not to stand), and only two enemies use it.

**Rejected.** Everybody faster: it makes running away harder and changes nothing about what you do. Telling the player that a fight got smaller: nobody needs to know.
