---
status: accepted
date: 2026-12-06
topic: 3D view
---
# Stonework is a profile swept along a path, with piers as jogs in that path

**Context.** Step 2 of the building kit ([thread](../../threads/building-kit.md)) needs plinths, stringcourses, sill courses, cornices, pilasters and buttresses on the volumes of [the volume model](2026-12-06-building-volumes.md). The user tunes them by hand, so they have to update as a number or a point is dragged, and they have to behave where volumes overlap.

**Decision.** In `game/packages/client/src/lab/building/trim.ts` (the panel and the moulding editor are in `src/lab/editor/building.ts`):
- One mechanism makes every course: a 2D profile (a list of `[out, up]` points) swept along a path round the volume and mitred at the bends (`sweep`). Plinth, stringcourse, sill course and cornice are the same code with different profile presets and starting heights. A cornice across a gable wall follows the wall up to the roof, so the pediment's raking moulding comes for free.
- Pilasters and buttresses are stretches of wall that stand out. A course that wraps follows the wall line out and back round them (`pathAt`); one that doesn't wrap runs straight and the piers stand over it.
- A course is cut where another volume stands at its height. The test runs 2 cm outside the wall, so a wall shared with a neighbour counts as inside it. A cut end runs 8 cm into the neighbour. So the courses of two volumes meet in the corner between them with no gap and no boolean.
- Corner piers meet on the corner's mitre: each turns the corner with its neighbour on the next wall.
- A buttress steps back at 58% of its height to 55% of its depth, with sloped tops. These numbers are fixed for now.
- Profiles are built-in presets (`PRESETS`). A building overrides one by name in its own `profiles` the first time it is edited in the moulding editor; "New from this" makes a copy under a new name. The preset stays as it was and "Reset" drops the override.
- A swept strip that is not closed has end caps that are concave polygons (a profile can be any shape). `mesh.ts` flattens a face marked `concave` onto its own plane and triangulates it there.

**Why.** One sweep and one cutting rule cover four kinds of course and every way volumes can overlap. Piers as a jog in the same path give the "wrap or pass behind" choice without a second system. The building's own `profiles` keep a drawn moulding with the building rather than changing every building that uses the preset.

**Rejected.**
- A generator per feature (one for plinths, one for cornices, one for sills): the same sweep four times.
- Boolean cutting of courses against neighbours: it loses which face belongs to which volume, as in the volume record.
- Cutting piers against neighbours precisely: a pier is just skipped when its middle is buried, which is right for the cases seen so far.

**Consequences.** The buttress steps are fixed numbers: if the user wants to tune them, they become fields on `Piers`. A pier only partly buried in a neighbour still shows whole. The profile's bevels and the wall edges are still square (bevels are on the thread's list).

**Record.** [The thread](../../threads/building-kit.md).
