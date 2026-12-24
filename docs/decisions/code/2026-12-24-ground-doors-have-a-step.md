---
status: accepted
date: 2026-12-24
topic: 3D view
---
# A door at ground level stands behind a low stone step

**Context.** A door cut to its wall's foot got a recess floor at exactly the ground's height. The two flickered through each other (the user's pin, 2026-12-24: "glitchy ground near door").

**Decision.** `world/building/openings.ts` leaves that floor out and lays a stone step 0.12 u high from the door's leaf to just past the wall's face. It is a rule for every building, so no scene needs touching. Doors that start higher keep their recess floor.

**Rejected.** Lifting the floor by a hair: it still flickers from far off, and on uneven ground grass comes through it.

**Consequences.** The step is only drawn: nobody walks into the recess, so the sim doesn't know it.
