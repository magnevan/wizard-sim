---
status: accepted
date: 2026-12-26
topic: Enemies
---
# A shield goblin's guard lets a little through, and gives way

**Decision.** From the front, a quarter of a hit (damage, statuses and push) now reaches a goblin behind his shield, and a wheel bearer behind his wheel. What the guard stops wears it: after 40 damage stopped for the shield, 60 for the wheel, he is thrown on his back for 1.8 s, wide open, and then it starts afresh. The wear doesn't mend by itself. Any goblin with a guard is also open while he is knocked down. Whoever stands in the cone behind a wheel is still covered whole, until the bearer goes over.

**Why.** The user (chat, 2026-12-26), alone on a random road: "There's this shield goblin I'm meeting, and it seems like its completely immune from the front? That seems a bit too powerful." It was: shots, beams and sprays from the front did nothing at all to him, statuses included, and he turns fast enough that one wizard hardly gets round him. Only rings, Lightning's jumps, weapon blows and Ice's burst got through. Two wizards could split up; one had no answer that they could see.

**What it plays like.** Four Fire runes sprayed at him from the front put him on his back in about 3 s and kill him in about 7 (never, before). Going round him, or a ring at your feet, is still quicker.

**Rejected.**
- A guard that only wears and lets nothing through: until it broke, the first seconds would look just as immune.
- Hits on those behind the wheel wearing it too: a ring over a crowd would count once for each of them and throw him over at once.
- A stun when it gives way: a stunned body is drawn full of sparks, which says Lightning.

**Record.** `game/packages/sim/src/hit.ts` (the guard) and `jobs.ts` (`guardUp`, `wearGuard`); numbers `guard.holds` in archetypes.ts, `JOBS.guardLeaks` and `guardFloors` in config.ts. Try it at `?room=foes&at=wheel`.
