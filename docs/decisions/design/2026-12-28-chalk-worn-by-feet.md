---
status: accepted
date: 2026-12-28
topic: Maps and content
---
# Chalk that feet have worn is cream and grey, not white

**Decision.** On the generated chalk lands that have [settled](../code/2026-12-26-land-that-settles.md), trodden ground is darker and creamier than fresh chalk, with paler dust swept over it one way. Wheels leave a pair of dark lines, which peter out where two roads meet at a sharp corner, as they do in a yard. The ground is damp round a draw-well and ashy round a fire. The turf ends in blades, and white stones with a flint here and there lie along it. No grass tufts stand out on the bare ground. Where turf has only slipped off a step, the chalk stays white.

**Why.** A chalk village's yard was one flat white blur, and wizards hardly stood out from it. Astra painted the same yard over our own picture, and the user chose to build towards that painting over keeping the pale chalk, with a before and after beside the choice.

**Left out.** The painting's turf is combed in long strokes. Ours stays short and even, since long streaks over open ground read as water (`LAND_TILES_GLSL` in `world/land-look.ts`).

**Trade-off.** Only to look at: a wizard walks through the stones. From afar the chalk lands are less white than before, so their cliffs and boulders carry more of what makes them chalk.

How: `chalkYard` and `chalkBare` in `world/yard-ground.ts`, painted by the meadow's shader from the [yards' marks](../code/2026-12-27-yards-in-the-ground-map.md); `world/turf-stones.ts` lays the stones.
