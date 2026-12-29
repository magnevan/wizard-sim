---
status: accepted
date: 2026-12-29
topic: Enemies
---
# The fights ahead grow only after an easy one

**Decision.** On the roads and wide lands the fights still ahead get a round bigger when the party beats one at the first try with nobody down and nobody ever under 40 % of their health in it (`TRIP.easy` in `sim/src/trip.ts`). Health is watched all through the fight, not looked at when it ends. Walking away and coming back whole doesn't make it an easy one. A crew that a game master added grows nothing when beaten, but grows with the rest, and a new one starts as big as the stops ahead are by then. A fight the party loses still makes the ones ahead smaller.

**Why.** Before, the last blow decided: a party that had been nearly beaten and healed up counted as having had it easy, and every fight reached its biggest after three or four wins ([issue 1135](https://github.com/magnevan/wizard-sim/issues/1135)). The user after that evening: "The game definitely felt a lot tougher now than last time I played it. We struggled quite a bit", and that it was "fun kind of tough" (2026-12-29). So the fights stay as they are, and only stop growing for those who are already struggling: of that evening's 34 wins, 13 would have made the next ones bigger.

**Changes** the growth rule in [the way out is closed](2026-12-26-the-way-out-is-closed.md); the rest of that record holds.

**Rejected.** Making them smaller after a narrow win: the user found the evening fun, and asked for nothing easier.
