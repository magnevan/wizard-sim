---
status: accepted
date: 2026-12-27
topic: Content pipeline
---
# A yard's marks are painted in the ground's own shader, from places the ground map had free

**Decision.** The ruts, puddles, wet earth, ash and straw of the [lived-in yard](../design/2026-12-27-a-yard-shows-its-days.md) are GLSL in the meadow's shader (`world/yard-ground.ts`), told where to go by four bytes a cell that lay unused beside the settled land's damp: how far the road's middle is, and how near a well, a fire or a thing with straw under it. No new texture, mesh or draw call, and the [ground cache](2026-12-03-ground-cache.md) pays for the painting once a tile.

**Not pictures laid on the ground.** Astra painted the marks as cut-out pictures too. Laid flat they would each be a see-through mesh to sort and to bend with the ground, and the same puddle would lie in every village.

**The ruts are a distance, not a mask.** A cell is 0.5 u and a rut half that, so a painted mask came out as a wide smear. A distance blends truly between cells, and a line drawn from it is as sharp as the pixel. That also showed how roads end: a road is laid in several lines, and wherever two ends met, both pairs of ruts ran right up to the point and stopped square. Now a pair runs on only into a line that goes the same way (within about 37 degrees, `RUNS_ON`) or, where both ends share one point, mostly one road cut in parts, bends less than 57 (`BENDS`); at a sharper corner or a crossing each peters out over its last 6 u, and what is left between is trampled earth. A pair that has petered out gives way to one that hasn't, so a side road leaves the ruts it joins whole.

**Fewer paths.** In `settle.mjs` people now find trodden ground nearly ten times as easy to walk (it was four), so they join a path instead of wearing one beside it, and what counts as worn is measured against the ground round it. Among houses the broad worn squares that the map lays along its roads give way to the tracks and the wagons' width (`kit-ground.ts` `buildGround`).

**Flowers at walls are wild plants.** Painted flowers in the lawn were too small to see from the game's camera, so daisies, buttercups, harebells and nettles stand there as cards from the [wild plants'](2026-12-27-wild-plants.md) sheet, in runs, within 1.7 u of a house and never on a path.

**Less bare ground as such.** `weathering.json` also lets grass come back sooner in the old wood, the dark towns and the goblins' camps (`barren`), or their yards stayed brown between the tracks.

**Limits.** A land settled before this keeps its old, broad paths until `settle.mjs` runs on it again. A camp's burning fire is placed by the room and not the scene, so its ash is drawn with it (`view3d/campfire.ts`), in every land.
