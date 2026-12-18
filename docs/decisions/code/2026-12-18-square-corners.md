---
status: accepted
date: 2026-12-18
topic: Content pipeline
---
# An open square's corners and a wide flight's cheeks are dressed by rule

**Context.** The walk of 2026-12-18b (project files `walk-2026-12-18b/gaps.md`, gap 3; issue #301) found the court's square, the grand stair to the great hall and the sea stair as big fields of bare paving that wash out nearly white in the golden light. The Astra target for the square (`court-dressing-2026-12-18/astra-1-square-pair.jpg`) puts a small tree, a bench and pots of lavender at the square's open corners. Measured against that target, the lit paving is no brighter (top-quartile colour about 236/200/147 in both, the same stone contrast), so the washout is emptiness and missing shade, not the stone's colour, and the fix is dressing, not albedo.

**Decision.** Two dress rules in `compile.py`, on the court's `court-everyday` style (`kit.json`):
- `at: square-corner`: on each walkable level of a paved mat, the outline is simplified (0.75 cells) and every convex corner with an inside angle in `angle`, both sides at least `min_side` cells and both guarded drops (a parapet or retaining wall along 0.6 of their length, so never a building's face, steps or a kerb), and at least `clear` cells from buildings, flights and path mouths, gets a group: `tree` on the corner's bisector `inset` cells from each edge, a `seat` against the longer edge beside it facing the square, a `pots` piece past the seat's far end and one along the other edge. The tree is `dress.shade-tub`, a grown lemon tree (`plant-lemon-tree`, 3.4 m, in a code-drawn 1.1 m stone tub) broad enough to throw real shade. With `mid_min`, a guarded side at least that many cells long also gets the tree at its middle with a seat each side (the lead's round 1 check: the court's square is about 1.75 times the target's, so its long south parapet stayed empty between the corners). Every piece of a group passes `ok_at` (in scope, off a flight's path, out of the ways) and `fits`; a piece that would stand on one already put (a bench of `along: view`, a lamp) is taken back, and a tree that can't stand drops its whole group.
- `at: flight-cheek`: a flight at least `min_w` cells wide (not a ramp) gets an `urn` on every `every`-th pier of each cheek and on each foot newel (heights from the renderer's cheek piers in `kit-render.ts`: 0.85 of a joint pier on the slope, the foot newel at 1.25), never on a tread, and a pair of `lamp` on its head landing and on its foot landing, `out` cells beyond the cheek and `back` cells onto the landing, only where both of the pair stand on paving (`off-path`), clear of what already stands there (the flight's planters), and pass `fits` and `ok_at`; else neither. The urns' heights assume the made balustrade and pier art the renderer draws on cheeks.

**Rejected.**
- Darkening the court's cobble palette: the measurements above show it already matches the target; it would also change every cobble floor on the map.
- Hand-placed groups in `court.scene.json`: lost when the square's outline moves, and no help to the next square.
- Trees across the square's middle: the square is a fight ground and stays open.
- Lamps or urns on the treads, or a lamp on only one side of a landing.

**Consequences.** Any paved level dressed with a style holding these rules gets the same groups wherever its outline makes such a corner, so a new square or stair needs only the style. In the court that is the square's south corners and the middle of its south parapet, the event plaza's south-west corner and the quay's corner; the hall stair, the sea stair, the west road stair and the cliff steps get cheek urns, and the hall stair and the sea stair's head get lamps.
