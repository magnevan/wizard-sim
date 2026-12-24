---
status: accepted
date: 2026-12-24
topic: The opening and the battery
---
# The cold store's doors fall shut by themselves once it is calm, and only Fire on the crystal calms it

**Context.** In [the cold playtest](../../explorations/2026-12-24-cold-playtest-whole-opening.md) a player held X at the doors for three seconds, then fought in the doorway with Fire. Flames aimed out over the quay counted too, so the store went calm without their noticing, with its doors a quarter shut for good. Nothing said they had done it, and they came back later to hold X for nothing ([#824](https://github.com/magnevan/wizard-sim/issues/824)). The choices are the builder's, from the opening lead's brief; the user can turn them round.

**Decision.**
- **However the crystal is calmed, both doors swing to right after**, slowly at first and then with their weight, from wherever they have been hauled. The wind and its streaks die as they close, and the last of it pushes whoever stands between the leaves out on to the quay. They are shut before Cold flies out to everybody. Holding X hauls them shut by hand as before.
- **Fire counts only where it touches the crystal.** From the doorway it still does, aimed at it. A flame aimed away from it does nothing to it, however near the wizard stands, and a burning blade has to reach it.

**Why.** Shut doors are the picture that says "done", and it is what the hint had asked for all along. A thing you did by accident, facing the other way, teaches nothing.

**Trade-offs.** A blade has to be swung from about 1 u nearer than before. For about a second nobody can stand in the doorway.

**Rejected.** Words, or a sound alone: the doors are already in the picture. Doors that have to be hauled shut after the Fire as well: twice the work in the middle of a fight.

**State.** Played from `?at=harbor`; numbers in `sim/src/harbor.ts` (`BAY.gem`, `BAY.doors`). The doors have no sound yet.

**Record.** [The walk up the quay](2026-12-23-the-frozen-bay.md), [the icehouse's look](2026-12-24-the-harbor-thaws.md).
