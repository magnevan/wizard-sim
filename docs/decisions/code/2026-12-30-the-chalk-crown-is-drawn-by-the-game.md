---
status: accepted
date: 2026-12-30
topic: Content pipeline
---
# The crown in the chalk is a mesh of the game's, not worn ground

**Context.** The crown on the king's hill was laid as worn paths (`ground.wear`). Those have ragged edges, gravel and grass creeping in, which is right for a path. In the game's camera nobody could tell the figure from the paths beside it.

**Decision.** The generator only keeps the place free of plants, trees and paths, tilts the slope towards the camera and sets the marker `figure`. The game draws the crown there (`client/src/view3d/chalk-figure.ts`): one sheet over the ground, and a small map of how far each point is from the figure's edge. The outline is written down by hand, uneven, and the map is made with noise at two scales, so the edge wanders as a spade does. The shader paints the chalk from the land's own ground painting, the same as the roads beside it but scraped a third lighter, with trodden patches, cracks, a dark lip of cut turf of changing width, and shade under it. Tufts of the map's edge grass and a few lumps lie along the edge. It takes the clouds' shadow like the ground. The ground's own loose stones, edge grass and wild plants, which the game grows from its rules, are kept off a box round the marker (`setBald`, `world/kit-ground.ts`).

**Rejected.** Clean white strips with an even dark outline (the first version): they read at once, but as a sticker on a painted world. A painted decal: it needs a new picture, and stretches over the slope. A ground material of its own in the kit: every land would pay for it, and its edge is only as fine as the ground's grid.

**Trade-off.** The sim and the map know the figure only as a point.
