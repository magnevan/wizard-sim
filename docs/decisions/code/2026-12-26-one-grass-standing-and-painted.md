---
status: accepted
date: 2026-12-26
topic: 3D view
---
# Open country's painted and standing grass share one tuft, and a card's colour is worked out at its corners

**Context.** The [design record](../design/2026-12-26-painted-grass-like-standing-grass.md) wants no edge between them, for about what the grass cost before. The edge came from two things: thin soft blades painted beside crisp wide ones, and the sun's gold that only the lawn got (`CL_LAWN`).

**Decision** (`world/kit-ground.ts`, only in the plain country, `grOpen`, unless said).
- `grFans` lays the standing tufts' own sheet on the ground, foreshortened as the camera sees a card, instead of the three `grBomb` layers. It runs when a tile of the [ground cache](2026-12-03-ground-cache.md) is baked, so it costs a frame nothing afterwards, except round a walker, where the ground is drawn live.
- `tfK` shades a tuft in both, `tfTall` (shader) and `tallAt` (placing) give the same height at a spot, and `CL_LAWN_CARD` gives cards the lawn's gold.
- Cards are placed by distance to a path, a field's soil, paving or water (`fromBare`), not over the lawn. At the foot of trees and other things they stand as thick as in every land; thinned out there, they read as loose blobs on dark ground. A card's foot fades to the painted lawn behind it.
- For every land: the colour at a card's root is read in the vertex stage (`vMgG`), as [its light already was](2026-12-18-light-per-leaf-card.md). It is one value a tuft, and was worked out at every pixel. A tuft well out of the picture skips it, since its whole 24 u square is drawn.
- The ground cache's table packs four tiles to a vector (`tileNo`), not two. WebGL2 promises a vertex shader only 256 vectors of uniforms, and the standing grass would have needed 272. It takes 214 now, and took 251 before.

**Numbers.** Tufts within about 20 u of two road spots: 489 against 480 before, and 251 against 216. Over the whole land 61,961 against 56,253, and 58,294 against 49,089. `fromBare` takes about 65 ms at load for 3.8 million cells on one cloud core.

On the laptop (Radeon 780M, 1920 x 1080), median ms a frame, in the order run:

| | Before | New | New | Before |
|---|---|---|---|---|
| Road in sun (`landb1600073` at -20,184) | 25.3 | 33.2 | 24.8 | 25.3 |
| Road in shade (`landb1755313` at 294,225) | 21.1 | 21.5 | 21.5 | 21.9 |
| The opening's lawn (`opening-start` at 368,136) | 20.2 | 19.9 | 20.3 | 22.2 |

The 33.2 is put down to heat: the chip read 88 °C right after it, the repeat gave 24.8, and in a later pair on a chip at 90 °C main took 31.9 and the grass 31.7. Otherwise the new grass is within 1 ms of the old or faster, with equal draw calls. These runs are from before the old wood and the kinds of land were merged in.

**Traps.**
- A tuft on trodden earth mustn't take the earth's colour: `mgLawn` reads the lawn a pace in from it. The dark tufts along the road in the trial came from that.
- Clouds drift between two stills and change a spot by up to a third. `?still=1` holds them.

**Rejected.** Copying the ground's picture onto the cards alone (as Unreal's virtual textures do): the game already did, and the edge was in the shape of the blades.
