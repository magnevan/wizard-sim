---
status: accepted
date: 2026-12-27
topic: 3D view
---
# The green country's shores: round painted stones, gravel in bars, no clods

**Decision.** Along rivers, lakes and brooks of a land that has no rock of its own lie round stones cut from a sheet Astra painted (`rocks-river.json`, `textures/rocks-river.png`, made by `tools/kit/fit_rocks.py`), drawn as the pass's and the chalk hills' loose rock is (`world/kit-rocks.ts` `looseMat`). Between them the bank has bars of gravel (`riverGravel` in `world/kit-river.ts`). The target is Astra's repaint of the game's own picture of a river.

- **They are for what lies loose, not for cliffs.** A cliff's scree on the green country stays in the cliff tile's rock: grey river stones under a brown cliff would have come from somewhere else. `rockMat` (the land's own rock, null here) is therefore kept apart from `looseMat`.
- **Small stones are the same stones at 44 triangles** (`pebble`). Thousands lie at the feet of the earth steps, and at 150 triangles each a wide land's came to 870,000.
- **No clods of earth at a step's foot any more.** They were bare many-sided lumps, and beside painted stones they read as stones nobody had painted.
- **A stone in the water has a dark wet band** just over the waterline, and some have moss on top. Both are colours at the stone's corners, so they cost no texture and no other material.
- **Gravel lies where the stones gather** (`heapAt`), on the bank's own shape, corner for corner (`cutAt`), so the land's relief lifts both alike and they never cross. It thins out a pebble at a time (a discard by the sheet's light and dark), which looks strewn where a fade would look like a stain. Its sheet is laid along the shore and down over the bank: laid from above, the pebbles were drawn out down the slope and looked like cracked mud.
- **The gravel's sheet is blue-grey and its sand light.** The green country's gold light turns neutral grey into the colour of its earth, and the gravel couldn't be seen. Dark sand between the pebbles was a net of cracks.
- **Not on the lawn's own shader.** The meadow's has no texture unit left, so the gravel is a mesh of its own over the bank, a tile of the map each.

- **Only on open country with no rock of its own** (`setCountry`). The sheet stays fetched from one land to the next, so without the switch the opening's lawn stones would have changed for whoever had been in the wilds before. Lone stones on the green country's lawns (`outcrop`) are the same round ones.
- **The many small stones at the water are for the green country too.** The pass and the chalk hills have no light stones, and would have laid full blocks by the thousand.

**Not done.** The pass's and the chalk hills' shores have their own rock but no gravel and no wet band. The painting's bends in the shore and its tracks in the mud are not built.
