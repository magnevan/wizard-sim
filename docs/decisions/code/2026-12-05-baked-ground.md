---
status: accepted
date: 2026-12-05
topic: 3D view
---
# A compiled kit scene carries its floors' heights and its water's shore fields, baked by tools/kit/bake.py

**Context.** Loading the court spent about 10–23 s (cold, headless Chrome) in `KitScene.heightAt`: the puddle decal (`view3d/fx/water.ts`) asks for the ground's height every 0.5 u over the whole floor, and each new point raycast every walkable mesh, the floors included (#72, #73). Building the kit spent another 3.6 s in `shoreField` (`lab/kit-water.ts`), the water's shoreline distance field, computed on the CPU at every load (#74). Both are fixed by the scene: the floors are flat polygons, the shore is their outline.

**Decision.**
- `tools/kit/bake.py` adds `bake` to a compiled scene (`lab/kit-<scene>.json`); `compile.py` runs it on every file it writes, and `python tools/kit/bake.py <scene>` re-bakes a compiled file in place (`--check` compares). It holds the floors' height grid (every 1/4 u, the highest floor at each point, a point on an outline counting as on the floor; run-length coded) and each water body's shore field (the same rules as `shoreField`, ported to numpy; its two channels run-length coded).
- `KitScene.heightAt` reads the floors from the grid and raycasts only the walkable pieces (flights, steps, the plaza's disc and inlay) whose box covers the point, keeping the higher. `waterMesh` takes the baked field when its size matches its own.
- `lab/kit-bake.ts` decodes it. Without a bake (the map editor's live compiles, the greybox page on an old file) everything is computed as before.
- `game/packages/client/test/kit-bake.test.ts` checks each committed bake against the TypeScript: bands of rows of every shore field against `shoreField` (bytes within 1, for rounding), and sampled points of the height grid against a crossing test.

**Why.** Measured in headless Chrome on SwiftShader (no GPU in the container): the court's `npm run check:loading` went from scene loaded at 15.1 s and ready at 58.0 s to 7.5–7.8 s and 23–27 s; 59,241 `heightAt` points over the court took 253 ms against 11.7 s for the full raycast, the same height at all but 30 (on outlines, where the bake takes the higher floor and the raycast took the lower or missed both). The court's JSON grows from 486 to 606 kB (112 to 132 kB gzipped) and its load stops computing either. The walkable pieces stay raycast because their shapes live in the models, not in the compiled scene; they cover little of the floor.

**Rejected.** Baking the pieces' heights too (compile.py would need the models' geometry); computing the floors' heights in the client by scanline at load (as fast, no larger file, but the issues asked for a bake with the scene, and the bake keeps the client's load free of it); a separate bake file beside the compiled one (it could go stale apart from it); raw base64 fields (about 350 kB more for the court).

**Consequences.** A change to `shoreField`'s rules, its cell or `MAX_D`, or to how arch faces and fall lips are found (`archFacesOf`, `fallLipsOf`, `onSegs` in `kit-render.ts`) must be made in `bake.py` too and the scenes re-baked; the test fails until it is. A hand-edited compiled file must be re-baked (`python tools/kit/bake.py <scene>`).
