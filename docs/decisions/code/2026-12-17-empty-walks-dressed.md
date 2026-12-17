---
status: accepted
date: 2026-12-17
topic: Content pipeline
---
# The two empty walks dressed by recipe, and the lawn gap at the court's east gate

**Context.** The whole-route review of walk-2026-12-17 found two stretches with nothing beside the path: walk A from the court's east gate to the gorge lawn (A-07 to A-09), and the shore walk from the infirmary to the battery road (B-03 to B-05). It also found that walk A seemed to cross lawn at the court's east gate.

**Decision.**
- `planting.py` gets two stretches: `s-gate-east` and `s-shore`. Each has groves on the far side (west on the shore, two trees a group every 22 u) and drifts on the near side, all laid by the existing rules.
- `greybox.py` adds:
  - a dry-stone field wall (`fence`, style `field`) on walk A's far side past the cistern road, and one along the shore walk's east side;
  - a pair of lamps at walk A's junction with the cistern road;
  - a bench at that junction and one where the shore walk widens.
- Walk A's road line now starts at world (92, -47), the court's kerb, instead of `cEdge` (109, -47).
- These are rules and generator lines. No scene is edited by hand.

**The gap.** Walk A's road began 17 u east of the court's east gate, so 12 u of lawn lay between the court's apron and the road. Starting the road at the kerb closes most of it. About 4 u still remain: they are the court place's own lawn margin, and `compose.py` drops district ground inside a place's rectangle. Closing those needs the place's paving to run to its edge, which is a change to that place's scene. It is left for the lead to decide.

**Why on the far side.** On walk A, the walked line keeps to the road's south edge, and the junction's fillet widens the paving south. A wall on the south side stood on the walked line.

**Cost.** About +330 scene nodes, +230 meshes and +35 to +60 draw calls at stations on these walks. Each tree, wall, lamp and bench is its own piece. They are reported with the handover.
