---
status: accepted
date: 2026-12-19
topic: 3D view
---
# The sun's shadow box moves in whole shadow-map texels

**Context.** Magne saw many shadows jitter while walking the opening (pin p1; not window glass). The sun and its shadow box followed the camera target continuously, so each frame's map was sampled at a different sub-texel offset and every shadow edge shimmered.

**Decision.** `view3d.ts` draw() rounds the target to whole texels along the light's own right and up axes (texel = box width / map size) before placing the sun; the along-the-light part is left alone. Box size is unchanged.

**Rejected.** Snapping in world x/z: the light is slanted, so that still leaves a sub-texel shift in light space.
