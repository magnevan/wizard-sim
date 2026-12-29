---
status: accepted
date: 2026-12-29
topic: Sim and determinism
---
# Somebody who is sent a short way looks for it in a square round the spot, not on the whole land

**Decision.** `footNear` and `wayNear` in `game/packages/sim/src/nav.ts` flood a square about the goal, the smallest of five sizes that holds both ends with 30 u to spare. Only with no way in the largest does `wayNear` look over the whole land (`wayTo`). The size follows from the two places alone, and the kept floods from the terrain and the spot, so every machine and every rollback gets the same answer.

**Why.** A wide land has 3.4 million cells. Calling a crew for the chief, the village or the barn's goblins asked for up to eleven ways at once, and each `onFoot` copied and walked the whole grid: single ticks of 65 to 213 ms where the usual one takes under 1 ms. They come from less than 60 u away.

**What it costs.** Walls that players conjure aren't seen, as with `wayTo`. A way that goes far round (over 260 u) still costs one search of the whole land, about 50 ms, once.

**Rejected.** A box round both ends that grows as they walk: what is kept would then depend on who asked first, and two machines could differ.
