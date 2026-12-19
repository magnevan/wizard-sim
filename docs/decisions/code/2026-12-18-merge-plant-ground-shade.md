---
status: accepted
date: 2026-12-18
topic: 3D view
---
# The dark patches under plants are merged

**Context.** With the plants' light made cheap ([leaves](2026-12-18-light-per-leaf-card.md), [edge grass](2026-12-18-edge-grass-in-tiles.md)), they still took about 5 to 9 ms of script time a frame at A-03. A profile put most of it in three's walk through the scene: the opening had 8,887 foliage nodes. Nearly every plant's leaves were already in a batch, but the soft dark patch on the ground under it (`contactMaterial`, lab/foliage.ts) is see-through, which batching left alone. One patch was enough to keep its whole plant in the walk.

**Decision.** A see-through material can be marked `userData.anyOrder`: its meshes look the same drawn in any order, so `batchKit` merges them per cell and material, keeping their draw order. The patches' material is marked. A plant whose last loose part was its patch is then parked.

It holds for the patches because they are all one dark tone and write no depth. Don't mark a material whose overlaps show which one is in front.

**Numbers** (counts from `npm run frame-cost`).

| | Before | After |
|---|---|---|
| Opening, nodes walked | 17,477 | 12,023 |
| Opening, foliage nodes | 8,887 | 3,815 |
| District, nodes walked | 11,192 | 7,484 |
| District, foliage nodes | 6,056 | 2,348 |

Script time, Radeon 780M laptop: about 1 ms less a frame at A-03 (20.5 to 21.6 ms before, 19.8 to 20 after, in the rounds at full speed). `frame-cost` showed about 2 to 5 ms less at the opening's five spots, but from one visit each on a laptop whose speed drifts.

Pictures at A-03 and S-06 match to within 0.002% of pixels, and at B-07 to 0.1%.

**Consequences.** The budgets for walked nodes (all, foliage, props) come down to the new counts plus a fifth, so a plant part that can't be batched shows up in the check.
