---
status: superseded
superseded-by: code/2026-12-28-ways-look-for-their-own-line
date: 2026-12-28
topic: Content pipeline
---
# A road goes round water that reaches it from one side only

**Context.** `tools/wilds/region-scene.mjs` laid a bridge wherever a road's line touched water. Where a road clipped the bend of a river or the edge of a pool, the bridge had water on one side and meadow on the other. All three blind map critics put it first, and the user agreed: "Obviously absurd".

**Decision.** Before the ground is shaped, a stretch of road with water within 24 u on one side only swings up to 34 u away from it, eased over 16 points at each end (7 at the least, where a crossing is near), keeps 7 u of bank, and comes no nearer than 12 u to another road. Where there is no room to swing, it keeps its bridge.

**Why.** The road's line comes from the land's own roads, which know nothing of how the room bends streams round a village, so the two meet by chance. Moving the road is local; moving the river would change its fall and every bridge below.

**Rejected.**
- Filling in the bank where a road only grazes the water: on `landb1009aab` it cut a stream in two.
- Drawing the bend out to the other side of the bridge: it makes the water pass, but the road still crosses a river for nothing.

**Consequences.** A land's id gives a slightly different road where this applies. It mends the bridges in the middle of a road and not most of the small ones: over 14 lands, 2 of 12 such stretches swung. Seven of the other ten lie within a few points of a crossing, often where a stream begins right at the road, and need the crossing or the stream moved (issue #1107).
