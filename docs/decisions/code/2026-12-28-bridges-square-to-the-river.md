---
status: accepted
date: 2026-12-28
topic: Content pipeline
---
# Bridges on wide lands lie square to their river, at any angle

**Context.** Wide lands are laid on a grid of 2 u, and a bridge was a patch of that grid, so it lay along x or along y. Rivers wind freely, so most bridges crossed theirs askew. The user asked for freer angles, and named bending the rivers to the bridges as the second choice.

**Decision.** `region-scene.mjs` lays each bridge square to the river's line where the road meets it (over a lake, the shortest way across), centred on the water. The road bends to meet it. The scene holds a bridge as an object of its own, `{kind: deck, terrace, at, way, half}`, and the river and its banks go on under it in the grid. `compile.py` cuts that rectangle out of the ground and lays the bridge's floor there; the water and its banks run on under it, so nothing ends in a step beside the logs. Everything after that already works from floors as polygons: the room's cells of half a u, the stone sides, the planks (`kit-planks.ts` finds the deck's own direction) and the rails.

The current runs under it because the room names its bridges (`spans`, read by `sim/src/flow.ts`). Rooms without `spans` still go by the rails.

- A road's bridge is 8 u wide and a track's 6; both were 10, wider than the road they carry.
- Two roads that cross within 9 u of each other take one bridge.
- Between two bridges on one road, each point of the road goes by the nearer one, and only the stretch on a bridge is held in place.
- A road beside water leaves the water its bed: only the corners under its very middle are filled. A land with a crossroads right beside a bridge is thrown out, since its road would run back along the bridge's side and dam the river.

**Why.** Turning the bridge changes only what is near it. The bridge no longer has to fit the grid, so its length is what the water needs.

**Rejected.**
- Bending the river to the bridge: it changes its fall and every bridge below.
- Steps of 45 degrees in the grid: the edges would be staircases of half cells, and most rivers still lie between two steps.
- Finding a turned bridge from its rails, as `flow.ts` does along x and y: rails open where another road comes in, and house walls lie at any angle too.

**Consequences.** Lands dealt before this keep their old bridges until they are dealt again. Roads through one land (`trip-scene.mjs`) and hand-made maps keep their bridges as they were, but for the tones of single boards on bridges that run up the map.
