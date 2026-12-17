---
status: accepted
date: 2026-12-17
topic: 3D view
---
# The profiler's cost switches take a category out for the render, and Measure alternates

**Context.** Step 3 of the in-game profiler rework (design approved by the user on 2026-12-17): timers can't say what a category costs inside three's walk or on the GPU, so the F7 panel gets switches that take a category or a pass away, and a "Measure cost" that reports the difference at the spot.

**Decision.**

- **Hiding takes the category out of the scenes for the world render only** (`packages/client/src/cost-switches.ts`; `View3D.render` calls `begin` before and `end` after). A subtree all of the category leaves its parent's `children` for the frame: the array is swapped for a filtered copy and swapped back, one filter per affected parent. So a hidden category costs nothing at all (no matrices, walk, culling, shadow or draws), and no game code that sets `visible` or adds children between frames can fight it. A node of the category with other things under it (a building holding a lamp) stays in and is masked out of every camera by `layers.mask = 0`, which three tests per object while still walking its children, so the lamp still draws. The plan (where the category is) is a walk of the scenes, redone on a change and once a second, but never in a measurement's timed frames (only in its dropped ones). Each cut parent's filtered array is kept while its children array keeps its length, so a hidden frame allocates nothing and the filtering's cost doesn't bias the off runs. Shutting the panel shows everything again; a pass is put back only if its setting is still as the switch left it. Nodes marked `userData.keep` are never hidden: the sun, the sky lights and the sun's target, which light or aim everything.
- **Passes** (shadow map, effects pass, ground cache, MSAA, full resolution) turn off through `View3D`: the shadow map stops being redrawn (`shadowMap.autoUpdate`; the last map stays, so no shader recompiles), the effects pass, grade mask and haze are skipped (`FxStage.noEffects`), the ground cache option goes to 0, MSAA to 0, and the pixel ratio halves. Each is put back as it was.
- **Measure cost** (`cost-measure.ts`) runs 12 runs of 30 frames, on, off, off, on, on, off, ..., and compares each pair of runs, so drift (heat, other tabs) cancels to first order. The first 8 frames of each run are dropped (a light count change recompiles shaders; a target is remade); the last of them counts the draws (DrawCount's listening costs a little, so not in a timed frame). CPU is the frame's work (`FrameRec.cpu`), GPU the timed passes' sum; ± is two standard errors of the per-pair differences. Measure all runs every category with nodes in turn.

**Rejected.** `visible = false` on the category's roots: many builders set `visible` every frame (bodies, effects), and it would leave the matrices' cost in. `parent.remove` / `add` each frame: O(children) per node, and it fires events and reorders children. Measuring one long off block against one long on block: thermals and background tabs drift by more than a small category costs.
