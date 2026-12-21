---
status: accepted
date: 2026-12-21
topic: 3D view
---
# A cliff's side is shaded close to the rock by a depth map of the rock run

**Context.** Issue #261: between the cliff run's columns the floor's side shows, in the same painted rock, and it met each column in a hard ruled line. The side's shader had no distance to the rock.

**Decision.** Every cliff is laid from copies of one model, so one small map (256 x 96 texels) of how far that model stands out covers them all. `cliffDepthMap` makes it from the mesh as the kit loads, blurred so a column's edge becomes a slope. Each side's corner carries its place on up to two copies (`rockAlong`), and the side's material darkens where the blurred rock comes out past it (`ROCK_CONTACT`). No triangles, meshes or draw calls are added: two vertex attributes and two texture reads, on the sides alone.

**Rejected.**
- *Shade in the side's vertices:* the district's cliffs are about 36,000 square units, so cells small enough for a soft edge would add tens of thousands of triangles.
- *Shade by how near the rock is behind the side:* the model's recesses lie just behind it everywhere, so whole recesses went dark and read as caves.
- *Small stones along the contact line:* more meshes, and the scree's stones do not match the columns.
