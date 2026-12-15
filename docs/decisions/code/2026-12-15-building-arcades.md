---
status: accepted
date: 2026-12-15
topic: 3D view
---
# Arcades and gate passages are their own volume features, cut after the windows, and walked through by mirrored pieces

**Context.** The building kit had columns under a flat beam (`colonnade`) and windows and doors cut into solid walls, but no arched open walk and no way through a range: every volume standing on the ground blocked its whole footprint in the room. The start court's south range, on the camera side, needed to become a low cloister walk (the lead's rule: low and set back on the south side), and the garth needed a gate through a range.

**Decision.** Two new volume fields, built in `game/packages/client/src/lab/building/arcade.ts`:
- `arcade: {walls?, bay, pier, thick, spring, head, hood?, impost?, keystone?}` makes the volume hollow: the chosen walls open in arches on piers down to the base, inner walls stand `thick` in and rise to the roof's underside, and each arch gets a soffit through the wall, imposts, a hood over its head and a keystone. Layout (`arcadeBays`): end piers at least the wall's thickness plus 0.15 m, the arches as near one per `bay` as divides the rest, each springing at `spring`, lowered to keep its crown 0.2 m under the wall top.
- `passages: [{id, name, wall, shift?, width, height, head, hood?, impost?, keystone?}]` runs an arched way straight through a solid volume from wall `wall` to whichever wall the way leaves by (`passageCuts`), cut on both faces, with a tunnel joining them.

The arches are cut out of the walls after `cutOpenings` (`withArches`, wired in `mesh.ts`): each wall face is matched to its plane and cut there, so windows and arches can share a volume. Courses stop at arches as at windows (`archPlaced`, used by `trim.ts`). In the scene, `compile.py` gives such a volume role `open` and lists its `solid` pieces (`walk_solids`: an arcade's piers and shut walls, a pierced volume less its ways), which `room.py` walls in instead of the footprint; a piece too slender to be set in closes on a cross, as a column does. `building-ground` now accepts flat terraces of one height together, so a cloister walk can stand on the court's paving and the cloister's ground at once.

**Why.** An arch is a hole you walk through, not a window: it needs no pane, frame or room, it runs to the ground, and the room must leave it open, so it reads better as a volume feature than as a fourth opening kind. Cutting after the windows keeps `openings.ts` untouched (another builder is extending the same compiler). The layout rules are kept simple enough to mirror in Python line for line, the same way the columns are (`building-arcade.test.ts` holds the compiled pieces to the TypeScript ones).

**Rejected.** Arches as an `Openings` kind: its placement rules (bays between piers, per-pier checks) would all need Python ports to wall the room correctly, and every window option would need an exception. The room taking the walk outline from a file the editor writes: a generated cache inside a hand-edited file. A hollow volume with passages too: a pierced arcade is not needed yet, so a volume with an arcade ignores its passages.

**Used.** start-cloister: the court's south side is a low back range behind a cloister walk (`v12`) and a gatehouse with a passage to the garth (`v13`); the garth's south range is lowered to 4.6 m behind a garth walk (`v14`). On the north road, academy-lodge is one storey (3.4 m, the wing 3.0 m), so the camera sees walkers on the road behind it.

**Consequences.** Pilasters on an arcaded wall stand where their own spacing puts them, not on the piers, so leave them off those walls. The arcade's arcaded walls take no windows (they would stand in the arches). A passage whose sides leave the volume by different walls is left out. Arches inside the arcade are not walked under in height (the sim has no heights); the roof hides walkers like any roof.

**Record.** [building kit](../../threads/building-kit.md) · [opening ranges as kit buildings](2026-12-15-opening-ranges-as-kit-buildings.md) · [columns](2026-12-07-building-columns.md)
