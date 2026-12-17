---
status: accepted
date: 2026-12-17
topic: 3D view
---
# A cliff's foot on the lawn gets damp earth, tall grass and fallen stones by rule, and its rock sinks deeper there

**Context.** The wall-foot audit (item 2, B-05): where a cliff's rock run stands on the lawn, it ended in a straight cut along the grass with small pegs poking through it. Those pegs were the run's lowest teeth: the run sinks `CLIFF.sink` (0.8 m) under its foot, which hides them under water but not under turf. An Astra repaint of B-05 asking only to ground the foot painted a band of damp earth along the rock, taller grass against it and a few fallen boulders (`/mnt/project-files/walls/cliff-foot/astra/`).

**Decision.** Following [procedural for shape and placement, painted textures for organic surfaces](../design/2026-12-17-painted-organic-surfaces.md), all of it is placed by rule from the compiled scene and drawn in painted materials that already exist:
- *Where.* `cliffFoot()` in `kit-ground.ts` runs inside `buildGround`. It takes every `cliff.face` whose lower floor is lawn and measures each lawn cell's distance from where the rock meets the ground (`cliffFront`: the traced line plus the run's offset and half its depth), not from the traced line.
- *Damp earth.* The band goes into the ground map, not a mesh: bare earth (`patch`) and contact shade (`B`). It is measured from each fitted straight the rock stands on. Its width runs from -0.7 to 1.9 u (`CLIFF_FOOT.earth`), so it comes and goes: where the width is below 0, the grass reaches the rock. Its edge wobbles at two scales, and it is darkest against the rock. Under contact shade the lawn shader browns bare earth toward the trodden earth's hue (less red), which also touches the scuffs round props.
- *Tall grass.* Long grass (`G`) grows in clumps just past the band, and in its gaps up to the rock. `marginGrass` turns it into combed long clumps.
- *Fallen stones.* A spot every 2.2 u along each fitted straight (`cliffFootSpots`) gets a cluster 65% of the time: one boulder, mostly middling and now and then big, with up to four small stones. A stone is kept only on clear lawn at the foot's height, away from paving and worn paths, away from anything standing there, and from the other stones. It also keeps 3.6 u past its radius from anything built (`builtMask`): walls, parapets, steps, piers, flights, arches, building volumes, and the masonry sides of raised hard ground. Each stone darkens the ground, sits in damp earth with a little long grass round it, and no tuft roots inside it (`SCREE_CELLS`).
- *Stone shape.* `kit-scree.ts` makes each stone a weathered boulder: the convex hull of 22 points spread over a squashed ball, each in or out by its own lump. It is tipped a little and sunk 36%. The stones are drawn in 48 u tiles, one mesh each, so the camera culls the tiles out of view. They use the cliff's painted tile at 4 u (`SCREE_MAT`, `SCREE_ROCK`). It has the run's cool undercuts and slightly warm tops, and moss on its upper faces in soft patches.
- *Pegs.* A face whose foot is on the lawn (`cliffOnLawn`, sampled from the ground map) sinks its rock `CLIFF_FOOT.sink` (1.6 m). Its copies are counted and scaled for that sink, so its top stays where it was.

**Cost.** One added draw call per 48 u tile in view, usually one or two, plus the shadow pass. It adds 1 shader program and no textures. A single mesh over the whole map put every stone in every frame, and the frame-cost check caught it (+8k ground triangles at the court spot). The opening has 337 stones, about 13.5k triangles (about 40 a stone). The ground map work is a few ms at load. Nothing runs per frame.

**Rejected.**
- *Round, knocked-about icosahedron lumps* (first try). Astra's seam check read them as low-poly potatoes floating on the grass.
- *Blocks cut from a box* (PR round 1). The lead read them as crates. The target's boulders are rounded, weathered and mossy.
- *One continuous band of even width.* It read as a rust-red strip. The target's band comes and goes.
- *The run's full ledge warmth on the stones.* It turned small stones orange.
- *Placing stones by hand, or as dress pieces in the scene files.* They would be one-off fixes. The rule covers every cliff on any map.
- *A separate earth decal mesh.* The ground map already draws bare earth and shade at no mesh cost.

**Open.** Astra still flags the rock model's own straight base in a recess and dark crevices between its columns. That is the model's own shape, and the same as on main. The pale pebbles in bare earth are the lawn's existing path stones.
