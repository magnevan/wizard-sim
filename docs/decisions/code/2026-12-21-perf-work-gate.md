---
status: accepted
date: 2026-12-21
topic: 3D view
---
# Counting the work that grows with the map, and holding it

**Context.** The frame-cost gate (`code/2026-12-16-frame-cost-by-map-size`) counts scene nodes, draw calls and triangles at fixed spots of the district and the opening. It runs on the full maps, so a pass over the whole map shows at any spot, but only if it is counted. Last week's regressions were all work the gate had no number for: the aim ray tested every walkable triangle on the map each sim step (PR 316), the fader's rays every occluder triangle (PR 318), and the sim's `tickSurfaces` visits every floor cell each tick. The CI machine has no GPU, so times can't be checked; and the budgets were raised in 13 commits in a week with nothing saying why.

**Decision.** Three parts, one rule: per-frame and per-tick work is sized by what is near the party, never by the map, and a budget only grows for a written reason.

1. **Work counters.** `sim/src/work.ts` keeps named counts: `workAdd('name', n)` adds to one (a pass adds its total once, never per item in its inner loop), and the page reads and clears them. The sim writes them and never reads them, so they can't touch determinism. They count what a pass touches, not how long it takes, so they are the same on every machine and SwiftShader can check them in CI:
   - `ray tris <who>`: triangles a raycast tests, through one hook on three's `Mesh.raycast` (only meshes whose bounding sphere the ray meets, as three tests them; an instanced mesh raycasts each instance through it, so only the instances the ray reaches count), tagged by the caller: `aim` (the cursor), `height` (`KitScene.heightAt`), `fader`, else `other`. The fader's own ray index (`view3d/ray-index.ts`) adds the triangles it really tests. One hook catches a new raycast anywhere, with no wiring.
   - `surface cells` (sim `tickSurfaces`), `surface grid cells` (client `SurfGrid.update`), the stand-ins' floor cells, `bodies` iterated by the per-tick body passes, `zone cells` / field objects touched.
   - Nodes walked and updated stay the census's (`census.ts`).
   F7's Census tab lists them per frame and per tick.
2. **The gate holds them.** `frame-cost.mjs` at each spot also runs ten sim ticks with no input (`wizardSim.step`, which puts the world back after, so an encounter doesn't start between spots) and ten frames asking the cursor's ground point near the screen centre, then stores each counter per frame or per tick under `work` in the budget file. `--check` fails a counter over its budget by name; a counter missing from the budget has a budget of 0, so a new counter or a new kind of ray fails until it is budgeted on purpose. Counters are exact, so their headroom is a tenth (draw counts keep a fifth).
3. **Raises need a reason.** `--write` keeps a budget the count still fits, lowers a slack one (over half again what it would set from the count), and raises one only where the count is over it, and only with `--why "<reason>"`, which it appends with the date and what it raised to `raises` in the budget file; without it nothing is written. A new spot or counter counts as a raise. `--check --base <ref>` compares the budget file with the base branch's and fails when a count went up without a new `raises` entry (CI passes the PR's base). `--check` also says when a budget has over half again the measured count, so slack doesn't pile up to hide a regression.
4. **Crop vs full map** (its own change, after this one). `--crop <r>` loads each room a second time with only the kit within `r` u of its first spot (`?kitnear`, the box the walk film already uses) and compares each work counter and the walked/updated counts there with the full map's: any that differs by more than a small tolerance grows with the map, and fails by name. It runs as its own CI job beside the full one, so a PR's wait doesn't grow. The sim isn't cropped (its floor grid is the room's), so sim passes rely on the full-map budgets.

**Measured at first** (opening and district, every spot): `surface cells` 1,390,544 a tick (`tickSurfaces` walks the whole floor grid: the one whole-map pass left, budgeted as it stands until fixed, #365); the per-tick body and zone passes walk their fixed-size arrays (96 bodies, 64 zones), which don't grow with the map; `ray tris aim` 9.5k to 17.5k a frame and `ray tris fader` up to 4.3k, both local since PRs 316 and 318; `ray tris height` none (the bake and its cache answer).

**Rejected.**
- Timing passes in CI: SwiftShader on a shared runner has no stable times.
- Counting by wrapping each call site by hand: a new raycast in new code would go uncounted, which is the failure we're guarding against.
- Cropping the sim's floor grid too: rooms are compiled with their grids; a cropped sim room would need its own compile. The absolute counts on the full maps catch sim passes (a whole-grid pass shows as ~1.4M cells a tick).
