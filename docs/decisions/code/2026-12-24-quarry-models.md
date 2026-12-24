---
status: accepted
date: 2026-12-24
topic: 3D view
---
# The quarry's models: moving parts as nodes of one file, and a hammer built around a brute

**Context.** The quarry's great hammer has to swing, stand still raised, and fall on whoever stands on its slab. Its wagon has to roll and its crane's block to sway. Meshy gives one closed skin per picture, and `fit.py` only fits a whole model to a box.

**Decision.** `tools/kit/fit_quarry.py` builds the pieces that `fit.py` can't:
- **What moves is a node of its own**, in the same file as what stands still, its origin on the axle it turns about: the hammer's `arm` and `cog`, the wagon's `wheel-0` to `wheel-3` and `load`, the crane's `load`. The game turns the node and needs no other numbers.
- **The hammer is five pictures** (head, beam, post, cog, slab), so each part is whole where another hides it. A brute, the tallest body that has to fit, sets its size: the post is 5.2 u tall and the arm lifts 40 degrees, so the raised head clears a brute (3.6 u).
- **The wagon's wheels** are cut out of its one skin by where they are, and the cuts on both sides closed.
- **The slab is level with the floor.** Its hollows are pressed into the last 0.12 u over the floor, since the floor would show through anything lower.
- **The rock face's cut ends** get a picture of its own front, seen square on. Its back stays bare and must not be shown.
- **Greys are painted warmer**, in the picture: the golden hour's violet shade turned neutral grey stone navy.

The frozen trough is one model with its ice. Ice made apart and set beside the trough read as a fountain standing by itself.

**Rejected.** A skeleton for the hammer: three stiff parts need no skinning. A second, separate file for each moving part: whoever places them would have to know every offset between them. Tinting the greys by a material: the golden light is on every map, and the paint is what was wrong for it.
