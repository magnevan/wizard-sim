---
status: accepted
date: 2026-12-26
topic: Content pipeline
---
# A wide land is one room, compiled like the roads

**Decision.** `tools/wilds/region.mjs` picks the best piece of a generated land that fits a room of at most 1000 u either way: circles of roads count most, then villages, then places. `region-scene.mjs` turns it into one kit scene, which the same compiler makes into one room. The ground is a grid of cells of 2 u on shelves of 2 u; a road may only change shelf on a ramp, and the levels along all roads are solved together, so that every crossing lies on one shelf whichever way you come. Stops and finds use the same layouts as on the roads (`places.mjs`). Several villages can stand in one land: all but the first have markers of their own names, which the sim's `castFor` puts in place of the shared ones.

**Its marks.** `way-<n>` are points spread over every road, in order of their distance from the start, for whatever the director looks up along the way. They are no line: `road-<r>-<n>` and `lane-<r>-<n>` are the roads and tracks one by one, which the map draws. Its id begins with `landb1`, so that anything can tell a wide land from a road without opening its file.

**Checks.** Test wizards walk a road from end to end; here they would have to choose where to go. Instead a flood fill from the start has to reach every marker (`landFaults` in `sim/test/road-check.ts`). About one land in four has a good piece, and about three in five of those can be laid out. A failed one costs 5 s, a good one about 80 s.

**Its streams.** A stop's ground and a village's are dry, so a stream through one was cut in two, and its ends lay in the open grass. Stops now keep clear of water altogether, and a land where a stream still stops within sight, or where two run side by side, is thrown away while it is laid out, which costs 4 s. That threw away most lands with a stream near a village, so a stream is now bent round one instead: the village's own circle is pushed into the line of the stream, which keeps its width (`bent`, `wetAt`). Lakes and the sea stay where they are, with a winding shore along the village; so does the shape of the land. With that, ramps kept further from bridges and roads that may turn off behind a ramp, 33 of 54 seeds with a good piece were laid out, against 2 of 32 before; of eight built in full, seven passed every check. The same id can give another land than it did before; finished land files stay valid.

**What it costs.** A file is about 7 MB, 0.45 MB on the wire, against 3 MB for a road. The sim's time per tick didn't change measurably with the size of the room.

**Rejected.** Several rooms with loading between them: you would be sent through a gate at each border, which is the constraint this takes away. Laying each road on its own and joining them where they meet: crossings came out on different shelves.
