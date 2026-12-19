---
status: accepted
date: 2026-12-19
topic: 3D view
---
# Railings are swept along whole runs, in code, not fitted modules

**Context.** The design call (design/2026-12-19-railings) wants solid parapets on terrace edges and balustrades on flights and ramps, as light as possible to draw. Before, each 2 u parapet edge placed the Meshy balustrade module (5,993 triangles) stretched between two Meshy piers (4,000 each), and flights and ramps sheared the same module down their slope, which kept it out of batching and left gaps at the posts.

**Decision.**
- `lab/kit-rail.ts` builds railing faces (building Faces, drawn by `building/mesh.ts geometry` in the dressed trim stone). `joinRuns` joins the parapet edges that share ends and a height into runs (open, or closed loops); a run stops at a junction of three or more edges and where the height changes. `simplify` drops points on a straight, even line, so a straight stretch is one span whatever its length. The run is swept by one profile and mitred at its bends.
- Posts stand at a run's ends, at bends sharper than `RAIL.corner` (20°) and at slope breaks (`postPoints`); balustrades also get one about every 2.4 m (`spans`). A post a ramp's balustrade runs from or to is the wall joint's own (`RAIL_POSTS`, set by `rampRail`): the wall's run leaves it to that joint and draws none there.
- Balusters are six-sided turned prisms (48 triangles), always plumb, so a slope never shears anything. Parapet runs are cut into pieces of about 6 m so the batcher's cells can cull them (kit-batch.ts).
- The Meshy `balustrade` and `pier` models are no longer loaded (`view3d/kit-art-for.ts`); `kit-fit.ts` (fitting modules between piers) is gone.

**Measured** (scripts/frame-cost.mjs, SwiftShader counts, the p6 spot): walls and railings 2.33 M → 0.04 M triangles a frame, the frame 4.45 M → 1.77 M; about 1,400 fewer scene nodes walked a frame.

**Rejected.** Instancing balusters as their own BatchedMesh: they are a few thousand triangles in all, so merging them with their run's faces costs less than another draw call. Taking railings out of the fader: a wall's railing would stand whole over the hole cut through the wall below it.
