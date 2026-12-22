---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# The fallen keep their depth in the health column, and only the sinking can be healed

**Context.** [Reviving by an amount of healing](../design/2026-12-22-healed-back-from-below-zero.md) needs every heal in the game to reach a downed wizard, in the two fights that use it and nowhere else.

**Decision.** `sim/src/sink.ts` holds the rule. A sinking wizard's `hp` is negative, so each heal's own `hp + amount` already moves them the right way; `tickSink` runs once a tick, compares `hp` with the depth it wrote last, and takes a rise as healing. Its columns (`Sinks` in `world.ts`) sit in the battery's and the flame's own pools, and `sinkOf(w)` finds them. Places that skipped the downed when healing ask `mendable(w, i)` instead.

- The numbers are shares of max health, since wizards have 100 in the opening and 200 in the battery's own room.
- A friend who left the game is a seat that has sent no button and no aim for `SINK.awayAfter`. The sim is never told who left: a dropped seat plays empty input forever (net/rollback.ts), and every machine sees the same empty input.

**Why.** The healing spells need no second path for the downed, and a new one works as soon as it heals. Rooms without the pool keep their buffers, so their hashes don't move.

**Rejected.** A separate debt counter: every heal would have to know about it. Telling the sim that a seat left: a message from outside the inputs, which rollback would have to order. Rally's columns shared by the battery ([before](2026-12-22-rally-shared.md)): Survive is now their only user.

**Consequences.** Code that reads `hp` as "alive" must ask `downed` first. A player who touches nothing for `SINK.awayAfter` counts as gone while they stand, so the step can start over round them; one key or a move of the mouse undoes it. The battery's hash trails moved. A new fight that leaves wizards down puts `...newSinks()` in its pool, calls `tickSink`, and asks `allDown` before it starts over.
