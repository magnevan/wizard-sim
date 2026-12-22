---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# Rally is one module, and its state sits in the mode's own pool

**Context.** Rally's state was part of Survive's run, and the battery's fight needed the same rule.

**Decision.** `sim/src/rally.ts` holds the rule. Its three columns (`Rally` in `world.ts`) are part of both `Run` and `Battery`, and `rallyOf(w)` finds the world's. The battery's restart steps the script back to just before the group that beat you, since the turret steps send groups only down driven lanes and nobody is driving then.

**Why.** Every other room keeps its buffers and its hash, Survive included.

**Rejected.** A Rally pool on every world: it would move every hash for rooms where nobody stays down. Opening the group again at once: with no turret taken it is empty, and the step would count as won.

**Consequences.** The battery's two hash trails moved, from the new columns only: with them left out of `buffers()`, the old hashes held. A new fight that leaves wizards down needs the `Rally` columns in its pool and a call to `tickRally`.
