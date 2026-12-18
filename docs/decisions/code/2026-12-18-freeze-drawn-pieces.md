---
status: accepted
date: 2026-12-18
topic: 3D view
---
# Every kit piece that doesn't turn is frozen, drawn alone or not

**Context.** Profiling the opening along walks S, A and B (54 spots, the court hub left out; `frame-cost.mjs --walks`) found the same 18,000 scene nodes walked and 19,000 matrices recomputed at every spot, 10,500 of them foliage: the trees, bushes and vines that `kit-batch.ts` leaves to draw on their own (their leaf cards carry their own shadow material). Hiding foliage saved 11 to 13 ms of script time a render wherever the party stood, so most of it was the whole map's foliage, not the view's. `freeze` already stopped three's per-frame matrix update at the parked pieces (record `2026-12-16-frame-cost-by-map-size`); the pieces still drawn alone were left live although none of them moves.

**Decision.** After parking, `batchKit` freezes every other piece under the kit (the foliage, the buildings, the floors) unless a node in it is named `spin…`, then the batches' group and the kit itself, so a frame's matrix update stops at the kit. `spinKit` turns the `spin…` parts and updates their matrices itself, since the frame's update no longer reaches them. The pieces stay visible and are still walked and culled each pass; only the matrix recompute stops. Everything else that changes the kit each frame (wind, water flow, glyph pulse, overgrowth cut back) does it through uniforms, not transforms. `stats.frozen` counts the pieces frozen this way. The census's `updated` leaves out the few turning parts `spinKit` updates.

Alongside, `SurfGrid.update` (`fx/from-sim.ts`) skips a cell that is bare and already shown bare, instead of working out its four bytes: the same texture and boxes, a byte test for most of the 1.4 million floor cells each frame.

**Rejected.** Batching the foliage to stop the walk as well: it needs the leaf cards' depth material carried into the batches, a change that can show in the shadows, so it goes to the map lead with the other trade-offs.
