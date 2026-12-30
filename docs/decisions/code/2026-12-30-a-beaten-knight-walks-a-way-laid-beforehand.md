---
status: accepted
date: 2026-12-30
topic: Sim and determinism
---
# A beaten knight walks a way that was laid as the land began, and looks for no other

**Decision.** `tickUp` in `game/packages/sim/src/oath-land.ts` keeps how many u along his road each beaten knight is, and walks him to the furthest bit of it that he sees, up to 13 u ahead. The roads are laid on the land's first tick. If a rock hides the road from him, he looks in the smallest square only (`wayBy` in `nav.ts`), and with no way in that he goes straight for the road.

**Why.** He used to walk from corner to corner of the road and asked `wayNear` for each. Where the next corner was far off or hidden, that flooded a wide square, or the whole land, inside one tick: a playtest saw 104 to 151 ms on landb1edbb3f as Steinar's knight set off.

**What it costs.** One who falls more than 15 u from his road with a rock between walks up against the rock. A search in the smallest square is about 33,000 cells, which the test in `oath-land.test.ts` holds him to.

**Rejected.** Spreading the search over several ticks: its half-done state would have to be in the world for rollback.
