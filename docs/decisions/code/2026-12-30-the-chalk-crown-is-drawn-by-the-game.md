---
status: accepted
date: 2026-12-30
topic: Content pipeline
---
# The crown in the chalk is a mesh of the game's, not worn ground

**Context.** The crown on the king's hill was laid as worn paths (`ground.wear`). Those have ragged edges, gravel and grass creeping in, which is right for a path. In the game's camera nobody could tell the figure from the paths beside it.

**Decision.** The generator only keeps the place free of plants, trees and paths, tilts the slope towards the camera and sets the marker `figure`. The game draws the crown there (`client/src/view3d/oath-land.ts`, `CROWN`): strips of clean white laid over the ground in small squares, with a thin dark edge of cut turf. The ground's own loose stones, edge grass and wild plants, which the game grows from its rules, are kept off a box round the marker (`setBald`, `world/kit-ground.ts`).

**Rejected.** A painted decal: it needs a new picture, and stretches over the slope. A ground material of its own in the kit: every land would pay for it, and its edge is only as fine as the ground's grid.

**Trade-off.** The sim and the map know the figure only as a point.
