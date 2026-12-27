---
status: accepted
date: 2026-12-27
topic: World, map and story
---
# On a wide land the day goes by the ground covered

**Context.** Both the light and the game master's free spots went by how far along the road the foremost wizard had been. A [wide land](2026-12-26-wide-lands.md) has no one road: its road markers lie along all of them, in the order of how far each is from the start. In the first evening on one, cutting across the land brought dusk within 80 s and closed all spots but the last ([#998](https://github.com/magnevan/wizard-sim/issues/998)).

**Decision.** On a wide land the day moves on as the party walks, wherever they go: a whole day is as much walking as all the land's roads are long, taken as the party's average. Kiting round in a fight doesn't count, as for [tiredness](../../../game/packages/sim/src/tired.ts), whose measure it is. A crew can be added anywhere out of the players' sight, also behind them. A road through the wilds keeps its rule: there the place on it is the hour.

**Why.** You choose where to go on a wide land, so no place on it can stand for an hour. Walking does, and it can't jump.

**Also.** A move travels in one byte with five bits for the spot, so a land with more than 32 road markers offers every second or third of them ([#999](https://github.com/magnevan/wizard-sim/issues/999)). A second byte would have changed the input every peer sends each tick.

**Trade-off.** Two players who split up move the day at the pace of their average, and a party that stands still keeps its light.
