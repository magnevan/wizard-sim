---
status: accepted
date: 2026-12-22
topic: Content pipeline
---
# The way out of the graduation court is drawn in its paving, and its lawns are railed behind

**Context.** The start court [opens to the camera](../design/2026-12-22-the-opening-made-clear.md): its south ranges, gate and cloister walk are gone, and the way out has to read from the floor.

**Decision.**
- **A `ribbon`** (`tools/kit/ribbons.py`): two inlaid bands of lapis between gilt rows, along a line whose corners are turned round. Its stones are a roundel's kinds, cut out of the paving and laid the way [road glyphs](2026-12-22-roundels.md) are, so there's no new shader, material or draw call. It stops at a roundel's ring.
- **The star is the roundel `honours`**, 12.8 u across. A roundel's design may now give its own default size, ring, rows and side count, because the stones that suit 5.6 u across are slabs at 13. Three stone colours join the five: lapis, gold and pale.
- **A `round` works on a seam.** Where lawn and paving lie at one height, half the ground between the stepped edge and the arc went back to the lawn, so the edge stayed stepped. The compiler now never counts a run's own terrace as its lower side (`test_rounds.py`).
- **The lawns are railed on their far sides** (`greybox.py` `start-rail`, `guards-rail-lawn`). Without the south ranges the shortest way to the guards' yard was over the lawns, 129 u against 182, and missed the walk and the road. The railings stand past the edge of the screen from the walk.

**Rejected.** A painted strip or decal: it lies over the joints. A lapis runner of solid stone: it hides the paving and reads as a carpet. Leaving the lawns open: the young guard leads along the walk, and the straight line would leave them behind. Hedges for the railing: the yard's lawns already have it.

**Consequences.** A design wider than about 13 u needs its stones checked against the 8 a grid cell holds (`roundel-small`).
