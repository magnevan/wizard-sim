---
status: accepted
date: 2026-12-07
topic: 3D view
---
# Roof extras follow the roof's own faces: capping and finials from shared edges, dormers checked against the surface

**Context.** Step 2 of the building kit ([thread](../../threads/building-kit.md)) needs ridge capping, finials and dormers on the sloped roofs of [the volume model](2026-12-06-building-volumes.md). They have to stay on the roof when the volume, its pitch or its cornice changes ([stonework](2026-12-06-building-stonework.md) lifts the roof onto a cornice).

**Decision.** In `game/packages/client/src/lab/building/roofs.ts` (the panel is in `src/lab/editor/building.ts`):
- Ridges and hips are not computed separately. `roofLines` takes the roof's top faces from `shell` (with the same `roofLift`) and finds each stretch that two of them share. A line that is level is a ridge, one that climbs is a hip. Capping (`roof.cap`, metres wide) is swept along each line, sunk a little into the roof.
- Finials (`roof.finial`, metres tall) stand where a ridge has one open end (a gable end, set in 0.25 m or half the ridge, whichever is less) and where three or more hips meet at a point with every hip running down from it (a spire's tip). A hip roof's ridge ends get none. A point inside another volume (`buriedIn`: within its footprint and under its roof or wall top) gets none, so a roof that runs into a neighbour has no finial there. A dormer's finial is 0.6 of the main one.
- Dormers (`roof.dormers`) are gable fronts evenly along each eave wall, each `back` metres in from the wall line, its roof running back into the main slope. Each is checked against the main roof surface (`roofAt`): its base corners and the point where its ridge meets the slope must lie on the wall's own plane (within 3 cm), and its front must not be inside another volume. A dormer that fails is left out.
- Each kind is its own mesh (`roofParts`: `r:cap`, `r:finial`, `d:<id>`), so the view can light and pick them as it does stonework. Capping and dormer roofing use the roof material, the rest the wall's.
- Pinnacles (`Piers.pinnacle`, metres above the wall top; in `trim.ts`, part of the pier's mesh `p:<id>`): on each pier that reaches the wall top, a block, pyramid cap and the roofs' finial stand on the cornice above it. The block is as wide as the pier, reaches out as far as the cornice wrapped round the pier or the roof's edge, whichever is further, and a little back into the wall, so the roof's edge runs into its sides and needs no cutting. A diagonal corner pier gets a diagonal one, a wrapped corner pier one over the corner; piers that stop short of the wall top carry none. The user chose this on 2026-12-07 from the concept picture, where the pinnacles sit above the cornice and the eave dies into them.
- The finial is procedural for now: a block, a collar and a spire (`finial`), until made models exist.

**Why.** The roof's top faces are already what is drawn, so lines taken from them cannot drift from it when a pitch, a lean or a lift changes, and hips need no extra rules. The surface test uses the same `roofAt` that stops piers under the eave. Leaving a bad dormer out is simple and shows the problem at once; the numbers can then be changed.

**Rejected.**
- Ridge and hip lines computed from the footprint and pitch: a second copy of the roof's geometry, to be kept in step with leaning roofs and the cornice lift.
- Clipping a dormer to the slope where it does not fit: a dormer passing a ridge or a hip needs a cut roof and valleys; a skipped one is honest.
- A pinnacle standing on the slim pier shaft: the shaft would have to stick out past the roof's edge.

**Consequences.** Changing the count, width or setback can drop dormers without a message. A dormer's side walls are triangles running back to the slope, so they only fit a plain pitched slope. Cresting and chimney stacks are not done. Finials are placeholders.

**Record.** [The thread](../../threads/building-kit.md).
