---
status: accepted
date: 2027-01-02
topic: Tools, checks and tests
---
# Pressure in a fight is what ordinary next seconds would cost

**Context.** The user wanted a fight drawn as a curve of danger over time. Their own first guess, the chance of dying within some seconds, can't tell 10 health left from 90, hangs on the cutoff, and depends on what the player does.

**Decision.** `game/tools/pressure/` copies the sim every second and plays the next six seconds 48 times as an ordinary wizard who doesn't look ahead (`ordinary.ts`). Pressure is the share of the remaining health those futures cost, averaged over one to six seconds ahead (`measure.js`).

**Why.** It ranks the seconds before a big loss above the calm ones 83 % of the time in the user's 32 rated fights. It falls smoothly with health, has no hard edge at six seconds, and an arrow you can dodge still counts, as some futures don't dodge it.

**Rejected.**
- The chance of dying (76 %): says nothing between 10 and 90 health.
- A sum of weights for enemies, distance and health (75 %), and Left 4 Dead's intensity (74 %): cheaper, and no better than the chance of dying. The number of enemies alone is at 65 %.
- Only the best of the futures, as a good player would do: it predicts as well (84 %), but arrows that can be dodged vanish from it. It is kept as a second number, so the distance shows what skill carries.

**Consequences.** It needs a replay played back on the build it came from. The height depends on who counts as ordinary, the shape hardly. It measures danger, not what a player feels, and whether the two agree waits for the user's own drawn curves.

**Record.** [The exploration](../../explorations/2027-01-02-pressure-in-fights.md).
