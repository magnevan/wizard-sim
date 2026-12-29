---
status: accepted
date: 2026-12-29
topic: Rooms, Survive, death
---
# When you're fully out, the view goes to a friend

**Decision.** A downed wizard who has sunk all the way is out until the fight ends. A second and a half after that, their view moves to the nearest friend still standing and stays with that friend until the friend falls (then the next one) or the wizard is up again. A line over the health panel says whom you watch ("Watching player 2"), and the red darts at the edge are for them too. A friend whose player left is watched only when nobody else stands. While you are only down, and can still be healed, the view stays on you. With several wizards on one screen it moves only once all of them are out.

**Why.** From the second co-op evening: "when you're fully dead, maybe it should focus on the other player?" (F9 report R-tqsa4a, 2026-12-29). There is nothing left to do or see where you lie.

**Rejected.**
- Moving at once: you wouldn't see what happened to you.
- Moving as soon as you're down: you need to see who comes to heal you, and what stands in their way.
- A key to pick whom to watch: only worth it with three or four players; it can come later.

**Record.** `view3d/friend-look.ts`. Taking longer to be out, from the same report, is a separate change.
