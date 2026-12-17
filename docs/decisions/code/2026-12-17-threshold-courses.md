---
status: accepted
date: 2026-12-17
topic: Content pipeline
---
# A threshold course where two road materials meet

**Context.** In the whole-route review of walk-2026-12-17, where the yard gates' dark setts meet the roads' weathered cobble (S-03, A-01), the change of material was one hard straight line across the road.

**Decision.** `tess_layout.py thresholds()` finds every place where two laid floors of different materials meet at one height (within a kerb's width), along a line at least 1.5 u long.
- Along that line, the plainer side (weathered first, then the other weathered styles) gives up a band 0.9 u deep.
- `course_stones()` lays the band as one course of long dressed stones, 0.9 to 1.5 u long, side by side along the line: a mason's threshold.
- The course stones are unworn (w 0). They are painted in their floor's own stone, so they read as a course of that paving rather than a new material.
- A bent meeting line is laid as straight runs (cut at corners over 15°), and no stone overlaps another at a corner.
- Between two styles of the same rank, the one first by name gives way, so the result is fixed.
- `test_thresholds.py` checks that the opening's setts-to-weathered meetings each carry a course, on the weathered side, inside its floor, with no overlaps.

**Why.** A course says the change is deliberate: the threshold of a gate, a new stretch of road. It is a rule in the layout, so every meeting in every scene gets one, and new ones do too.

**Cost.** None at run time. These are stones in the existing layout texture: no meshes, nodes or draw calls. Re-laying is a little slower, since every scene re-lays when this file changes.

**Rejected.**
- A strip mesh in a trim stone: it adds a mesh and a draw call per meeting.
- A new stone material for the course: the floor shader paints every stone in its own floor's palette. A pale course would need a per-stone tone in the stone table.
