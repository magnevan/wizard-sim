---
status: accepted
date: 2026-12-25
topic: 3D view
---
# A blow's circle stays on the ground until the blow has crossed it

**Context.** The brute's circle vanished as the slam landed, while the shockwave that hurts was still travelling outward, so wizards walked back in front of it (issue 856).

**Decision.** `slamRolling` (`game/packages/sim/src/enemies.ts`) says how far the wave is through the circle, and `telegraphs` (`game/packages/client/src/view3d/fx/standins.ts`) keeps the circle, fading, until the wave has passed. (A soft shade since 2027-01-02, by the same rule.)

**Why.** The circle is the promise of where it will hurt. The other enemy blow with a circle and a wait, the shaman's fire, lays its ground the moment the wait ends, so it needed nothing.

**Rejected.** Making the slam instant: it would take away the chance to hop or back off.

**Record.** Issue 856.
