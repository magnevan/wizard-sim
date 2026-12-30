---
status: accepted
date: 2026-12-30
topic: Content pipeline
---
# A pit in the ground is a hole in the floor that its view digs

**Decision.** A terrace with `walk: false`, `shots: 'over'` and the material `hidden`, whose id begins with `t-pit`, is a pit. In the sim its cells are `o`: nobody stands there, shots fly over its edge, and unlike low water (`~`) nothing wades, freezes or splashes in it. The renderer draws no floor there and sinks the dark ground under the scene by 4 u, so whoever draws the place (`view3d/sun.ts`) has room to put a real shaft in it.

**Why not a lower terrace.** With `h: -4` the compiler builds rock cliffs round it, in the straight lines of the terrace's cells, and the ground's height under the pit's middle drops too, so everything laid out from there hangs at the wrong height.

**Why the id counts.** The harbor's quays in the opening are `hidden` floors too, and nobody digs there: sinking the ground under every hidden floor lowered it round the whole opening.

**What it costs.** The hole's own edge is a stepped polygon. The view has to cover it with its rim.
