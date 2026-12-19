---
status: accepted
date: 2026-12-19
topic: 3D view
---
# Batches out of sight are left out a map square at a time

**Context.** After the plants' light and batching ([last step](2026-12-18-merge-plant-ground-shade.md)), a frame at A-03 still took about 20 ms of script. A profile put 4.4 ms of it in three's test of each mesh against the view (`intersectsObject`), and much of the rest in the walk round it. three has no grouping for that test: every batch on the map, some 4,100 meshes in the opening, was tested in the colour pass and again in the shadow pass, though about 400 were drawn. [Per-frame work should follow the view, not the map's size](2026-12-16-frame-cost-by-map-size.md).

**Decision.**
- `batchKit` puts its merged meshes under one node per 32 u square of the map, each with a sphere round all its meshes. `KitBatch.cull` hides the squares that neither the camera nor the sun's shadow box sees; `uncull` shows them again.
- View3D calls them from `scene.onBeforeRender` and `onAfterRender`, which three calls inside every render with the camera it really uses. So a jolted camera is judged right, and after a render nothing is left hidden from the bakes, the raycasts or the effects' warm-up.
- A square's sphere holds its meshes' spheres, so whatever three would have drawn is in a square that stays.
- The plants' shadow lobes (`proxyMat`) write no colour and no depth, yet were drawn in the colour pass too. Their material is invisible but for the shadow pass, and the contact shade's bake, which takes the lobes for the bushes' bulk.
- The sun is left out of the test when its map isn't redrawn (the profiler's shadow switch): working its box out again would move the old map's shadows.
- The census counts what a render from here would walk, so `walked` now varies by spot.

**Left whole.** The BatchedMeshes (a model repeated all over the map, each copy culled by three), the edge grass's squares, and the pieces no batch takes, buildings among them. A new light that casts shadows must be given to `cull`, or squares only it sees would drop out of its shadow.

**Numbers** (Radeon 780M laptop, old and new in turn in one page, eight rounds; script ms a render, rounds at full speed).

| | Before | After |
|---|---|---|
| A-03 | 18 to 22 | 12 to 13 |
| S-06 | 20 to 26 | 12 to 19 |

Over all eight rounds, slow ones included, the saving is 5.6 ± 2.1 ms at A-03 and 7.8 ± 2.3 at S-06. B-07 saved too, but the laptop was at half speed there. Squares in sight at A-03: 36 of 244. Pictures at all three spots are identical.

Nodes walked in the opening: about 12,000 to 9,000; in the district: 7,500 to about 5,700. Their budgets come down to match.
