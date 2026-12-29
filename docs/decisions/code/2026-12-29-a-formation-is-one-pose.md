---
status: accepted
date: 2026-12-29
topic: Sim and determinism
---
# A formation of doors is one pose, and its doors are read from it

**Context.** Up to nine doors walk as a ring with the king inside ([the rule](../design/2026-12-29-doors-the-dead-carry.md)). Bodies that each steer for their own place would jam on each other, on walls and in corners, and would drift apart in a rollback.

**Decision.** `doors.ts` keeps one pose for each formation (place, angle) in `w.doors`' pools, and every door's place follows from it and the door's number. Two bodies of kind `door` stand in for each door, moved to it every tick, so that spells, aim and bots meet something they know.
- **It never asks the room for the way.** The king's ring stays within a circle, the hollow's floor less its own reach (`roams` in `oath-king.ts`), so there is no rock for it to catch on. Only cast walls stop it, for a set time.
- **Wizards are moved, not the ring.** A door puts whoever stands in it to the side they are on, out or in, at up to 14 u/s. The king keeps clear of the ring's line by more than a wizard's width, so nobody is caught between him and a door; whoever is down is passed over (`passes`), or he would push them along before him.
- **One carrier to a door**, in the sim as in the picture: a second would have nothing to do when the first falls.
- **What he takes is a share by where the caster stands** (`Mode.share`), not a line drawn from them to him: the doors' own bodies already stop what doesn't find a gap.
- **Spells reach a door through `hitsDoor`**, from the one place that resolves hits (`hit.ts`, the archetype's `wood` flag), and the door takes a wide spell once however many of its bodies it met.
- **A broken ring leaves only its pose behind** (`fellNow`); the view lays the doors out from that.

**Rejected.**
- A body for each door with its own steering: it catches, which was the stated risk.
- The formation as moving terrain: rock is fixed for the room's life, and every ray would need to know better.

**Consequences.** The hollow must be a round floor with nothing standing on it. A room with pillars would need the ring to steer. `game/tools/oath-walk.probe.ts` repeats the random runs.
