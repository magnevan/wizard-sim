---
status: accepted
date: 2026-12-17
topic: 3D view
---
# Spot pins live in the browser; frame-cost budgets each category

**Context.** Step 4, the last, of the in-game profiler rework (design approved by the user on 2026-12-17): the same numbers along the route, so a change's price can be read at a place ("the walks' groves cost this much at the cloister"), and a CI check that names the category that grew.

**Decision.**

- **Spot pins** (`packages/client/src/spot-pins.ts`, the F7 panel's Spots tab). "Pin this spot" keeps the room and where the party stands, the time split (each F7 graph stack's mean CPU ms over the last 120 frames, and each GPU pass's), the census by category with one frame's draws (counted over the frame after the click, as the Census tab does) and every cost measured so far (Measure cost results). Pins go to `localStorage` (newest 40), not to the map editor's pin store: a before/after comparison needs the pins to outlive a reload onto another branch, and they are a person's working numbers, not review notes for others. Export JSON downloads them. The table puts pins side by side, one column each; one is the baseline (click its name) and the others show their difference from it.
- **`frame-cost.mjs --by-category`** prints each spot's categories: nodes walked, matrices, calls and triangles (the JSON always has them, `byCategory`). **`--cost`** measures each category at each spot by hiding it through `View3D.switches`, with the panel's order of runs and statistics (`cost-measure.ts`'s `onInRun`, `meanPm` and run sizes, through `window.wizardSim.costMeasure`, so the two can't drift apart). It reports the script time of a render and the render with the GPU waited on, since headless has no frame loop for the profiler's GPU timers. It's for the laptop's real GPU: SwiftShader's times mean nothing, so CI never runs it.
- **Per-category budgets.** `--check` also holds each category's four counts at each spot to `byCategory` in `frame-cost.budget.json`; a category with no budget at a spot that has category budgets counts as budget 0, so a new kind of thing at a spot says so by name. `--write` sets a category's budget to its count plus a fifth or plus 20, whichever is more, so small categories don't fail on a handful of nodes.

**Rejected.** Pins in the map editor's `pins.json`: they need the dev server, are shared review notes, and live in git. Holding times in CI: SwiftShader's times say nothing about a GPU. Measuring `--cost` with the profiler's GPU timer queries: they resolve frames later, in the game's loop, which a script driving `render()` directly doesn't have.
