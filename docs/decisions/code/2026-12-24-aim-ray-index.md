---
status: accepted
date: 2026-12-24
topic: 3D view
---
# The cursor finds the ground through the fader's triangle index

**Context.** `KitScene.hitGround` raycast only the walkable pieces whose box the cursor's ray crosses
(`code/2026-12-19-aim-ray-cost`), but a floor is one mesh per material over the whole map, so its box is crossed from
almost anywhere and every triangle of it was tested. Each new stretch of ground made aiming dearer everywhere: the
allowed count was raised for the young guard's path and the gully, and the quarry (`design/2026-12-24-the-quarry-on-the-haul-road`)
put it over again at almost every spot of both rooms.

**Decision.** `hitGround` asks the nearest hit of the bounding-volume tree the fader already uses
(`view3d/ray-index.ts`, `code/2026-12-19-fade-ray-index`): `RayIndex.nearest`, beside `any`. What a piece is made of
(`partsOf`) moved there from `fade.ts`, for both. Each triangle is still tested by three's own `Ray.intersectTriangle`
in the mesh's own space, so the point is the one the raycast gave (`test/ray-index.test.ts`).

**Measured** (`npm run frame-cost -- district --soft`, triangles tested a frame by the aim ray): start court 19,817 to 162,
infirmary bend 19,655 to 17, harbor stair 11,365 to 10. In the opening, 900 camera-like rays over the
whole map and over every walkable piece gave the same point (within 1e-4 u) before and after; a ray took 3.3 ms on
average before and 0.09 ms after, 0.17 ms the first time through (its slowest 12 ms, once; cloud CPU).

**Rejected.**
- *Raise the budgets again.* The count grows with the map, which is what the check is there to stop.
- *Cut the floors into tiles.* That would help the draw too (a floor in view is drawn whole, issue 759), but it is a
  larger change to how the ground is built and shaded, and it isn't needed for the cursor.

**Consequences.** As for the fader: a mesh is read the first time a ray reaches its piece, so a walkable piece that
swapped its geometry or a material's side later would be aimed at as it was (none does). Nor may one move: its
box, as before, is taken once when the scene is built.
