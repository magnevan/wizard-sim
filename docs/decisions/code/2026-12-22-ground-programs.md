---
status: accepted
date: 2026-12-22
topic: 3D view
---
# Baking and drawing a floor share one shader, floors that differ only in settings share it too, and all compile behind the loading screen

**Context.** The first walk over the arched bridge west of the battery froze the game for 21 to 29 s on the laptop ([#417](https://github.com/magnevan/wizard-sim/issues/417)). The time was one ground shader compiling inside the ground bake ([ground cache](2026-12-03-ground-cache.md)). Three keys a program by how many lights the camera sees, and the bake's camera saw only the floors' layer, so no lights: every costly floor had a second program just for baking, which the loading screen's warm-up (the normal camera) never compiled. At boot the first bake also ran before the warm-up, so its floors compiled one after another inside a single frame.

How long one takes was measured with Direct3D's own compiler (`d3dcompiler_47.dll` under Wine, on the shaders translated by glslang and SPIRV-Cross, at the optimisation level taken to be ANGLE's): an ordinary standard material 1.5 s, the lawn 6 to 9 s, a weathered laid floor 10 to 13 s, since it holds the whole lawn, the bare earth and the stones. Five of the weathered floors had the same code but for their number and their joints.

**Decision.**
- The lights are on the bake's layer too (`GroundCache.seeLights`, run by `View3D.setMood`, and again on each frame before a warm-up), so the bake draws with the program the floor is drawn with.
- A laid floor's place in `STONE_MATS` and whether its joints are light are uniforms (`stMat`, `stLJ`), and its program key is its code, hashed (`stoneKey`). The short materials that read the cache are keyed only by what they use.
- Nothing is baked or drawn while a scene loads or its programs compile (`View3D.held`), so the warm-up compiles the floors side by side first.
- What the warm-up moves on from ([warm stall](2026-12-20-warm-stall.md)) is seen through one program a task (`finish` in `view3d/fx/stage.ts`), still behind the loading screen, not left for its first draw.
- `sweepHaze` takes everything but the world out of the haze before the warm-up. The sweep ran every 15 frames, so the battery's materials were compiled with fog, and again without it when they first came into view (the 1 to 7 s freezes east of the bridge).

**Why.** The opening's floors went from 31 programs built by the first view to 13, and from 137 s to 48 s of compile work by the measure above (summed; the browser runs several at once). On a walk from sim x 140 to 200 across the bridge in headless Chrome, main built 15 programs after loading, two of them ground; now one small one (12 KB). The baked ground's pixels at eight spots of the opening are the same as before to within one step of 255.

**Rejected.**
- Compiling the bake's own programs at load as well: it hides the freeze and keeps twice the compile work in the load.
- Cutting the weathered floor's own compile time: no single part of it dominates (leaving out any one function saved 0 to 2 s of 12), and calling the repeated tuft, flower and stone stamps in loops saved nothing, since the compiler unrolls them. Taking the lawn out saves over half, but the paving frays into the real lawn.
- Making the fraying cobble, the coast style and the plain road one program with the weathered floors: their code differs, and one program for all would cost every pixel of the cheap ones.

**Consequences.** A light added to the scene after the warm-up must be on `BAKE_LAYER`, or the floors get a second set of programs. A new stone style should differ in uniforms, not code; `test/stone-programs.test.ts` holds the laid floors to four programs. `node scripts/new-programs.mjs` lists what is still built on a walk and fails on a ground program. The cold load now waits for every program; on a warm shader cache they are ready at once.

**Record.** [Load-time thread](../../threads/load-time.md), [#417](https://github.com/magnevan/wizard-sim/issues/417).
