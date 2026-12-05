---
status: accepted
date: 2026-12-05
topic: 3D view
---
# Building levels that touch are parts of one building

Context: the first concept round ([the thread](../../threads/modular-buildings.md)) showed that every believable building is made of parts of different heights (a gatehouse, a hall, a kitchen wing, a lean-to porch). Painted side by side, the first slice treated each part as its own building: storeys were counted from the neighbour's roof, and every roof sloped away from the taller wall beside it. Adds to [bays and roofs](2026-12-05-building-bays-and-roofs.md).

Decided (`tools/kit/compile.py`: `building_groups`, `bays`, `roofs`):

- Building levels painted side by side are one building; each stays a part with its own `h` and roof. No new scene field: touching is the grouping.
- A part's storeys are counted from the highest ground at the whole building's foot, so a tower's windows line up with the range beside it.
- A wall that stands on a lower part of the same building is an inner wall. Its instance carries `clear` (m): the lower part's eaves plus its roof's height. The drawing leaves out openings below it. Bays don't run across the line where what the wall stands on changes.
- A roof rises only from a part's open edges (walls over the ground or over a lower part) and runs into a taller part beside it. `hip` rises from every open edge. `gable` rises only from the open edges along its ridge (`ridge`: `x` or `y`, by default the long side) and leaves a gable wall at the other ends; with one such edge it is a lean-to. A gable no longer needs a plain rectangle; `roof-gable` now means no open wall runs along the ridge.
- Three ways to find the contour rings, because each fails somewhere: a gable cuts strips off the lines of its long walls (exact planes); a part open all round uses the mitre offset as before (straight hips); only a hip part with a taller neighbour uses round offsets from its open edges, which are right but facet at the ends.

Rejected: an explicit `part of` field on the level (more to keep right in the editor, and touching already says it); roofs solved across the whole building as one straight skeleton (much more code, and the concepts' roofs are per part anyway).

Added the same day, from the hall rebuild:

- A part names its storeys from the ground up (`storeys`: `room`, `low`, `tall`, `arcade`, each optionally `kind:height`); unnamed, they are 4 m rooms as before. The compiler turns them into `st` on each wall instance (`[kind, floor m, ceiling m]`), so the drawing never works out heights itself.
- A gate is an edge override (`v: gate`), and gate overrides side by side are one bay as wide as marked: the one place a designer sets a bay's width, because an arch's width is the design. It is drawn only; walking through it waits for the gateway work in the thread.
- Roof furniture is placed by rule, not by hand: `dormers: true` (one over each bay of every wall the roof rises from), `chimneys: n` (spaced along the ridge), and a finial wherever a roof comes to a point. Placed by hand they would be the same repetitive busywork the bays removed; the rule can take a pattern later if the concepts ask for one.

Added from the other four rebuilds:

- A gable looks at what stands along each side it has no wall on. A long side against a part of its own height counts as a wall to rise from, so the two roofs meet in a valley; against a taller part it stays a lean-to, and its pitch is lowered until it tops out 0.4 m under that part's eaves (before, a deep lean-to rose past them as a sheet). A ridge end against a part as high or higher runs on into that roof by half the gable's width (two triangles: the valleys of a cross gable); an open ridge end is a gable wall and gets a finial.
- `corners: cut` on a part keeps the chamfers, so a stepped footprint draws an eight-sided tower or bay. This is the cheap answer to round and eight-sided plans: no new geometry, and the diagonals stay kit pieces (`edge.wall.chamfer`).

- A gateway is two gate bays of one part, the same width, straight across from each other: the compiler joins them with a `building.passage` and marks both arches' sections `open`; the drawing then cuts the arch out of the wall, leaves out the floor's rock side behind it (the list blind arches already use) and draws the tunnel. A gate with no partner stays a dark arch. The walk grid doesn't know the passage yet.

Added from the first blind match:

- `roof: lean` is its own kind. A `gable` now always rises from both long sides, wall or not; a `lean` leaves out a side that stands against a taller part. Inferring it failed: a porch against a range wants a lean-to, a smithy with its gable to the front beside a taller range wants a gable, and the two look the same to the compiler.
- A gable's sides are its wall lines, not its outline's bounds: where parts meet, the floor outline runs half a cell past the wall, which put a second, wrong eaves line into the roof.
- Storey kind `colonnade` (columns and an entablature before an open front). `from: m` makes a part hang: its walls start that far up, corbelled, over shade (an oriel); its cells still belong to it, so nothing else can stand under it. `dormers` takes the sides they face (`'s'`, `'ew'`; `true` is all) and `dormer: big` a larger one. `crown: lantern | bellcote | spire` stands one thing on the roof's top; `skylight: n | s | e | w` glazes a strip of one slope of a gable. `gables: timber` (passed to the roof as `v`) stands the made timber truss over each of the part's gable ends; without it a gable is stone. The renderer finds a gable as the roof's open edges that stand in one upright plane, their top over the middle, because the rakes are cut into many short edges by the roof's mesh; a gable whose one foot a neighbour cuts short keeps its whole shape.
- A ground storey that is an `arcade` or a `colonnade` is drawn hollow: the wall is cut to the arches, with a shaded walk 2.4 m deep behind (floor, back wall, ceiling). It is a drawing only; the walk grid still treats the cells as building. A gateway's tunnel is drawn in the same shade, and arches are rounded in seven steps instead of three.

Second blind match (a fresh agent, pictures only): 5 of 5 paired again, four at confidence 5 and the academy's front at 4; massing scores 4, 4, 4, 4 and 3 of 5. What it flagged and was then fixed: the gateway read as a plug (now open, shaded), arcades read as walls with holes (now hollow), the library's tower too big, the workshops' loft too close in height to the range, the front's tower squat.

Not done: a lower part's roof is not cut around a turret that stands in it; a hip part beside a gable of the same height still meets it at a seam; nothing overhangs (an oriel), and a portico is an arcade, not columns.
