---
status: accepted
date: 2026-12-17
topic: 3D view
---
# The leaf shade's open mask is blurred once in the bake, and the lawn wears a painted grass-blade tile

**Context.** Open lawns showed circular swirl smudges at C3-00 and A-06 (walk-2026-12-17b; the Astra repaint `astra/2026-12-17c/C3-00-pair.jpg` has none). They were in the light, not the lawn's colour: the dark strokes crossed bare earth too. `leafShade` (`lab/kit-ground.ts`) read the bake's open mask (`lamp-bake.ts` `bakeContact`, alpha) through four taps 4 u out, turned at each fragment by a smooth noise (`clN(q * 0.35)`). The mask is stepped at its edge and speckled by the bake's per-texel turned ring, and taps that turn smoothly over the ground sweep that fine detail into rings round the noise's peaks. With the angle fixed the swirls went, and the speckle showed instead.

**Decision.**
- *Blur the mask once, in the bake.* `bakeContact` runs two passes (across, then down) of a 9-tap Gaussian, 1 u a step, sigma 2 u, over the alpha only; the ground reads it in one tap. That is 4 fewer texture reads per drift-shaded fragment, and two full-screen passes over the bake once per scene.
- *A painted grass-blade lawn tile* (design rule: [painted organic surfaces](../design/2026-12-17-painted-organic-surfaces.md)). Astra painted a seamless short-grass tile from a crop of the C3 repaint (source `textures/src/meadow-blades-albedo.png`). Its lime colour was matched to the old meadow tile's mean, and its light spread to the old one's, keeping Astra's strokes and 60% of its own colour variation, so the lawn's tuned hue (`lawnVary`, PR 264) is unchanged. `tools/kit/tile_check.py`: seam 1.04x, broad blotches 0.003. Same size and format as before (1024² RGB), so no added memory, draws or nodes.

**Rejected.**
- *A fixed tap angle.* No swirls, but the mask's speckle shows as mottled shade.
- *A per-fragment hash angle.* Turns the speckle into grain that shimmers as the camera moves.
- *Keeping Astra's tile colour as painted.* It reads lime beside the repaint's olive and gold, and it would undo the lawn hue already tuned.
