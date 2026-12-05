---
status: accepted
date: 2026-12-05
topic: 3D view
---
# Buildings are terrace levels; the compiler derives storeys, bays, square corners and the roof mesh

**Context.** The user chose painted masses at real size for buildings ([design record](../design/2026-12-05-buildings-are-painted-masses.md)). The kit already had `edge: wall` levels, but they drew as a plain box with chamfered corners and no roof. Step 1 of the plan needed a building that reads as one at the game camera, in grey boxes, with no credits spent.

**Decision.** In `tools/kit/compile.py` and `tools/kit/kit.json`:
- A level with `"kind": "building"` is a building. It keeps the wall-level fields (`edge: wall`, `walk: false`, `mat: roof`, `h` = absolute eaves height in metres) and adds `roof` (`hip`, `gable` or `flat`, default hip) and optional `pitch` (degrees, default 45).
- Storeys are not stored. The compiler derives them from `h` over the highest ground at the building's foot, in 4 m storeys (`STOREY`), and warns `building-storey` when the result is not a whole number within 0.5 m.
- Corners are squared after marching squares: where a chamfer sits between two axis-aligned walls of a building, it is replaced by two half sections meeting at the cell's centre (new piece `edge.wall.half`), drawn as the corner pier. A run of chamfers (a diagonal wall) stays as painted.
- `bay_widths()` cuts each straight run of whole wall sections into bays of 2 or 3 cells (2.4 m or 3.6 m), mirrored about the run's middle when the length allows (5 cells gives 2 + 3). A one-cell run is a narrow plain bay. Each wall instance carries `bay: [width in cells, place in the bay, storeys, ground-storey variant]`; the variant comes from the existing edge overrides on any section of the bay, default window. Pilasters stand at bay lines only.
- One `building.roof` instance per building carries a mesh (`verts`: x u, y u, z m over the eaves; `tris`). A hip roof's height is the distance in from the walls: contour rings are the outline offset inward with a shapely mitre buffer every 0.25 cell, the last sliver found by bisection is the ridge, and the points are triangulated (Delaunay, triangles outside the outline dropped). A gable roof is made only for a plain rectangle (ridge along the long side); otherwise the warning `roof-gable` and a hip roof. `flat` emits none.
- Rounds and lines no longer snap a building's walls unless the round names that building in `terrace`.
- The renderer (`game/packages/client/src/lab/kit-render.ts`) draws a building as a grey box: wall, plinth, cornice, a string course per storey, a dark opening per bay per storey, corner piers, the roof mesh and a wall under any roof edge standing above the eaves (the gable).

**Why.**
- Storeys come from `h`: one home per fact. Every existing tool (editor, room export, pipes, glyphs) already reads `h` and `edge: wall`, so a building needs no new field they would have to learn.
- Whole 2 or 3 cell bays: a made piece must never be stretched, so every run has to divide into widths the pieces come in.
- Squaring after marching squares keeps the painted grid as the source and lets a deliberate diagonal wall survive; doing it inside the marching squares would square every chamfer.
- The roof as a distance field over inward offsets: shapely is already a dependency, the result is exact at ring corners, and the ridge comes out by bisection.
- The mesh is computed in the compiler: the renderer has no polygon offsetting, and the editor and the game then draw one source.
- The grey boxes are kept visibly plain so nobody mistakes them for the art. Facades drawn in code stay rejected ([making a place](../../campaign/making-a-place.md)); the real wall comes from the art test.

**Rejected.**
- Storing a `storeys` count: a second home for what `h` already says, free to drift.
- Equal bays stretched to fill a run: stretches made pieces.
- Squaring corners inside marching squares: loses diagonal walls.
- A straight-skeleton library for the roof: a new dependency for a result the offsets give well enough at this stage.
- Computing the roof mesh in the renderer: no polygon offsetting there, and the editor would need its own copy.

**Consequences.** Not built yet: a gateway through a mass (`v: gate`, replacing `PASSAGES` in `tools/kit/room.py`), towers on corners, an editor tool, and the joining checks. A gable on an L-shape is a hip until someone needs it. The bay and roof code is the part the art will be fitted to, so changing a bay width later means redoing the art; revisit if the art test wants 4-cell bays.

**Record.** [Exploration](../../explorations/2026-12-05-modular-buildings.md) · [thread](../../threads/modular-buildings.md) · [scene format](../../../tools/kit/README.md#the-scene-format).
