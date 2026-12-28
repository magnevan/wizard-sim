---
status: accepted
date: 2026-12-28
topic: Netcode
---
# A world's fields are sorted once, not for every snapshot

**Decision.** `buffers()` in `game/packages/sim/src/world.ts` keeps each pool's sorted field names on the world (`World.order`) and walks them again.

**Why.** Snapshot, restore and hash all walk the fields in name order, and a page online does so many times a frame. Sorting the names each time took about 9% of its time on recorded play (200 ms link, cloud machine).

**What it rests on.** A pool gets no new fields once it is made; the whole test suite was run once with a check of that. Its arrays may be swapped, and a pool may be replaced: the arrays are read afresh, and the names again when the pool is another object.

**Rejected.** Keeping the list of arrays itself: a swapped array would be saved from its old copy without a sign. A WeakMap beside the world: the sim's source rules allow no maps.
