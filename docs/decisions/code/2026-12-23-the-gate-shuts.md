---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# The main gate shuts by holding bodies on a line, not by changing the room's walls

**Context.** [The main gate](../design/2026-12-23-the-gate-onto-the-snow.md) stands open early on, is shut while the wizards are away, and is pushed open later. The room's walls are built once, with the leaves standing open, and everything that finds a way (goblins, guides, the harbor's people) reads them.

**Decision.** `main-gate.ts` keeps how far each leaf is open in the world's state. While a leaf is less than about half open, the last thing in the tick puts any body that touches the gate's line back on its own side. The room's walls never change. The gate stops bodies and not spells: it is a railing, and nothing on the other side is worth shooting at while it is shut. A wizard who blinks past it (Shield and force) is let: it is a natural thing to try, they find the courtyard as it was in summer, and the leaf opens to let them out again.

It shuts only with nobody within 45 u, or as the yard's fire is called. A wizard inside who comes within 5 u opens it, and it shuts again behind them, so no start and no late friend is stuck. `gateShut` and `gateWide` put it in the right state for a start at the yard or past the gate.

The harbor's people are ordinary ally bodies that walk a list of points, so spells reach them as they reach anybody. They come into the world out of the picture, ahead of the foremost wizard, and leave it once they are past the last wizard and out of sight, or at the end of their way past the yard.

**Rejected.** Real wall pieces that come and go: every path and light query that caches the room's walls would have to hear of it, for a gate nobody can open themselves.
