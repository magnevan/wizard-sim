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

Not done: a lower part's roof is not cut around a turret that stands in it; valleys between two parts of the same height (a cross gable) are not joined.
