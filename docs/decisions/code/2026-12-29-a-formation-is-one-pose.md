---
status: accepted
date: 2026-12-29
topic: Sim and determinism
---
# A formation of doors is one pose, and its doors are read from it

**Context.** Up to nine doors walk as a square with the king inside ([the rule](../design/2026-12-29-doors-the-dead-carry.md)). Bodies that each steer for their own place would jam on each other, on walls and in corners, and would drift apart in a rollback.

**Decision.** `doors.ts` keeps one pose for each formation (place, angle, front) in `w.oath`'s pools, and every door's place follows from it and the door's number. Two bodies of kind `door` stand in for each door, moved to it every tick, so that spells, aim and bots meet something they know.
- **It never asks the room for the way.** The king's square stays within a circle, the hollow's floor less its own reach (`roams` in `oath-king.ts`), so there is no rock for it to catch on. Only cast walls stop it, for a set time.
- **Wizards are moved, not the square.** Whoever is in its way is pushed out of it, and whoever is inside when it closes is put out at 14 u/s.
- **Spells reach a door through `hitsDoor`**, from the one place that resolves hits (`hit.ts`, the archetype's `wood` flag), and the door takes a wide spell once however many of its bodies it met.
- **A fallen square leaves only its pose behind** (`fellNow`); the view lays the doors out from that.

**Rejected.**
- A body for each door with its own steering: it catches, which was the stated risk.
- The square as moving terrain: rock is fixed for the room's life, and every ray would need to know better.

**Consequences.** The hollow must be a round floor with nothing standing on it. A room with pillars would need the square to steer. `game/tools/oath-walk.probe.ts` repeats the random runs.
