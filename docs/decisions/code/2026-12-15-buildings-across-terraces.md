---
status: accepted
date: 2026-12-15
topic: 3D view
---
# A building may stand across terrace levels: it keeps its main terrace and gets footings down to lower ground

**Context.** compile.py refused a building unless its whole ground floor lay on one flat terrace. On the opening map, halls had their volumes stopped about 0.3 m short of a terrace's cut corner by hand, and nothing could step down a slope or straddle two levels. The map lead asked for buildings that do ([thread](../../threads/building-kit.md)).

**Decision.**
- `tools/kit/compile.py` `buildings()` measures how much of the ground floor lies on each terrace. The building must be wholly on terraces of some level (`building-ground` now means partly off them: over a flight, a gap or the map's edge). It stands at the height of the terrace under most of it, the higher one on a tie.
- Each ground volume (a block or a landing, grown feature parts included) over a terrace lower than that gets a drop: the main height less the lowest terrace under it. The instance carries these as `footings: {volume id: metres}`.
- `lab/building/features.ts` `footings()` turns them into blocks of the volume's outline from the lower ground up to its base, wearing the volume's plinth at their own foot. `place.ts buildingGroup` adds them for the game (`view3d/kit-buildings.ts`, one merged copy per set of footings) and for the map editor's scene view.
- A volume over a higher terrace is simply buried in it from below. Room walls are unchanged: the sim has no heights, and the outlines still block.

**Why.** Keeping the building at one height keeps its roofline, doors, windows and landings where the file puts them. A footing reads as the basement storey a hall shows on a falling site, and it costs nothing in the building file: the scene decides it.

**Rejected.**
- Standing the building on the lowest terrace under it: a corner over a cut corner would sink a whole hall by a terrace step.
- Lowering the volumes' bases: windows and doors are placed from the base, so they would sink with it.
- Cutting the terrace edge pieces (parapets, retaining walls) under the building: they stand inside its walls and don't show.

**Consequences.**
- A landing over lower ground keeps its steps at the main level, so its stairs stop short of the ground below. A porch belongs on the main terrace.
- The building's own view (building mode) shows no footings: they come from the scene.
- A building over water gets a footing down to the water's level, as a quay wall would.
- An open volume (an arcade or a range with gate passages) over lower ground gets a footing under its whole outline, a podium its piers stand on, rather than one under each pier: footings follow a volume's outline. Its piers' share of the ground still decides the main terrace. In the game the walk under it stays at the lower ground's height, so an arcade belongs across a step only at its end bays.

**Record.** [The thread](../../threads/building-kit.md).
