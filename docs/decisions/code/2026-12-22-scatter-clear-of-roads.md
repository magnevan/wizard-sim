---
status: accepted
date: 2026-12-22
topic: Content pipeline
---
# A scatter never stands a tree where it hides a road

**Context.** Walk B's ambush grove stood south of the battery road, and at the game camera (which looks north and down) two wizards on the road were hidden under it.

**Decision.** `tools/kit/compile.py` `hidden_band`: a scattered tree whose crown would cover paving north of it becomes one of the scatter's shrubs, or nothing. The rest of the scatter stands as before. In the district and opening scenes this changes 8 trees, all in that grove.

**Rejected.** Moving the grove by hand: the next scatter would do the same. Fading the trees more: the blossom already faded and still hid them.

**Consequences.** Hand-placed and `planting.py` trees are not checked. A scatter beside a road gets shrubs on its far-from-camera side.
