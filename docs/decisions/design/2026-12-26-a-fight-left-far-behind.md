---
status: accepted
date: 2026-12-26
topic: Enemies
---
# Enemies give up a fight left far behind

**Decision.** On the roads and in the wide lands, those who fight you go home once the party is far from the place the fight began and everybody still chasing is far from every wizard. When somebody comes near that place again, all of them are there, busy with what they did before.

**Why.** In a land you can wander, everyone you ever woke kept following for good. They piled up over a long walk and used the room other fights need. Running is still no easy win: whoever is close behind you stays there ([record](2026-12-26-running-is-not-winning.md)), and coming back means the whole fight again.

**How.** `TRIP.loses` in `game/packages/sim/src/trip.ts`, with the distance at which an unfought stop is taken up again. The town of the shades keeps its own rules.
