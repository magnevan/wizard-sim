---
status: accepted
date: 2026-12-27
topic: 3D view
---
# The pass's cliffs are laid from a rock of their own, in parts that fit its bends

**Decision.** On the mountain pass a cliff face is laid from `cliff-run-beds`, a run of tilted beds with a broken top, made from Astra's crag and fitted to `cliff-run`'s box (`tools/kit/fit_cliff_beds.py`). Every other land keeps `cliff-run`. The target is Astra's repaint of the game's own picture.

- **Only the pass loads it** (`view3d/kit-art-for.ts`), in place of the other rock, so no land holds both.
- **A copy shows a part of the run, not all of it squeezed** (`runPart`, `world/kit-cliff.ts`). The faces on the lands are 3 m high and bend every few metres, so each straight got a 26 u model pressed into 5 to 10 u. The old rock's crags bear that. Beds turned into a row of upright spikes. The model file now holds the run whole and cut into halves, thirds and sixths, and a copy takes the part that has to be squeezed or drawn out least. It draws fewer triangles this way.
- **The parts are cut in the Blender script, each closed and rounded at its ends.** Cut in the game, an end was a torn shell with the ground showing through. Closed with a flat cut, it read as a sawn plank at every bend. The face now curves back over the last stretch of each end, and neighbours overlap a little.
- **Behind the edge the rock stays under the turf** (`roof` in the script): thin tips of beds came up through the grass there.
- **The shade a rock throws on the floor's side** (`cliffViews`) reads the same part, or it would draw the outline of another rock.
- **The top stands a little out of the turf** (`BEDS_TALL`), so the blocks along the edge break up its line. Kept under the edge like the old rock, they left a bare strip along the whole cliff. Setting the rock further back to close the strip put it behind the floor's own side.
- **What shows between rock and turf is dark earth,** the colour of the steps' faces. It was near black slate, which read as a hole. That goes for the whole side of a floor on the pass (`inLandRock`'s `soil`).
