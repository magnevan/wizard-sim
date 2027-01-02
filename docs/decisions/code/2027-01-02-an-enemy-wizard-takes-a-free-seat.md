---
status: accepted
date: 2027-01-02
topic: Sim and determinism
---
# An enemy wizard takes a seat nobody plays

**Context.** [Enemy wizards cast as you do](../design/2027-01-02-enemy-wizards-cast-as-you-do.md). Everything a spell needs, such as the queue, runes, Concentration, wards, walls, Bindings and the stream that is on, is kept by seat (0 to 3), and seat i's body is body i.

**Decision.** An enemy wizard is a body in a seat that isn't active, with `kind` enemy. `tickRivals` (`rivals.ts`) makes him an input each tick and hands it to `tickSeat`, the same function that plays yours. What only he has (how good he is, what he is about, what he has seen) is in `w.rivals`, a pool that exists only in a fight with such a wizard.

**What follows from it.**
- "Is somebody casting from this seat" is `inSeat(w, i)`, and "is this an enemy wizard" is `isRival(w, i)`. `seats.active` still means a player, and the camera, the party's panels and the end of a fight go by it.
- Loops over enemies began at `MAX_SEATS`. They begin at `firstFoe(w)` now, which is 0 only where there are such wizards. A new loop over enemies has to do the same, or it overlooks him.
- Other worlds have no new state, so the golden and mode hashes stand.
- At most three, and fewer with friends. `giveUpSeat` moves him when a player joins.

**Rejected.**
- *More seats (8) with the upper ones for enemies.* Every array by seat, the input packets and every `2 * MAX_SEATS` of walls and rays would grow in every game, for a few fights. That is the way to go if they are ever to come in numbers.
- *His spells from an enemy's slot,* with a seat's state copied for him: two versions of the casting code to keep alike.
