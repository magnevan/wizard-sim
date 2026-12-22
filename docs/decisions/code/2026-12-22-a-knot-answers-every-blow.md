---
status: accepted
date: 2026-12-22
topic: 3D view
---
# Pink flowers mark what a blade can cut, and a knot loses a loop at every blow

**Context.** A cold player hit vines at the infirmary's well and the thorns on the ramp and saw nothing change ([#501](https://github.com/magnevan/wizard-sim/issues/501)). A knot was only a spot on a vine like the others; its vines drew back a third at a time, slowly, from the far tip; and a clump of thorns stood as good as whole until its last knot went.

**Decision.**
- *One look for "cut me".* Every knot, at the well, on the tent lines and in the road's thorn clumps, is drawn as thick green cane in loops with big pink flowers (`Vine.live`, `knotVines` in `client/src/world/overgrowth.ts`). No other vine has either. The loose runners nothing cuts stay brown and bare.
- *Every blow answers at once.* `client/src/view3d/vine-knots.ts` watches what is left of each knot (`wellKnots`, `lineKnots`, `roadKnots` in the sim). When it drops, the knot and what it holds up are thrown aside and shake (`shakeOvergrowth`), leaves, petals, splinters and lengths of cane fly (`cuttings.ts`), and one of its three loops is gone in a fifth of a second. The last leaves dry stumps with no leaf on them.
- *Each knot is an overgrowth group of its own*, in one mesh for the well's and one a clump, so 28 knots cost two draw calls more than before, and two while anything flies. `OVER_MAX` went from 32 to 48. A lag below 0 in the vine shader makes a loop go whole at its own blow (`OVER_STAND`).
- The small runners round the well's foot go with the first knot: a cut arm with flowers left beside it looked uncut.

**Rejected.** Watching the sim's hit events: a rollback plays them again, and a drop in what is left is all it takes to know.
