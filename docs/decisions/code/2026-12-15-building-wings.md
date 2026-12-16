---
status: accepted
date: 2026-12-15
topic: 3D view
---
# Footprints that bend inward are drawn as overlapping wings

**Context.** A volume's roof, courses and openings assume a convex footprint, so an L, T or U range or a range with a notch had to be split into volumes by hand. Building mode only warned "bends inward: the roof will be wrong". The map lead asked for such ranges without hand splitting ([thread](../../threads/building-kit.md)).

**Decision.** In `game/packages/client/src/lab/building/wings.ts`, called from `features.ts expand`:
- **Splitting.** A footprint whose walls all meet at right angles, in its own frame (along its longest wall), is covered by the fewest of its largest rectangles. Each wall coordinate cuts the outline into grid cells, and every rectangle of inside cells that no larger one holds is a candidate. The largest are taken until every cell is covered, then any the others already cover are dropped again. An L gives two wings, each the whole length of its arm, overlapping at the corner. A T gives two and a U three. A front notch gives a back strip and the two blocks either side.
- **Each wing** is a plain convex volume `<id>~wing~<n>` with `of` set. It wears the volume's roof, and an A roof runs along the wing's own length, so two wings' roofs cross in a valley. Its windows, doors, courses, piers and steps that named walls keep only the wing's walls lying along those walls of the outline (`wallsAlong`). Sets on every wall stay on every wall; a window that lands inside another wing is dropped by the existing check in `openings.ts`. Dormer sets lose their wall choice and go on every eave wall.
- **Features on such a volume.** Towers and porches follow the outline as before, and a porch's door moves onto the wing whose wall holds it. Ridge and gable chimneys grow on each wing. Cross gables, a raised ridge and chimneys on a slope need the volume's own roof, so they are left out, and the panel says so.
- **The editor** draws the wings and picks them as the volume. Its walls can still be pushed (`model.ts pushEdge` accepts any outline that doesn't cross itself once it bends inward). Its note says how many wings it is drawn as, and still warns for an outline that bends at another angle.
- **compile.py** keeps the outline whole: it already blocks with the union of outlines, so nothing changes there except that `building_features.py` skips cross gables on such volumes, as `features.ts` does. A footing for the volume (`footings`) is drawn under each wing.

**Why.**
- Overlapping maximal rectangles give each arm a full-length roof whose ends are the outline's own gables, and the roofs meet in a valley. A disjoint split would leave a gable end standing in the middle of the other roof.
- Reusing plain volumes keeps every other rule (cornice, windows, finials, footings) working with no new geometry.

**Rejected.**
- A true straight-skeleton roof over any polygon: right for hips but a large new piece of geometry, and the kit's A roofs, dormers and gables all assume planes per wall.
- Splitting into disjoint convex pieces (a triangulation or a cut at each inward corner): inner gables then show above the neighbouring roof.
- Splitting in the file: the outline would stop being one thing to move and push.

**Consequences.**
- An outline that bends at other angles is still the user's to split.
- Where a wing's gable end lies in another wing's slope it shows as a plain gable, without its raking cornice: the cornice is left off a gable wall standing inside another volume.
- A window set spread along a wall that two wings share is spread along each wing's wall, so spacing can change at the corner.

**Record.** [The thread](../../threads/building-kit.md). Demo: `tools/kit/buildings/wings-demo.building.json`.
