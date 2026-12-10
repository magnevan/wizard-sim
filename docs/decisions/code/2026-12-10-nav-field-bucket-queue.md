---
status: accepted
date: 2026-12-10
topic: Sim and determinism
---
# Enemy nav fields: a bucket queue, the room's rock marked once, and the seats rebuilt on staggered ticks

**Context.** Issue #55: with four wizards in the court, the sim step spiked once every 18 ticks (the 0.3 s nav rebuild in `game/packages/sim/src/nav.ts`). The court's grid is 408 x 324 cells, and each rebuild re-marked the room's 1,562 rock segments (about 6 ms) and then flooded four Dijkstra fields over a binary heap, all on one tick. Headless (`court-horde` bench, node), that tick took 18-24 ms against a 0.3 ms median; in Chrome under the CPU profiler it showed as 120-138 ms.

**Decision.** Three changes in `nav.ts`:
- `dijkstra` uses Dial's bucket queue (a ring of buckets, one per distance, bigger than the dearest edge) instead of the binary heap. Shortest distances are unique, so the field is bit-identical whatever order cells settle in.
- `terrainRock` keeps the room's own rock marks outside world state (one entry, keyed by the terrain object, the grid and `STRUCT.wallThickness`) and `rebuildBlocked` copies it in, marking only spell walls and barriers each time. The grid in state is unchanged.
- `tickNav` rebuilds the seats' fields on staggered ticks: seat 0 when the timer wraps, seat s `s * floor(T(0.3) / MAX_SEATS)` ticks later (0, 4, 8, 12), the blocked grid rebuilt just before the first field of a tick. Each field still refreshes every 0.3 s.

**Why.** The first two keep every hash and cut the spike to about 7 ms; the stagger takes it to about 2-3 ms (one field a tick). Measured on `bench/court-horde.json`, 1,800 ticks, node: before, 100 ticks over 3 ms at 18-24 ms each, p99 24 ms, 2.6 s in all; after, the nav ticks at 2-4 ms, p99 3.5 ms, 1.4 s in all.

**Rejected.** Stopping the flood once every enemy's cell is settled (the field is world state and read by enemies that move or spawn before the next rebuild, so unreached cells would steer them wrong). Skipping a seat whose wizard and walls haven't moved (a seat that was empty during a wall change keeps an old field that would pass the check; telling them apart needs new state). Rebuilding one seat per 0.3 s on its own longer period (fields go staler).

**Consequences.** The stagger moves when seats 1-3's fields refresh, so multi-seat runs play slightly differently: the golden hash and the mode hash trails were re-recorded. One-seat runs are unchanged (seat 0 keeps its ticks). A fresh world's seats 1-3 get their first field 4-12 ticks in rather than on tick 0. If rooms grow much past the court, the single field per tick is the next cost; spreading one field over several ticks would need its queue in world state.

**Record.** [Issue #55](https://github.com/magnevan/wizard-sim/issues/55).
