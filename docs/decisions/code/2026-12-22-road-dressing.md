---
status: accepted
date: 2026-12-22
topic: Content pipeline
---
# The road's straw and thorns are the sim's own bodies, laid from the room's markers

**The straw goblins, their archetype `loose` and the cart left the road** later the same day ([why](../design/2026-12-22-four-plain-steps.md)); the thorns stand as below.

**Decision.** The fallen straw goblins and the three thorn clumps on the way to the infirmary are passive bodies of two new archetypes (`loose`, `thorns`), laid by `sim/src/road.ts` from `road-straw-<k>` and `road-thorns-<c>-<k>` markers once a wizard is near. `tools/kit/compose.py` writes those markers (and the cart) from the `road` block of `opening.world.json`, each clump by rule.

**Why.** The infirmary's knots carry the well's lesson in their tags and counts, so road vines in that pool would have changed when the well comes free. A separate archetype needs no tag: it is left out of fights (`drillBody`) and drawn by `view3d/road.ts`. The vines are grown with the infirmary's overgrowth code (`thicketVines`), standing on the road where the well's climb a cage.

**Rejected.** Scene set pieces for the clumps (the placement checks rightly refuse things on paths, and a set piece blocks walking for good once built). A wall across the road: the design wants the clump walkable round, which `tools/kit/test_road.py` holds.

**Where they grow from.** The clumps have 5, 7 and 10 knots. For the view only, the composer also marks where each grows in from (`road-edge-<c>`) and the ends of the loose runners (`road-runner-<i>-<end>`); `view3d/road.ts` holds how a runner comes over each edge (grass, parapet, rock wall). The sim never reads them, so the runners block and scratch nothing. A tipped piece is a dress object's `roll` (degrees), kept through `compile.py` to the renderer.

**Numbers.** A thorn knot and a loose straw goblin have 4 hp, so one blow of the plain blade (6, or 4.8 on a Sweep) takes each. A blow into thorns costs the wizard 2 hp, once per blow. The straw figures wear the drum's goblin model.
