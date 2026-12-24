---
status: accepted
date: 2026-12-22
topic: Content pipeline
---
# A scatter never stands a tree where it hides a road

**Context.** A grove of walk B's `g-coast` scatter stood south of the battery road, and at the game camera (which looks north and down) two wizards on the road were hidden under it.

**Decision.** `tools/kit/compile.py` `hidden_band`: a scattered tree whose crown would cover paving north of it becomes one of the scatter's shrubs, or nothing where it has none. Only grown trees (the ones with a crown in `kit.json`) are checked. The rest of the scatter stands as before. In the district and opening scenes this changes 8 `g-coast` trees: 5 in that grove (sim 266 to 277, -69 to -58) and 3 in another about 200 u west (sim 70 to 76, -20 to -6). The standalone infirmary room loses 2 woods trees beside its paths.

**Rejected.** Moving the grove by hand: the next scatter would do the same. Fading the trees more: the blossom already faded and still hid them.

**Consequences.** Hand-placed and `planting.py` trees are not checked. A scatter beside a road gets shrubs on its far-from-camera side.

**Addition (2026-12-24): a swap for woods below a road.** The rule above only looks at paving on the tree's own level. The woods south of the road from the west gate stand 3 m lower, and their 12 m pines still covered the fight there (`design/2026-12-24-the-chase-through-the-court`). A scatter can now say `"swap": {"setpiece.tree-pine": "setpiece.tree-blossom"}` with a `"swap_area"` box (corners): inside it the tall tree becomes the low one, and everything else stays as it was. Six pines of the court's `w2` change. Letting the rule look at higher roads too would have thinned the woods along the whole wall, whose trees should stay.
