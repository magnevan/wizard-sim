---
status: accepted
date: 2026-12-17
topic: 3D view
---
# A cliff's foot on the lawn gets damp earth, tall grass and fallen stones by rule, and its rock sinks deeper there

**Context.** The wall-foot audit (item 2, B-05): where a cliff's rock run stands on the lawn, it ended in a straight cut along the grass with small pegs poking through it. Those pegs were the run's lowest teeth: the run sinks `CLIFF.sink` (0.8 m) under its foot, which hides them under water but not under turf. An Astra repaint of B-05 asking only to ground the foot painted a band of damp earth along the rock, taller grass against it and a few fallen boulders (`/mnt/project-files/walls/cliff-foot/astra/`).

**Decision.** Following [procedural for shape and placement, painted textures for organic surfaces](../design/2026-12-17-painted-organic-surfaces.md), all of it is placed by rule from the compiled scene and drawn in painted materials that already exist:
- *Where.* `cliffFoot()` in `kit-ground.ts` runs inside `buildGround`. It takes every `cliff.face` whose lower floor is lawn and measures each lawn cell's distance from where the rock meets the ground (`cliffFront`: the traced line plus the run's offset and half its depth), not from the traced line.
- *Damp earth.* The band goes into the ground map, not a mesh. Bare earth (`patch`) is 0 to 1.9 u wide (`CLIFF_FOOT.earth`), in runs where the grass holds on between. Contact shade (`B`) is darkest against the rock. The lawn shader already draws both with the painted earth tile.
- *Tall grass.* Long grass (`G`) grows in clumps just past the band, so `marginGrass` puts its combed long clumps there.
- *Fallen stones.* A spot every 2.2 u along each fitted straight (`cliffFootSpots`) gets a cluster 60% of the time: one big stone and up to three small ones. A stone is kept only on clear lawn at the foot's height, away from paving, worn paths and anything standing there, and apart from the other stones. Each stone darkens the ground and gets damp earth round its foot, with a little long grass round it. No tuft roots inside a stone.
- *Stone shape.* `kit-scree.ts` makes each stone as a block broken off the columns: the convex hull of a box's corners, each cut back by its own amount, tipped and sunk 28%. All the stones are one mesh, drawn in the cliff's painted tile at 4 u, with the run's cool undercuts and slightly warm tops (`SCREE_MAT`, `SCREE_ROCK`).
- *Pegs.* A face whose foot is on the lawn (`cliffOnLawn`, sampled from the ground map) sinks its rock `CLIFF_FOOT.sink` (1.6 m). It is scaled so its top stays where it was.

**Cost.** One added mesh and draw call (plus its shadow pass), 1 shader program, and no textures. The opening has 277 stones, about 12.2k triangles. The district has 198 and the court 13. The ground map work is a few ms at load. Nothing runs per frame.

**Rejected.**
- *Round, knocked-about icosahedron lumps* (round 1). Astra's seam check read them as low-poly potatoes floating on the grass. Blocks broken off the columns read as fallen from this cliff.
- *The run's full ledge warmth on the stones.* Small stones turned orange.
- *Placing stones by hand, or as dress pieces in the scene files.* They would be one-off fixes. The rule covers every cliff on any map.
- *A separate earth decal mesh.* The ground map already draws bare earth and shade at no mesh cost.

**Open.** Astra still flags the rock model's own straight base in a recess and dark crevices between its columns. That is the model's own shape, and the same as on main. The pale pebbles in bare earth are the lawn's existing path stones.
