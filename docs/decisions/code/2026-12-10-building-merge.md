---
status: accepted
date: 2026-12-10
topic: 3D view
---
# A placed building draws as a mesh per material in the game: merged in its own space, welded bit for bit, its landings apart

**Context.** A building from building mode is a mesh per part (a course, a pier set, an opening set): stone-demo is 125 meshes, 27,523 triangles and 82,569 unindexed vertices, and it took about 160 of the buildings yard's 319 draw calls (main and shadow passes). It can't join kit-batch's world-space merge ([buildings in the game](2026-12-10-buildings-in-the-game.md)): its surfaces' shaders read the mesh's own space. Issue #93.

**Decision.**
- `lab/building/place.ts` `mergeBuilding` merges a building group's volume meshes by material inside its own `inner` group, so their space, and the foot shade and corner rounding read from it, stay as they were. Every merged mesh casts and takes shadow, as every part did. The ground's shade stays its own mesh.
- The volumes the compiled scene marks `landing` keep a group each (`userData.vol`), merged within it, so `KitScene.heightAt` still raycasts only them.
- The corners are indexed by an exact weld (`weld`): corners whose every attribute (position, normal, uv, edge, lay) is the same bit for bit become one vertex. The triangles, their order within each material and every attribute value are unchanged, so the picture is the same. stone-demo: 125 meshes to 13, 82,569 vertices to 53,285, about 90 ms of load in Node.
- Only the game merges (`view3d/kit-buildings.ts`). The map editor draws `buildingGroup` unmerged: building mode picks parts by `userData.paint` and `.stone`, which merged meshes don't carry.

**Rejected.**
- Merging per volume: 8 volumes times up to 12 materials, about 60 draws where 13 do.
- three's `mergeVertices`: keys each corner by a string, about 630 ms for stone-demo against 90 ms; with its default tolerance (1e-4) it would also weld corners that differ slightly, which changes values.

**Consequences.** The yard draws 157 calls instead of 319 (main and shadow passes) at the default camera. A merged mesh is culled as a whole, so a part off screen draws with its material's mesh (about 0.8 % more triangles drawn at cam 26). The frame time on the test machine's Radeon 780M is within its noise. A building edited in building mode still needs the compile; its merge happens at load.

**Record.** [Issue #93](https://github.com/magnevan/wizard-sim/issues/93); the test in `client/test/building-mesh.test.ts`.
