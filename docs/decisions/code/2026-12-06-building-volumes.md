---
status: accepted
date: 2026-12-06
topic: 3D view
---
# A building is overlapping convex volumes, with the roof as the lowest of its eave planes

**Context.** The building mode needs a shape model the user can push around by hand and that later steps (profiles, bays, windows) can hang things on. It has to show an edit at once, and it has to give hip roofs, gables, valleys and cross gables without the user drawing roof geometry ([design record](../design/2026-12-06-procedural-buildings.md)).

**Decision.** In `game/packages/client/src/lab/building/model.ts`:
- A building is a list of volumes. Each volume is a convex footprint on the grid, pulled from `base` to `top`, with a roof. Volumes overlap and are never cut: valleys and cross gables come from the overlap, and an L shape is two volumes. A non-convex outline is warned about in the editor (`isConvex`).
- `shell()` makes the roof as the lowest of the planes rising from each eave edge at the pitch. Each plane keeps the part of the roof outline where it is lowest. One formula gives hip (every edge an eave), gable (edges facing along the ridge stay as walls up to the roof), shed (one eave edge) and faceted spires (an octagon). `edgeKinds` decides which edges are eaves; eaves and verges push the roof outline out past the walls.
- A roof leans on a taller neighbour (`leans`): a wall that lies inside a volume at least 0.25 m taller, tested at three points a hair outside the wall, counts as a gable wall with no overhang, so the roof runs into the neighbour. It is worked out from the volumes each time, so a roof adapts when volumes move. `roof.lean: false` turns it off. `shell` and `ridge` take the building's volumes for this.
- The geometry is generated in TypeScript in the client, not in `tools/kit/compile.py`, so an edit shows at once. `model.ts` has no three.js in it, so it runs in tests and on the server; `mesh.ts` turns the faces into a mesh.
- The page saves the whole document on each change (`POST /__map/building`), and undo is client-side (a stack of document snapshots), unlike scenes' op log. A building is small and has one editor at a time.
- Ambient occlusion (GTAO) is on in building mode only, because the flat look of the earlier attempt came partly from the lack of it.

**Why.** Overlap needs no boolean machinery and keeps each volume's faces, corners and eaves addressable for the later steps. Per-edge planes are one rule instead of one routine per roof kind.

**Rejected.**
- A straight skeleton for the roof: it is only needed for non-convex outlines, which two volumes cover.
- CSG booleans to cut volumes together: they lose which face belongs to which volume.
- Generating in `compile.py`: a round trip through the Python worker per edit is too slow for hands-on tuning.

- A per-wall "leans" setting: it would go stale as volumes move.
- Sinking the volume into its neighbour by hand: the user called it hacky.

**Consequences.** A roof leans only where the whole wall is inside the neighbour; a wall partly outside it slopes as usual. Anything that needs a true union outline (a drip moulding running round an L, say) has to be built by the profile step from the volumes' edges. Revisit whole-document saves and client-side undo if two people ever edit one building at once.

**Stairs (2026-12-07).** `Volume.steps = {walls, tread, rise}` is an option on a volume, not a new kind of volume: a landing already is a volume, and the stairs lead down from its top. They are stacked blocks, each offset one more tread out on the chosen walls, so they turn corners and need no new geometry code.

**Record.** [The thread](../../threads/building-kit.md).
