---
status: accepted
date: 2026-12-20
topic: 3D view
---
# The effects' shaders and rehearsal wait until after the loading screen

**Context.** A cold boot into the opening (`#opening`, Chrome's shader cache empty, laptop GPU, headless) took 110 to 150 s. Leaving out the effects' compile and the rehearsal took it to about 83 s, so they were 40 to 45% of it. The player rarely casts in the first seconds of a load, and the opening will not give every spell at the start. A radius filter on the world's materials (compile only what a mesh near the camera uses) cut nothing: the world's meshes are merged map-wide, so every material has a mesh near the spawn. Dropped.

**Decision.** With `hold` (the game's loading screen) and the `deferfx` option (on; `?deferfx=0` restores the old order), the loading screen compiles the world's programs only and skips the rehearsal. After the screen goes, `FxStage.lazyWarm` (`view3d/fx/stage.ts`) warms the effect groups one at a time, in `LAZY_ORDER` (what a fight opens with first, the elements after, arcane and earth last): `renderer.compile(group, camera, scene)` with the tiny target bound (so the program keys match the later draw), polled every 250 ms until every program reports ready, then one draw of the group into a 4 by 4 target (hidden parts shown, never culled) to upload textures. A group that is not ready after 3 minutes is left to its first real draw.

**Two things that failed first.** (1) Compiling with no target bound made programs the draw then had to make again, and one draw blocked the game for 41 s. (2) Drawing after a stall rule blocked for 66 s: a draw of a program still compiling waits for its link. Draw only once ready.

**Measured** (opening, laptop GPU, headless): the loading screen 73 s cold (was 110 to 150 s) and 29.8 s with the cache warm; the background warm-up takes about 3 minutes either way (a program reports ready slowly even when cached), and in that time no frame went over 100 ms (worst 74 to 77 ms). Casting earth three times right after the screen went showed no stall (worst frame 26 ms), but that machine's GPU driver cache was warm from earlier runs, so a first cast on a truly cold machine is unmeasured: a group still compiling when it is first cast would block for its compile.

**Left.** Order the groups by what the player has (the opening's unlocked elements) and bump an element's group when its rune is queued; compile groups two ahead; a rehearsal that runs in the background for the JS and buffers warm-up (the effects share one set of buffers with the game, so it cannot run beside it today).
