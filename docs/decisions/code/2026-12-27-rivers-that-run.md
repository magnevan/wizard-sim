---
status: accepted
date: 2026-12-27
topic: 3D view
---
# Lakes and rivers get their banks and their current from the outline alone, at load

**Context.** Generated land comes on a grid of 2 u, so every shore was a staircase with a flat brown wall and a row of boulders. The water itself was the sea's: one direction for a whole body, a depth that stops growing 4 u from land, and the same marbling everywhere.

**Decision.** `game/packages/client/src/world/kit-river.ts` works all of it out from the scene's floors while a land loads, for scenes with country roads only:

- `easeShores` rounds the outline by at most 1.1 u, the same in every floor that shares it. Only the picture moves: the sim walks on the room's own cells.
- `riverSystem` solves how the water runs, on a grid of 1 u: it comes in at springs and at the map's edge, leaves at the lowest end, and nothing passes the banks (a potential flow, by conjugate gradients). That gives each point a place along and across its own river and a speed. A pool with no way out stands still.
- The shader draws its pattern in that frame, so foam and light lie along every bend. Two copies half a turn apart fade into each other, so each place moves at its own speed and nothing is stretched.
- Depth grows with the distance from the bank and the water's width. The colour is what is left of the light after that much water, over a bed of silt.
- `riverBanks` lays a sloping bank out over the water's edge, in the meadow's own material, so its grass and its light are the lawn's. Stones lie in loose heaps, and reeds stand at the brim.
- The generator puts each lake on one level (`tools/wilds/region-scene.mjs`). A lake across two shelves had a waterfall through its middle.

**Why.** Nothing new is stored in a land's file, and the lands already dealt get it too. The new shader reads about eight small textures a pixel, where the sea's works out its cells and noise as it goes.

**Rejected.** A river drawn as a ribbon along the generator's own line: the scene has lost that line by the time it is drawn, and lakes and forks have none. Painting the flow by hand: there is nobody to paint a dealt land. The sea's shader with a direction for each point: its pattern shears wherever two directions meet.

**Consequences.** `?rivers=0` (Tune, URL options, "Rivers that run") draws the old look, to compare. The opening keeps its own water. Under a bridge the current runs on, but the bridge's own side closes the view, so its opening has to be part of the bridge.
