---
status: accepted
date: 2026-12-22
topic: Content pipeline
---
# The road lamps up to the battery are laid from the road

**Context.** The posts up the battery road stood on their own list of points, which had drifted off the road: one mid-paving, the next far out on the grass (#580). The infirmary's road also had a different stone and width from the shore road, and a leg one degree off true that left a point at its bend (#571, #572).

**Decision.** `tools/opening-paper-map/greybox.py` lays street lamps of one kind along each road's left edge, every 16 u post to post (the infirmary's last lamp carries on into the shore road), off the paving it has painted, so a road that moves takes them along. Shore road legs must run at 0, 45 or 90 degrees (asserted). The shore road's terrace is `over` (drawn last at its height, `compile.py`), so where two lawns meet beside it the edge stays straight. The infirmary's own road is widened to match and its four lamps keep their ids, which the dark-until-mended rule reads.

**Rejected.** Moving each post by hand. Making every paved terrace draw over lawn: it would have changed the court's and other scenes' edges.
