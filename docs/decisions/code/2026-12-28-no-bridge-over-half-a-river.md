---
status: accepted
date: 2026-12-28
topic: Content pipeline
---
# A road goes round water that reaches it from one side only

**Context.** `tools/wilds/region-scene.mjs` laid a bridge wherever a road's line touched water. Where a road clipped the bend of a river or the edge of a pool, the bridge had water on one side and meadow on the other. All three blind map critics put it first, and the user agreed: "Obviously absurd".

**Decision.** Before the ground is shaped, a stretch of road with water within 24 u on one side only swings up to 34 u away from it, eased over 16 points at each end, and keeps 7 u of bank. Where there is no room to swing (a crossing close by, more water), it keeps its bridge.

**Why.** The road's line comes from the land's own roads, which know nothing of how the room bends streams round a village, so the two meet by chance. Moving the road is local; moving the river would change its fall and every bridge below.

**Rejected.** Drawing the bend out to the other side of the bridge: it makes the water pass, but the road still crosses a river for nothing.

**Consequences.** A land's id gives a slightly different road where this applies. In 12 lands it took away two bridges and no land failed that hadn't before.
