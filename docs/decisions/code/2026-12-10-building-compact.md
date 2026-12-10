---
status: accepted
date: 2026-12-10
topic: 3D view
---
# A building in the game is made compact as it is built: one mesh for each material, shared corners stored once

**Context.** Building mode makes a mesh for every course, pier set and opening set of every volume, because the map editor picks, lights up and paints them one by one. The game drew the same group: stone-demo was 125 meshes (27,529 triangles, 82,587 corners stored, none shared), about 125 of the buildings yard's 150 draw calls, and each again in the shadow pass. The triangles are cheap; the draws are not ([the courtyard's frame](2026-12-10-courtyard-frame-time.md)).

**Decision.** `lab/building/compact.ts` `compactBuilding` merges a built building's part meshes by material inside the building's own group, and stores each face's shared corners once (`mergeVertices` over every attribute, so `edge` and `lay` hold). The game's building maker (`view3d/kit-buildings.ts`) runs it on every placed building. The landings a placement is walked on (the compile's `landing` role) stay volume groups of their own, merged within themselves, since `kit-scene.ts` finds them by `userData.vol` and raycasts them for `heightAt`. The ground's shade stays its own mesh. The map editor does not run it.

**Why.** The buildings yard at the default distance: 150 draw calls to 89, 229 geometries to 119; the building's stored corners fall by over a third. The picture is the same (frames with and without differ only by the clouds' drift). Frame time was not measured: headless timings on this machine varied more between runs than the change.

**Rejected.**
- A building compiled to a model file and committed: one more thing to go stale when a building changes (the scene's compiled outlines already do), a binary in git for each building, and the building's shaders still need its `edge` and `lay` attributes, which a plain model format would have to carry as extras. Building stone-demo at load takes well under a second.
- Merging into the kit's batches (`kit-batch.ts`): they are in world space, and the stone's foot shade and corner rounding read the building's own.
- Dropping faces the game camera never sees (north faces, roof tops): the camera's side is fixed today but placements turn, and the triangles are not what costs.
- Welding across faces: faces are flat-shaded and each carries its own `lay`, so only a face's own triangles share corners.

**Consequences.** The whole building is one culling unit for each material: it is drawn whole whenever any of it is in view (about 9,000 more triangles in the default view). Code in the game that looks for a building's parts by `userData.paint` or `userData.stone` finds none; only landings keep `userData.vol`. A part with its own casting or receiving of shadow is merged only with parts that share it.

**Record.** [Buildings in the game](2026-12-10-buildings-in-the-game.md), [the thread](../../threads/building-kit.md), issue #93.
