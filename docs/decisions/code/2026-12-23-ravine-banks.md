---
status: accepted
date: 2026-12-23
topic: 3D view
---
# A ravine's rock is built from the bank's line, out over the water

**Context.** The kit's cliff is a flat face with columns, drawn under a terrace's open edge. Along the battery's river it read as artificial ([design](../design/2026-12-23-ravine.md)). The battery's banks are 15 to 17 m high and wind, and the sim's edge must stay where the terrace says.

**Decision.** A water terrace with `"banks": "ravine"` marks the cliff pieces that drop into it (`cliffs()` in `tools/kit/compile.py`). `game/packages/client/src/world/kit-ravine.ts` turns those lines into rock: a skirt, leaning ribs with lower shoulders, shelves, and boulders at the foot and in the river. `kit-render.ts` draws it in tiles of 48 u with the scree's broken-rock material, and `shoreAtRocks()` in `kit-water.ts` puts the foam at the rock's foot.

- The rock takes its room from the river, never from the lawn: it starts at the terrace's edge and leaves `RAVINE.gap` of open water in the middle.
- Where a bank meets built stone (a bridge, a pier) the rock stops `RAVINE.behind` short of it, and a rib closes the end.
- It is dressing. The sim blocks at the terrace's edge as before, and the mouse's ray skips the rock.
- The glass is two walls where a map has the markers `glass-brink-e` and `glass-brink-w` (`BatterySite.brink`, `raise()` in `battery-glass.ts`). Its west end is still a pure function of the clock, so the timing is unchanged.
- `freeSpot()` in `effects.ts` takes only the room's floor. Before this a Blink could land in water on any map. A long Blink still reaches the far bank.

**Why.** The bank's line already comes from the map, so moving the river moves the rock, with nothing placed by hand. The build is seeded by position, so it is the same every time.

**Rejected.** Modelled rock pieces: they repeat along a winding bank, and need fitting at each bend. Sloping the terrain itself: the sim's ground is flat levels, and you would seem able to walk down it.

**Consequences.** Tuned on drops of 15 to 17 m. The same river's banks lower down are 11 m, and 2.5 m by the coast; look at a still of any new low bank. Only the drawing knows the rock leans out, so nothing should be placed on the water within its reach.
