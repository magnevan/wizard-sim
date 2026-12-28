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
- Depth grows with the distance from the bank and the water's width. The colour is what is left of the light after that much water, over a bed of painted pebbles.
- `riverBanks` lays a sloping bank out over the water's edge, in the meadow's own material, so its grass and its light are the lawn's. Stones lie in loose heaps.
- `riverDress` places the plants in thick groups with open shore between: reeds and bulrushes in the shallows, irises and sedge up the bank, lilies on water that hardly moves. They are painted cards that face the camera, one draw for each 48 u of map (`textures/water-plants.webp`, `stream-bed.webp`, painted by Astra). On chalk hills and the pass the bank and the bed take the land's colours (`land-look.ts`); the pass has only dry sedge and short reeds. The paintings load with the rest of the art, so a land never shows without them. A waterfall between two of these waters starts at its lip (`kit-fall.ts`, `river`): the flat run it has over the sea's waves showed as a torn blue strip on level water.
- Only the water's edge is see-through. Its middle is solid and drawn before the land, so nothing is painted under a lake; `clear` on the material keeps the leaf shade and the snow off both alike. The banks read their colour from the ground cache, like the lawn; a bank's own tufts are marked in their sprite number, and each works its green out for itself.
- The generator puts each lake and each spring's pool on one level (`tools/wilds/region-scene.mjs`); one across two shelves had a waterfall through its middle. Beside a road the ground stays the road's, but the water keeps to one level. How a river's own steps are laid: [a river's levels](2026-12-28-a-rivers-levels-from-its-mouth-up.md).

**Why.** Nothing new is stored in a land's file, and the lands already dealt get it too. The new shader reads about eight small textures a pixel, where the sea's works out its cells and noise as it goes.

On Magne's laptop (full size, `?rivers=0` for the old water, two runs each) a river view took 19.6 ms a frame against 23.5 before and a lake view 18.6 against 23.9; at half size 13.5 against 16.9 and 11.6 against 15.9. No phone has been timed.

A frame of 960 x 540 in a cloud session (software drawing, so only the order counts): a river 570 ms against 1095 before, a view full of lake 470 against 540, a third place 780 against 915. Banks drawn without the ground cache cost 320 ms of a lake's frame, more than the water. Loading takes about 0.5 s more on one cloud core for a wide land; the solver starts from blocks of 4 x 4 cells and stops at an error nobody can see, which cut it to a third. With the painted plants and bed, and the game as it was by then, the river took 780 against 1230 and the lake 490 against 660. Not timed on a laptop or a phone.

**Rejected.** A river drawn as a ribbon along the generator's own line: the scene has lost that line by the time it is drawn, and lakes and forks have none. Painting the flow by hand: there is nobody to paint a dealt land. The sea's shader with a direction for each point: its pattern shears wherever two directions meet.

**Consequences.** `?rivers=0` (Tune, URL options, "Rivers that run") draws the old look, to compare (on chalk and the pass it is the plain bank, not the stony one). The opening keeps its own water. Under a bridge the current runs on, but the bridge's own side closes the view, so its opening has to be part of the bridge.
