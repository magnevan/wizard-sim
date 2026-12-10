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
- A buttress has options on `Piers`: `steps` (1 to 4 stages, default 2), `taper` (the top stage's depth as a part of the bottom's, default 0.55) and `slope` (each stage's cap drop). `tiers` (a list of `{top, depth}`: metres above the foot where a section ends, and how far it stands out; the last runs to the top) replaces `steps` and `taper` when present, so the sections are set one by one in the inspector; a new buttress starts with 3 sections to the wall top. Each stage starts under the cap of the stage below and every block has an underside. `corner` is `wrap` (default), `square` (one pier on each wall) or `diagonal` (one pier on the corner, along the line that halves it; a wrapping course goes round it: out along its near side, across its face and back along the far side, following the deepest diagonal pier at that height). The top section ends flat unless `topSlope` is set: under an eave a sloped cap reads as a mistake, and a buttress that stops short of the roof can ask for one.
- A pier's top is the lowest roof underside over its four plan corners (`roofAt` in `model.ts`), which also catches corner piers under a gable end's overhang.
- Each course and each set of piers is its own mesh (`trimParts`, keys `c:<id>` and `p:<id>`), so the view can light one when it or its card is pointed at, and pick it on a click.
- A profile is looked up in three places, in order: the building's own `profiles`, the shared library (`tools/kit/buildings/mouldings.json`, served by the `building-mouldings` routes), then the built-in presets (`PRESETS`). A building overrides a shared or built-in moulding by name in its own `profiles` the first time it is edited in the moulding editor; "Duplicate..." makes a copy under a new name. "Save to library" stores the shape in the shared library and drops the building's own copy, so the building and every other building follow the shared shape. The preset and the library stay as they were and "Reset" drops the building's override.
- Courses and piers choose their walls by edge index into the wound footprint (`walls`; all when absent). A course can repeat (`repeat` rows `every` metres apart), piers can be a set number per wall (`by: 'count'`), and a pier's top can be an absolute height (`toFrom: 'base'`). Piers stop under the roof: below the slab, and lower by depth x tan(pitch) under a sloping eave.
- A style is a named set of courses and piers in `Building.styles`. A volume with `style` wears it in place of its own courses and piers (`stoneOf`), by name, so one edit reaches every volume wearing it. Choosing "Its own" gives the volume a copy. Styles are per building for now.
- A swept strip that is not closed has end caps that are concave polygons (a profile can be any shape). `mesh.ts` flattens a face marked `concave` onto its own plane and triangulates it there.
- A course can be drawn in blocks (`dash: {width, every}`): the same sweep, run over a short stretch centred at each spacing along each straight stretch. Brackets and dentils then need no models.
- A sloped roof sits on the cornice (`roofLift` in `trim.ts`): the roof is raised until the slab's underside clears the cornice's outer top edge, and eave walls run up to it. A cornice under a plain roof was hidden or cut by the slab; lifting the roof keeps the wall heights as the user set them. `roof.sit: false` turns it off.

**Why.** One sweep and one cutting rule cover four kinds of course and every way volumes can overlap. Piers as a jog in the same path give the "wrap or pass behind" choice without a second system. The building's own `profiles` keep a drawn moulding with the building rather than changing every building that uses the preset, and the shared library lets a shape be reused when the user wants that. Wearing a style by name, not by copy, means a change is made once; the user asked for "some way of defining a prototype, and reusing".

**Rejected.**
- A generator per feature (one for plinths, one for cornices, one for sills): the same sweep four times.
- Boolean cutting of courses against neighbours: it loses which face belongs to which volume, as in the volume record.
- Copy and paste of stonework as the only reuse: the copies drift apart, and a change has to be made on each. It was built first and removed once styles replaced it.
- Cutting piers against neighbours precisely: a pier is just skipped when its middle is buried, which is right for the cases seen so far.

**Copy and paste (2026-12-07).** The clipboard lives in the browser's `localStorage` (`building.clip`), not in the building file or on the server, because it must cross buildings and tabs and needs no saving. Mouldings travel by shape, not by name: a copied course carries its moulding's points, and the target uses its own moulding of that name only if the shape matches, else keeps the shape as "<name> (copied)", since the same name can be drawn differently in another building.

**Consequences.** Walls are indices, so adding or removing a corner shifts them. A pier only partly buried in a neighbour still shows whole. The profile's bevels and the wall edges are still square (bevels are on the thread's list).

**Record.** [The thread](../../threads/building-kit.md).
