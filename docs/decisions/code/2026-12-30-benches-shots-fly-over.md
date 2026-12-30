---
status: accepted
date: 2026-12-30
topic: Content pipeline
---
# Benches that shots fly over, and ramps that end on them

**Context.** [The evening class](../design/2026-12-30-he-fights-by-your-rules.md) stands on three benches, 0.6 m each and two cells deep, and casts down over the wizard in front of them. A terrace's edge is a wall to feet and to shots, and a ramp keeps a cell and a half clear at its foot, which a bench hasn't got.

**Decision.** Both are the scene's to ask for.
- A terrace with `"shots": "over"` has edges that stop feet and not shots, as low water's banks have, when it stands less than 2 m over what is below (`low_cliff` in `tools/kit/room.py`).
- A flight takes `"landing"`, the cells kept clear past its foot, 1.5 where it isn't said (`tools/kit/compile.py`).

**Rejected.** Every low edge open to shots: rooms made before this would play differently, and cover behind a step would be gone.

**Consequences.** The sim has no heights, so a bench gives its row no cover either: whoever stands on the floor can hit them.
