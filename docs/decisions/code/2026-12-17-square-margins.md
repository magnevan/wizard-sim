---
status: accepted
date: 2026-12-17
topic: Content pipeline
---
# An open paved square's margins dressed by rule: clumps of stores at the wall foot

**Context.** The battery court's paved floor stayed bare after it was dressed with the court's formal style (code/2026-12-16-battery-dressed): no rule dressed the margins of an open paved square. The map lead asked for one: crates, barrels and racks along the inner wall foot, in clumps against the wall rather than spread out, kept clear of doors, gates, glyph lines and the walked middle, with spiked barricades only where the place is military.

**Decision.** `compile.py` has a dress rule, `along: inner-foot`. It joins a floor's wall sections end to end into runs, and walks each run in steps of about `spacing`. At each step, by `chance`, it lays a clump of `clump` pieces (3 to 5 in the battery) side by side along the face, backs to it, each overlapping the one before by 0.05 to 0.3 u and turned up to 0.3 rad. A clump starts with one `tall` piece (stacked crates, or a spiked barricade where the crates don't fit), edged along the wall up to three times to find room, followed by `low` ones (barrel, buckets, rope coil). Against a parapet, whose floor the camera looks across, it lays only `upper` pieces (a stone bench and low ones), so nothing hides the wizards. `sides` says which floor the clumps stand on: `lower` is the foot of a wall face, and `upper` is the inner side of a parapet, on the floor the parapet guards (0.6 u in, clear of the balustrade). Pieces are left out where any of these is true:
- they would be off flat ground, or on a set piece (`fits`);
- they would be within 1.5 u of a marker (2 u of a possession circle), or 1.2 u of a glyph line;
- they would be on a flight or its landing, on a vignette, or on a dress piece already laid;
- less than 3 u (`clear`) of the same floor would remain beyond them, the walked middle.

A clump left with one piece is dropped, so the rule never lays a lone piece.

A style can build on another (`extends`): its rules run after the other's. The battery's style `battery-court` is the court's formal style plus this rule, with the barricades. The court keeps `courtyard-formal`, which has no barricades.

**Why.** It is one rule at the dressing's one place, so any walled square on a future map dresses its margins by naming a style. Extending a style rather than copying it keeps the battery and the court from drifting apart. Appending the rules means the formal style's random sequence is unchanged, so the battery's earlier dressing stays where it was.

**Rejected.** Placing pieces by hand in the battery scene.

**Consequences.** The opening was recomposed and recompiled. The stores block movement like any dress piece, so the battery's room changed. `tools/kit/test_margins.py` checks the clumps, no lone pieces, the walked middle, the keep-clears and the court style. Stills: `/mnt/project-files/old-models/margins-*`.
