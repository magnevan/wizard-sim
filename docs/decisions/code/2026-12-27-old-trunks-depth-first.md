---
status: accepted
date: 2026-12-27
topic: 3D view
---
# The old wood's trunks are drawn twice, their depth first

**Context.** On the laptop the old wood's spot on trip2 cost about 6 ms a frame more than the same spot without it. The profiler books its trees as foliage, which pointed at the leaves, but they have none: their crowns are above the camera. A cloud session showed where it goes. With the trunks hidden a frame took 670 ms instead of 1,004, and with their light left out 668, so nearly all of it is their light. A trunk goes up past the camera and is thinned out toward it, so a pixel there often has several trunks over it, and each had its light worked out in full, also where it was then thinned away.

**Decision.** For the batches a trunk's material becomes two (`trunkPair` in `world/tall-trunk.ts`): the first draws only depth, thinned out; the second draws where that depth is the nearest and thins nothing, so each pixel is lit once. Both put `invariant` on their position, or the depths could differ by a hair. The trunks also take a simpler soft shadow (the first 9 lookups of `clShadow`, not up to 40) and no leaf shade.

**What it gives** (cloud session, software rendering, 1280 x 720, middle of five; the trunks are the frame with them less the frame without): the trunks go from 333 to 98 ms, and the frame from 1,004 to 867. The frame without them read 671 in one run and 769 in the other, so the frames themselves don't compare. Depth first alone saved 83 ms and gave the same picture to the last pixel. The cheaper light changes the picture: sun lies on the trunks in clearer patches and they are a little brighter. The laptop hasn't timed it yet.

**Rejected.**
- Three's own narrow shadow: its edges were knife-sharp and stepped beside the soft shadows on the ground, and it turns its lookups by the pixel, which crawls in motion.
- Moving what is thinned away out of the picture by the corner: the trunks' faces are long, so they stretched across the screen, and the frame got slower.
- Leaving the shader early after the thinning: no difference here.
- Leaving out the bark's bumps: under 3% of the frame.

A trunk drawn on its own (a piece that is being cut away for a wizard) keeps the one material.
