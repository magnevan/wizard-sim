---
status: accepted
date: 2027-01-02
topic: Sim and determinism
---
# A gang reads the ground

**Context.** The [highwaymen's plans](../design/2027-01-02-plans-that-fit-the-ground.md) need a place for a rope, the way out of a corner, and cover.

**Decision.**
- `game/packages/sim/src/gang-ground.ts` answers three questions with a fixed number of sight lines (`clearWay`) round the wizard or the body asking: at most 216 for the rope (12 ways, two distances, and how wide it is there), 24 for a corner, and some 100 for cover. What it costs doesn't grow with the map (`workAdd('gang ground')`).
- It keeps nothing. What they settle on is `w.gang.land`, hashed and rolled back with the rest.
- A plan can hand over to another (`goes`), which is then called in half the time (`NOW.quick`), and one marked `cuts` doesn't wait for another to be over. `plans.ts` still knows nothing of highwaymen.

**Rejected.**
- *Places marked by hand in each fight:* better on those, and nothing anywhere else. These work in a village street nobody prepared.
- *The walking field (`nav.ts`) for narrow places:* it knows distances to the wizard, not widths.
