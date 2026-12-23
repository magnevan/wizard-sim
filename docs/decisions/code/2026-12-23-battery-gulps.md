---
status: accepted
date: 2026-12-23
topic: 3D view
---
# The battery's gulps are one function of time and distance, read by the lines, the lotuses and the flames

**Context.** In the last wave a lotus has to fail at the moment the dark on its feed line reaches it. The line is drawn by the glyph shader, the lotus by its pose, the flame by the fire spray.

**Decision.** `supply(t, s)` in `world/battery-well.ts` says how much of the crystal's power is `s` u along the lines at sim time `t`, and `gasps(t)` gives the same dark stretches as places on the line. The shader draws those (`dipGlyph`), and `suppliedAt` in `view3d/battery.ts` reads `supply` where the lotus stands. The east lines run `EAST_LATE` behind the west ones; with the longer way to the outer lotuses that keeps all four from being dark at once (`test/battery-falter.test.ts`). It is drawn only, so it takes nothing from the sim and every player sees the same.

**Why.** Separate random flickers never line up, and lining up is the point: the player has to see that the line does it.

**Rejected.** A sim state for the outages: it would put a look in the netcode, and make the flame's damage depend on it.

**Consequences.** `kit-glyph.ts` holds two sets of eight dips for the whole scene, so only one network can run them at a time.
