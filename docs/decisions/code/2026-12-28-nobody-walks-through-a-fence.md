---
status: accepted
date: 2026-12-28
topic: Content pipeline
---
# Village paths are worn where they were laid, and nobody walks through a fence

**Why.** Agents that look at pictures of the generated lands found paths in the villages that started behind a cabbage bed, slipped under a fence, or ran side by side with another. The villages' own layout had none of these. The weathering (`tools/wilds/settle.mjs`) made them: it sent everybody to every vegetable bed by the shortest way, and knew nothing of fences or of which paths had been laid.

**Decision.** In `settle.mjs`:

- A fence or wall is as hard to cross as a house's wall. A bridge's rail doesn't count, or nobody could step onto the bridge.
- What stands in a yard draws nobody but its own household, and `village.mjs` has laid their way: from the path to the door, round the house and in.
- Every laid path is trodden each year along its own line and is as easy to walk as a worn one, so nobody makes a second one beside it.
- People come to a village by the roads that pass one of its doors, not across the meadow from a road that only goes by. A house with no road at its door still has its path to the nearest one.

`village.mjs` lays a path to the barn and along the front of the field, keeps its own lanes away from the way to the water, and lets that way start from a road when the road goes most of the way there. `world/wild-plants.ts` puts no tall plant just down the screen from a path, where the camera would see it standing on the path.

**Limits.** `public/settled/trip.bin` was made before this and is left as it is. The next run of the script on that road will change its paths a little.

**Builds on** [roads look used](2026-12-28-roads-look-used.md) and [land that settles](2026-12-26-land-that-settles.md).
