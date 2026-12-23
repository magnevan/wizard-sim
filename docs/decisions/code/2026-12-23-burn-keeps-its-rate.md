---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# A burning body stores its burn rate, and its time left follows from it

**Context.** A new hit may never lower how hot a body burns ([design](../design/2026-12-23-burn-from-fire-alone.md)). Burn was a pool and a whole number of ticks left, its rate one divided by the other.

**Decision.** `bodies.burnRate` holds the damage a tick. `ignite` raises it to what spends the pool in time, if that is more, and `bodies.burn` (ticks left) is worked out as pool / rate, rounded up (`hit.ts`). Everything that reads `burn` as "is it alight" is unchanged, and setting it to 0 still douses. A scripted fire that sets `burn` by hand gets its rate from its pool on the next tick.

**Rejected.** Keeping only the pool and the ticks, and adding whole ticks for a weak hit. A flamethrower hits 60 times a second and adds under a tick each time: rounded down, the time left runs out under a held flame and the rate climbs without end; rounded up, the burn cools.

**Consequences.** Under a held flame the time left can stand still, so the twice-a-second burn numbers go by the world's clock instead of the time left. They now also show while the flame is held, and the damage meters count that burn, which they used to miss.
