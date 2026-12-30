---
status: accepted
date: 2026-12-30
topic: Content pipeline
---
# A cliff that shots cross, up and down

**Context.** Archers stand on a cliff over the road in [the evening class](../design/2026-12-30-close-a-class-and-he-loses-it.md). A terrace's edge is a wall to shots, so their arrows stopped at their feet, and nobody below could hit them. `"shots": "over"` ([benches](2026-12-30-benches-shots-fly-over.md)) opens only edges under 2 m, and this cliff is two shelves high.

**Decision.** A terrace with `"shots": "down"` has edges of any height that stop feet and not shots (`low_cliff` in `tools/kit/room.py`). On the generated lands the corners that `cliffAt` lifts are a ground of their own for it, drawn as the open ground is (`region-scene.mjs`, `ledge`).

**Rejected.** A cliff one shelf high: it read as a kerb beside the mine's benches. Raising the 2 m limit for all: banks and benches made before would play differently.

**Consequences.** It works both ways, since the sim has no heights: a spell from the road reaches the archers too.
