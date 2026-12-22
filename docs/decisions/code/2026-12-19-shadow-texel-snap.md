---
status: accepted
date: 2026-12-19
topic: 3D view
---
# The sun's shadow box moves in whole shadow-map texels

**Context.** Magne saw many shadows jitter while walking the opening (pin p1; not window glass). The sun and its shadow box followed the camera target continuously, so each frame's map was sampled at a different sub-texel offset and every shadow edge shimmered.

**Decision.** `view3d.ts` draw() rounds the target to whole texels along the light's own right and up axes (texel = box width / map size) before placing the sun; the along-the-light part is left alone. Box size is unchanged.

**Rejected.** Snapping in world x/z: the light is slanted, so that still leaves a sub-texel shift in light space.

## Keep the filter steady as well

Even with the map snapped, the shadow filter rotated its samples according to the screen pixel. Walking moved each stone through different patterns. The sun direction for leaf shade also mixed the snapped sun with the unsnapped target. Both now use the same snapped target.

In `kit-ground.ts`, the wide filters vary their angle smoothly with world position. The lawn uses the grass coordinates and other surfaces include height so the pattern varies up walls. A single fixed angle on a wide disc would repeat thin casters as [ghost images](2026-12-18-steady-soft-shadow.md). The narrow five-sample filter can use a fixed angle. The map resolution and sample counts stay the same.

**Later.** Superseded for the filter angle by [fixed angles and a blended tight and wide shadow](2026-12-22-smooth-soft-shadow.md).
