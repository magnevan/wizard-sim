---
status: proposed
date: 2026-12-26
topic: Sound
---
# Now and then one thing is heard out in the quiet land

**Decision.** Walking a generated land with nobody to fight was silent apart from your own steps. Now every 4 to 11 seconds one thing sounds somewhere around you, and then it is still again: a songbird or an insect over a meadow, a woodpecker, a pigeon, a jay or a creaking bough under trees, a breath of wind in the leaves of either, an owl, a cricket or a far fox from dusk on. It is never the same kind twice running, it stops with an enemy within 20 units, and it never comes from open water or a town's paving.

**Why.** Earlier background sounds were beds that played all the time; the user heard "white noise" and "a river" in them (`ambience`, [#38](https://github.com/magnevan/wizard-sim/issues/38)). Single sounds with silence between them can be recognised, and can't wear you down the same way.

**Trade-off.** A bird is heard where no bird is drawn. The hush before a fight also gives away that somebody is near; that is wanted, but it may turn out to tell too much. The opening keeps its silence until the user picks a set there.

**How.** `audio/land-life.ts` reads the ground the picture shows (`underfootAt`), the sim's hour and where the enemies stand. The sim isn't involved, so two players in the same meadow can hear different birds.
