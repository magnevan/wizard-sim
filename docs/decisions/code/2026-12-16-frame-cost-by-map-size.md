---
status: accepted
date: 2026-12-16
topic: 3D view
---
# A frame's cost follows what is in view, not the size of the map

**Context.** The user had 10 to 20 fps walking the district on main 4c723ba (a Radeon 780M laptop, 1920 x 1200, other sessions rendering). Measured at six fixed spots with nothing of ours changed, back to back on a quieter machine: 38 to 57 ms a frame, 20 to 42 ms of it script time in `renderer.render`, with only 170 to 370 draw calls. The suspects were the newest dressing passes; the cause was older and structural. Three costs grew with the whole map and were the same wherever the party stood:

- **The scene walk.** `kit-batch.ts` hid each batched mesh but left its piece (a group) visible. three walks every node under a visible parent in the colour pass and again in the shadow pass, and recomputes every node's matrices each frame whatever its visibility: 29,400 nodes walked and 30,700 updated in the district (38,500 and 39,800 in the opening), three times a frame, to draw a few hundred batches. Every piece added anywhere cost every frame everywhere.
- **The puddle sheet.** Water's puddles are a ground decal built over the whole floor grid at 0.5 u: 2.8 million triangles in one unculled draw on a 746 x 466 u map, dry or not.
- **The shader-ready poll.** The effects stage warmed shaders with three's `compileAsync`, which asks each program every 10 ms until all report ready. Programs nothing had drawn yet did not report, so it kept asking: about 290 round trips to the GPU process a second in the district, 7% of the main thread in a profile of play.

**Decision.** One rule: per-frame work is sized by the view, never by the map. Applied here:

- A piece the batches draw whole is **parked**: hidden as a piece, and frozen (`freeze` in `kit-batch.ts`): its `updateMatrixWorld` returns at once unless a parent really moved. For that the parents up to the scene (`View3D.scene`, `KitScene.root`, the kit group, the batches) have `matrixAutoUpdate` off, since a parent that recomposes its matrix each frame forces the update down. `cut()` shows a parked piece again while `fade.ts` cuts it. Raycasts are unchanged: three's raycaster ignores visibility, as the batcher already relied on.
- The puddle sheet covers the box round the wet cells (`SurfGrid.wet`), no further than 64 u from the party, snapped out to 4 u; nothing is drawn while the floor is dry (`puddleSheet` in `fx/water.ts`).
- The stage compiles with `renderer.compile` and polls readiness itself, stopping at its 15 s cap.

`scripts/frame-cost.mjs` (`npm run frame-cost`) measures fixed spots of a room and `--check` holds four counts to `scripts/frame-cost.budget.json`: `walked` (nodes the renderer walks a pass), `updated` (nodes recomputed a frame), draw calls and triangles. The counts are the same on any machine, so the check runs in CI on SwiftShader (`npm run check:frame-cost`); the times are a laptop's at one moment and are printed, not checked.

**Measured** (district, same script, main then this change, back to back):

| spot | main ms | ms | walked | triangles |
|---|---|---|---|---|
| start court | 41.5 | 24.0 | 29,435 → 11,832 | 4.6M → 1.8M |
| court | 42.6 | 23.1 | | 4.6M → 1.9M |
| gorge | 57.3 | 29.6 | | 7.8M → 5.0M |
| cliff | 48.8 | 22.2 | | 6.5M → 3.7M |
| infirmary bend | 39.3 | 28.7 | | 6.3M → 3.5M |
| harbor stair | 37.8 | 25.8 | | 6.2M → 3.5M |

The pictures at the six spots match but for the drifting cloud shade.

**When a count goes over budget.** `walked` or `updated`: something visible and unfrozen was added per piece of the map. Batch it, or park and freeze it if it never moves. Triangles or calls at a spot: look at what the spot draws (the shadow pass counts too). If the growth is meant, `npm run frame-cost -- district opening --soft --write --why "<reason>"` raises the budgets it is over (measured plus a fifth) and logs the reason; the diff shows the reviewer what grew (`code/2026-12-21-perf-work-gate`).

**A work counter over budget** (`work` in the budget file: `ray tris aim`, `surface cells`, ...): a pass touched more than it did, and per-frame and per-tick work must not grow with the map. Find the pass the name points at and size it by what is near the party; `code/2026-12-21-perf-work-gate` says what each counter counts and how the gate holds them (their budgets are exact counts plus a tenth).

**Rejected.**
- Turning off `scene.matrixWorldAutoUpdate` and updating the moving roots by hand: anything forgotten freezes silently. Freezing per parked piece is local, and a parked piece is one whose batch would not follow a move anyway.
- Taking parked pieces out of the scene graph: `kit.children` is the list of pieces for raycasts, fading and the height lookups.
- Marching the cursor ray over the height grid instead of raycasting the floors: it would change where the cursor lands on slopes by up to a quarter unit. Left for its own change (below).

**Left, by size in a profile of play after this change** (each still grows with the map):
1. The cursor's ray is raycast against every floor triangle under it on each input sample (`KitScene.hitGround`): about 11% of the main thread. Wants a triangle grid per floor mesh. *(Done 2026-12-24: `code/2026-12-24-aim-ray-index`.)*
2. The sim's `tickSurfaces` visits all 1.4 million floor cells every tick (10%), and `SurfGrid.update` and the stand-ins' `surfaces` scan them again every frame (9% and 2%). Wants a list of live cells kept by the sim, which touches determinism. *(Done 2026-12-21: `code/2026-12-21-sparse-surfaces`.)*
3. The shadow pass draws about three times the triangles of the view (the Meshy rocks and trees, over a box wider than the screen): about a third of the frame at the gorge. Wants low-detail casters or a tighter box.
4. 11,800 nodes are still walked and updated in the district: the pieces with a part no batch takes, and the buildings, which are never batched (their shaders read their own space for fading).
