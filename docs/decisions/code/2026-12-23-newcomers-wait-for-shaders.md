---
status: accepted
date: 2026-12-23
topic: 3D view
---
# Whoever joins the scene in play waits, undrawn, until its shaders are ready

**Context.** Magne hit lag spikes while walking the opening. The spike log ([spike-log](2026-12-23-spike-log.md)), run along the whole route on the laptop (Radeon 780M, a fresh browser), found 47. Every one over 300 ms, 24 in all, had shaders compiling as something was first drawn: 1.6 s at the guards' yard (12 programs in a frame), 0.9 s at the first soldiers, 0.5 s at the wounded. The loading screen compiles what is in the scene when it ends. The people, the drum, the carts and the other props join later, as the party nears them.

Two things made it worse than it had to be:
- Everything outside the world is kept out of the morning haze, which is part of a program. A sweep did that every 15 frames, so each newcomer was compiled with haze for its first quarter second and then again without.
- With haze they also missed the programs the wardrobe had compiled for them at the load.

**Decision.** `view3d/newcomers.ts` looks each frame over everything outside the world for meshes it hasn't met. A new one is taken out of the haze before it is ever drawn. Its pictures are sent to the graphics card one a frame, and its programs, the shadow's too, are handed to the driver a few at a time. Until they are ready it is left out of the drawing: a person as a whole, anything else mesh by mesh. Bodies, which may be in the fight, and plain unlit shapes, which are mostly warnings on the ground, are handed over at once rather than queue behind scenery. A body waits a second and a half at most and scenery ten. Most wear programs that exist already and show in the frame they join. Only shapes are held back, never lights: one light fewer is another program for the whole map. Parts still hidden (sparks, a later look) are compiled after what shows.

**Measured** on the laptop (Radeon 780M, 1920x1080, twice walking speed), one build with `?newcomers=0` and without. The laptop slows down as it runs (a usual frame 34 ms at first, 50 to 60 ms later, on or off), so the runs alternate and only spikes are compared.

| Walk | Newcomers | Spikes over 300 ms | Time lost to spikes | Worst |
|---|---|---|---|---|
| S, A, B | off | 14, 15 | 11.0 s, 13.0 s | 1.9 s, 2.1 s |
| S, A, B | on, waiting 0.8 s and 3 s, one at a time | 5, 6 | 4.5 s, 4.7 s | 1.2 s, 1.2 s |
| S, A, B | on, waiting 1.5 s and 10 s, three at a time | 2, 1 | 4.9 s, 1.1 s | 0.35 s, 0.33 s |
| C, D, E | off | 16 | 10.5 s | 1.6 s |
| C, D, E | on, as built | 3 | 2.4 s | 1.5 s |

The first waits were too short: drawing something that isn't ready stops the game until it is, and at the yard the scenery behind the first program had not even been handed over. The 4.9 s was many small spikes, mostly the ground bake, that the same walk didn't have a few minutes later. The 1.5 s left is one freeze at (82, 1), with the fix or without (#737).

**Rejected.**
- Holding back a whole place until all of it is ready: the ground warnings of a fight would wait for its cart, and a place already on screen would vanish as it gained a part.
- Putting everyone in the loading screen's warm-up: a longer load for people met minutes later, and each new prop would have to be remembered.
- Handing over all of a place's programs at once, as the yard did: the driver takes them in one by one and the frame that draws them waits for all.

**Consequences.** Somebody new can appear a moment late, mostly past the screen's edge, where they join; a slow prop up to ten seconds late. New props need nothing done for them. The walk over what is outside the world costs a little every frame (`newcomers looked over` in the F7 work counts). Labs, stills and the bench have no hold, so they compile as they draw.
