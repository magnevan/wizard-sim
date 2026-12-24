---
status: accepted
date: 2026-12-24
topic: 3D view
---
# The hanging ring is the armillary's own ring, and it carries its way home

**Context.** In the opening's last fight the armillary's outer ring hangs off its track with its foot in the court. The ring is knocked back up, and from then on it has to be the armillary's own again.

**Decision.** `tools/kit/fit_ring.py` builds one kit piece, `setpiece.hanging-ring`, around the armillary's own middle:
- **The ring is the armillary's mesh** (`ring-0`), not a new model, so nothing changes when one is swapped for the other. While it hangs, the armillary's `spin-0` is hidden and `spin-1`, which the bracket hangs from, stands still.
- **Its node starts where the bracket holds it**, so turning the node swings the ring. Its extras `home` and `homeTurn` are the position and rotation that lay it on its track, and whoever moves it eases to those.
- **`bracket` and `paving` are nodes of their own**: the bracket goes when the ring is home, the broken paving stays.
- **The slabs tipped up against it** are copies cut out of the paving's own model, so they have its painted cracks and edges. Slabs built from boxes with the court's picture on them read as cards at the game's distance.

**Rejected.** A new model of a ring from the picture: its engraving wouldn't be the armillary's, and the swap would show. Hiding the difference with a flash would work once, not when the ring is seen from two sides in co-op.

**Consequences.** `home` and `homeTurn` fit the armillary at rest, and `spin-0` turns by the clock: hold it at 0 while it is hidden, and start it from there, or the ring jumps at the swap. The piece has to be placed with the armillary's x, y, height and scale. A change to `armillary.py`'s outer ring needs `fit_ring.py` run again.
