---
status: accepted
date: 2026-12-22
topic: Content pipeline
---
# The guards' yard on the map: a wall that holds its own bank, a closed lawn

**Context.** [The gate guards' yard](../design/2026-12-22-guards-yard-by-the-main-gate.md) is a round floor sunk 0.5 m beside the main gate, with a low wall, three broad steps and a guardhouse. The first build stood the kit's gatehouse wall on the grass outside a retaining edge. It drew two rims, a pier at each of 22 bends, loose coping blocks round the floor, and steps whose lower treads were hidden from the game's camera. From the spawn the shortest walk also went over the lawn, past the main gate.

**Decision.** All of it comes from `guards_yard()` in `tools/opening-paper-map/greybox.py`.
- **The wall stands on the sunk floor, over the bank's edge**, 1.4 m from the floor and 0.9 m over the grass, so it is the retaining wall as a mason would build it, and the compiler's own edge is inside it.
- **A fence style `ringwall`** (`kit-fence.ts`, `fences.py`): broad, coped in stones, every bend mitred, piers only at ends and gates. Fewer, longer sides with piers would have been free, but read as a fort.
- **No coping block on a retaining run's bends** (`joint.corner` is gone from the compiler, the kit and the renderer). A run is mitred as one wall since [the masonry rule](2026-12-15-masonry-walls-by-rule.md), so the blocks only stuck out.
- **A terrace may give its steps a `tread`** (m). The yard's are 0.55: at 0.3 the camera, looking down the flight from its head, sees one tread.
- **The floor is `earth`**, the painted trodden-earth tile, not the orange `dirt` of the gorge path.
- **Railings close the lawns** between the start court, the guardhouse, the yard and the main gate's lodge, with an open gate for the gorge path. A railing from the start court to the great hall was tried first: it sent the shortest walk through the hall, 53.7 s against 43.4 s.
- **The opening keeps the yard whole though it straddles the court's rectangle**: `compose.py` takes `spare` names by a prefix (`guards-*`) and keeps the yard's terraces.
- **The old lane's gate is shut** (`road_gate.py` `shut`), with three dead bench machines before it.

**What it costs.** The gorge path's gate is open, so a player can still reach the steps without the main gate, north round the yard: 54.2 s against 43.4 s. `tools/kit/test_guards_yard.py` holds the shortest walk to the main gate and any other to at least 1.2 times as long. Shutting that gate would cut the courtyard off from the gorge.

**Stand-ins.** Short palings for the weapon racks and crates for the straw bales, until there are models.
