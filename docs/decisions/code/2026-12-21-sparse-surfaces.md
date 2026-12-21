---
status: accepted
date: 2026-12-21
topic: Sim and determinism
---
# The floor's surfaces are a list of live cells, saved sparsely

**Context.** `tickSurfaces` aged every floor cell each tick (1,390,544 in the district and the opening, wherever the party stood), and the dense kind, life and heat grids went through every rollback snapshot, restore and hash (#365, #346). Both grow with each map added.

**Decision.** `w.live` (`sim/src/surf-state.ts`) lists the cells holding water, ice or fire; `touchFloor` adds a cell when it goes from empty to lit, `tickSurfaces` ages only the list and drops cells that ran dry or were put out. The dense `w.surf` grids stay, for readers that look a cell up (the view, the sound, the stand-ins); every cell outside the list is all zero, so the list says exactly what the grids hold. The floor left `buffers()`: a snapshot carries it as one extra last entry (`encodeSurf`): the grid's cell count, the lit count, then each lit cell sorted by index (cell, life, kind, heat). Sorted, so equal worlds give equal bytes and hashes whatever order cells were lit in, and ageing order never matters (each cell is independent). `restore` clears the cells now lit and lays the saved ones back, so an earlier tick with a different lit set restores exactly; it refuses an entry whose length or cell indices don't fit (a peer's snapshot isn't trusted). `snapFits` compares that last entry by cell count, not length.

**Consequences.** An empty floor costs a tick 0 cells (gate: `surface cells` 1.39M to 0, budget now 10) and a snapshot 8 bytes of floor instead of 1.4M cells x 6 bytes. The state hash changed by construction (the floor is hashed as its lit cells), so the golden replay and the mode trails were re-recorded; hashing the old dense way over the same runs gave the old values, so no play changed. Anything that lights a cell must go through `touchFloor` (or `liveAdd`); writing `w.surf.kind` directly in the sim would never age.

**Rejected.** Chunked dirty tracking: more bookkeeping for the same result while lit cells stay few. Sorting in the live list itself: the tick doesn't need order, only the snapshot does.
