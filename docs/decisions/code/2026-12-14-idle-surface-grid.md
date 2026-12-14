---
status: accepted
date: 2026-12-14
topic: 3D view
---
# The surface grid skips its read while nothing burns or is wet, and the puddles draw only while something is wet

**Context.** With nothing cast on the court, the effects still cost about 0.8 ms of CPU and 2.5 ms of GPU a frame on the user's machine ([#56](https://github.com/magnevan/wizard-sim/issues/56), [#92](https://github.com/magnevan/wizard-sim/issues/92)).
- **CPU.** `SurfGrid.update` (`view3d/fx/from-sim.ts`) read every floor cell each frame: 132,192 cells on the court, about 0.85 ms in headless Chromium.
- **GPU.** The effects pass drew one mesh, `water.puddles`: a ground decal over the whole floor with two triangles a cell (264,384 triangles), its shader run on every floor pixel to find no water.

**Decision.**
- **The grid's read.** `SurfGrid` remembers whether its last full read uploaded nothing (`clear`). While that holds and `w.surf.kind` has no fire or water cell (two `indexOf` searches over the byte array), `update` returns before the per-cell loop: the texture, the burning list and the box are already what the loop would give. Ice cells upload nothing, so they don't count. The grid counts its water cells (`wet`).
- **The puddles.** `Spells3D.frame` hides `water.puddles` while `grid.wet` is 0, after `WaterFx.update` has set it up.

**Why.**
- Measured on the court (`shot=plaza&cam=26`, headless SwiftShader): `SurfGrid.update` went from 0.85 to about 0.1 ms. `grid.update` and `floor.update` together went from 0.77 to 0.10 ms.
- The effects pass went from 1 draw and 264,384 triangles to no draws and no triangles. The 2.5 ms of GPU it cost isn't measurable here (no GPU); with nothing drawn it should be gone.
- What's drawn while something burns or is wet is unchanged: the full read runs as before.
- With no water the puddle shader can still draw a little. Its noise pushes the threshold over the edge in a few places, giving faint dark specks (alpha up to about 0.02). Hiding the mesh removes those specks.

**Rejected.**
- A count of burning and wet cells kept by the sim: it would change the sim's state and hash for a drawing need.
- Hiding the puddles inside `fx/water.ts` (`cover(null)` when the grid has no wet cell): the right home, but that file was being changed in parallel. The visibility line in `spells3d.ts` should move there, as `this.puddles.cover(grid.wet ? … : null)`, or better a cover over the wet cells' box only.

**Consequences.**
- A future surface kind that draws through the grid must be added to the idle check.
- With a puddle anywhere, the decal still covers the whole floor. Covering only the wet cells' box would cut that too.

**Record.** [#56](https://github.com/magnevan/wizard-sim/issues/56), [#92](https://github.com/magnevan/wizard-sim/issues/92).
