---
status: accepted
date: 2026-12-25
topic: 3D view
---
# Floors compiled ahead of the build are compiled for the lights that join later too

**Context.** The floors' programs go to the driver early in the build ([load overlap](2026-12-22-load-overlap.md)), and a lit program is compiled for the number of lights in the scene. In the opening, the lessons' burst (`teaching.ts`) adds a point light with the first frame drawn: the floors compiled for 8 point lights, and the warm-up compiled them again for 9. All 20 early programs were thrown away. The rooms for the cart fight and the ice did the same with 1 and 2 floors. That record had warned of it, but nothing checked.

**Decision.** (The stand-in is gone since [one light pool](2026-12-26-one-light-pool.md): no light joins late any more. The count of floors compiled twice stays.)
- `LATE_LIGHT` (`view3d/view3d.ts`) names the view that brings a scene's late point light. While that view isn't there yet, a dark stand-in is in the scene as `warmFirst` compiles, and is gone before anything is drawn. After a room switch the view is made or shown before the floors stand, so there is no stand-in.
- `FxStage.madeAgain` counts the floors whose early program is not the one they ended the warm-up with. A load that has any says so in the console, and `scripts/loading-check.mjs` fails, at boot and after its room switch.

**Why.** Compiled one at a time on the laptop with no shader cache, the 20 thrown-away programs took 58 s of the 241 s that the opening's 108 largest took. First loads with an empty shader cache took 148 and 141 s before (427 programs when ready), 124 and 116 s after (407); the 141 s one ran while the laptop dozed. Every program left is one main also made, to the letter, so the picture is drawn by the same code. Return loads, which Chrome's shader cache rarely helps: 134 and 111 s, against 146 and 124 s before, run in turn.

**Rejected.**
- Making the lessons' view before the floors compile: it is made from the world, which the view doesn't have while it loads.
- Not compiling the opening's floors early, as in the drum room: it wastes nothing, but gives up the head start.

**Consequences.** A new point light in a scene's own code needs its view in `LATE_LIGHT`. The check boots one scene and switches once; run it with `--room` for another scene.

**Record.** [Load-time thread](../../threads/load-time.md).
