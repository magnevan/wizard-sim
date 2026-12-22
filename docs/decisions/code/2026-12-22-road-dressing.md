---
status: accepted
date: 2026-12-22
topic: Content pipeline
---
# The road's straw and thorns are the sim's own bodies, laid from the room's markers

**Decision.** The fallen straw goblins and the three thorn clumps on the way to the infirmary are passive bodies of two new archetypes (`loose`, `thorns`), laid by `sim/src/road.ts` from `road-straw-<k>` and `road-thorns-<c>-<k>` markers once a wizard is near. `tools/kit/compose.py` writes those markers (and the cart) from the `road` block of `opening.world.json`, each clump by rule.

**Why.** The infirmary's knots carry the well's lesson in their tags and counts, so road vines in that pool would have changed when the well comes free. A separate archetype needs no tag: it is left out of fights (`drillBody`) and drawn by `view3d/road.ts`. The vines are grown with the infirmary's overgrowth code (`thicketVines`), standing on the road where the well's climb a cage.

**Rejected.** Scene set pieces for the clumps (the placement checks rightly refuse things on paths, and a set piece blocks walking for good once built). A wall across the road: the design wants the clump walkable round, which `tools/kit/test_road.py` holds.

**Numbers.** A thorn knot and a loose straw goblin have 4 hp, so one blow of the plain blade (6, or 4.8 on a Sweep) takes each. A blow into thorns costs the wizard 2 hp, once per blow. The straw figures are stand-ins until the yard's straw goblin model exists.
