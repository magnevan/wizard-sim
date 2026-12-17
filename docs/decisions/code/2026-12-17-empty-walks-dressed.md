---
status: accepted
date: 2026-12-17
topic: Content pipeline
---
# The two empty walks dressed by recipe, and the lawn gap at the court's east gate

**Context.** The whole-route review of walk-2026-12-17 found two stretches with nothing beside the path: walk A from the court's east gate to the gorge lawn (A-07 to A-09), and the shore walk from the infirmary to the battery road (B-03 to B-05). It also found that walk A seemed to cross lawn at the court's east gate.

**Decision.**
- `planting.py` gets two stretches: `s-gate-east` and `s-shore`. Each has groves on the far side (west on the shore, two trees a group every 22 u), and walk A has drifts on its near side, all laid by the existing rules. The shore's east strip, between the road and its wall, is too narrow for drifts.
- `greybox.py` adds:
  - a dry-stone field wall (`fence`, style `field`) on walk A's far side past the cistern road, and one along the shore walk's east side;
  - a pair of lamps at walk A's junction with the cistern road, both on its south side, east of x 110 (the court place's rectangle ends there, and `compose.py` drops district objects inside it; the north corner is the junction's fillet);
  - a bench between those lamps, and one where the shore walk widens.
- These are rules and generator lines. No scene is edited by hand.

**The gap.** It is real: about 12 u of lawn lie between the court's east kerb and walk A's road. All of it is inside the court place's rectangle (x up to 110), where the court's own scene draws the ground and `compose.py` drops the district's, so the district road can't reach it. Closing it means running the court's paving to its edge, an edit to the court's scene. It is left for the lead to decide.

**Why on the far side.** On walk A, the walked line keeps to the road's south edge, and the junction's fillet widens the paving south. A wall on the south side stood on the walked line.

**Cost.** About +330 scene nodes, +230 meshes and +35 to +60 draw calls at stations on these walks. Each tree, wall, lamp and bench is its own piece. They are reported with the handover.
