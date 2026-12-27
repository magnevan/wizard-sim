---
status: accepted
date: 2026-12-26
topic: 3D view
---
# The ground answers a rooted model by its own outline

**Context.** The old trees looked set down on the floor. Their contact shade came from the convex hull of the model's foot, which for a tree with eight roots is a dark polygon, and neither earth, grass nor paving knew where a root lay.

**Decision.** A kit piece with `"rooted": true` in `kit.json` gets the outline of what of it goes into the ground, cut from the model by `rooted()` in `tools/kit/fit_wilds.py` and written to `client/src/world/root-feet.json`. Everything round it reads that one outline:

- the baked ground (`kit-ground.ts`, through `rootField` in `world/root-feet.ts`): bare earth, fallen leaves and shade along the roots, no grass on them, and damper, darker earth under the trees. `ROOT_SOIL.on` false turns this one off, for when something else settles the ground there;
- the contact film (`kit-contact.ts`): a thin one that follows each root;
- the paving (`tess_layout.py`): stones on a root's way are left out or worn, 0.7 u out from it.

The models are sunk by `SUNK` in the same script, so the roots dive under the floor and don't end on it.

**Why.** One outline keeps the four in agreement when a tree is turned, scaled or made anew. The outlines are found once, when the model is fitted, so nothing is raycast at load.

**Rejected.** Shrinking the hull film: no size of it fits between two roots. Shrinking the Meshy models on our own machine: it tears the texture; Meshy's own remesh keeps it whole.

**Consequences.** After changing one of these models run `fit_wilds.py` and lay the scenes again (`tools/regen.mjs`). A new thing that grows out of the ground is `rooted` in `kit.json`, a line in `SUNK` and a run.
