---
status: accepted
date: 2026-12-03
topic: 3D view
---
# The floors' painted colour is baked into a cache round the camera, and the ground shaders take no derivatives in branches

**Context.** The infirmary ran at about 23 fps idle at 1920 x 1080 (the user saw 24). Measured on the GPU (in-page A/B, median of 4): the frame was about 40 ms and the floors' procedural shaders (`kit-ground.ts` GROUND_GLSL: the lawn's hex tiling, tufts, three stamped-tuft loops, two flower loops, the bare earth with its stone loops; `kit-stones.ts`: the laid stones' search plus the lawn and earth between them) took about 25 ms of it, the margin grass another 6 (each card ran the whole lawn per pixel for a colour that is constant per card). The shadow pass took 0.4 ms and triangles barely mattered: it was fill.

**Decision.**
- `lab/ground-cache.ts` (`GroundCache`, run by `View3D.bakeGround` before each render): the costly floors (meadow, weathered and laid stones, sand, earth) draw straight down into a texture round the camera, 4 u tiles in 18 x 13 slots (72 x 52 u), at about the screen's density (57 x 40 texels a u at 1080p; across and in depth apart, since the camera foreshortens depth), 8-bit (colour square-root encoded, the floor's height in alpha), with an aux half (a laid stone's bevel normal, the long grass's sheen strength, wet sand, the stamped tufts' factor). A table in uniforms says which tile each slot holds; a pixel whose tile isn't baked, whose height doesn't match (a floor over another), or where someone parts the grass runs the full shader. A new scene bakes the whole window; walking bakes at most 6 tiles a frame, nearest first.
- What stays live: lighting, shadows, clouds and decals (the colour is captured before them), the sheen on long grass (from the aux mask), the grass parting round walkers. What doesn't: the stamped tufts' lean in the wind (`grTuftWind` 0 while the cache is on, so live and baked tufts agree where they meet). `?groundbake=0` (Tune › URL options › Ground cache) turns the cache off to compare.
- The margin and foot grass take their root colour from the cache (divided by the baked tufts' factor) where it holds the meadow.
- The ground shaders take their screen derivatives once at the top (`grDx`/`grDy`, `stDx`/`stDy`) and use `textureGrad`/`textureLod` inside. Direct3D (ANGLE, every Windows browser) can't skip a branch that derives inside it, so it ran both sides of every branch: the cache's, the earth skip's, the empty loops'.
- The ground's three per-cell maps share one texture in bands (`grMap`: map, dirt, flowers' spill); the cache added a sampler to the laid stones' shader, which was already at the 16 texture units Direct3D allows.

**Why.** Measured at 1080p in the infirmary's start: about 40 ms to 18–19 ms (with the cache off, the derivative and skip fixes alone give about 31–33 ms). With the cache on and off at the same moment the pictures differ by about 2/255 on average in the infirmary, 0.2 in the court and 1 in the practice ground; the baked ground is slightly softer on fine lines (stone cracks).

**Rejected.** Baking the whole map once (several GB-scale textures at screen density); 40 texels a u both ways (visibly soft at the bottom of the screen, which shows the ground at up to 62 px a u across); half-float targets (more memory, no better); a sampler for the table (over the 16 units); keeping the tufts' wind live everywhere (it needs the whole tuft loop per pixel, the cost the cache removes).

**Consequences.** About 67 MB of GPU memory at 1080p (it scales with the screen height). A change to the ground that isn't a new scene (a painted floor in the editor, a changed ground map) must call `GroundCache.invalidate()`. Lab pages without a `GroundCache` draw the floors live as before. Left for later, each a look trade-off: 2x instead of 4x multisampling (1.25 ms; none saves 3.7), a tighter or smaller shadow map (the pass is now 1.9 ms), LoDs for the Meshy models (2.1 ms, 2.6 M triangles), a render-scale option (0.75 saves 5.6 ms).
