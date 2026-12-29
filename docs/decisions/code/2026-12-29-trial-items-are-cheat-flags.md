---
status: accepted
date: 2026-12-29
topic: Sim and determinism
---
# The trial items are bits of the cheat flags

**Context.** Items as rewards for the stories are a proposal the user hasn't answered. Three of them (one more Life rune, boots for Blink, a crown whose jewels go dark) can be worn from the Tools panel, two at a time, to find out by playing whether they are fun.

**Decision.** What a seat wears, and which jewels of its crown are dark, are the upper six bits of its `Cheats.flags` (`worn.ts`). One new cheat, `wear`, puts an item on or takes it off. A jewel goes dark in `spendJewels` (`cast.ts`): once a cast has spent the last whole rune of its element. For a held spell that is when it starts to flow, since until then its runes can come back, and again while its upkeep drains the pool. Runes in the queue aren't spent.

**Why.** The flags already reach every peer, a rollback, a rejoin and the next room, and never a save. So the trial changes no world state, no message between pages and no recorded hash, and taking it out again is deleting one file and its few calls.

**Rejected.**
- Pools of their own for items: right once items are real, with levels and more than three. It would change the hashes and the start message for something that may be dropped.
- A jewel going dark whenever the pool is under one rune: queueing a spell and letting it go would then cost the jewel.

**Consequences.** The flags' byte is full, and so is the list of cheats: number 31 is kept as the one that means nothing. A fourth item needs pools of its own. The F1 help still shows a Blink's usual cost. A night lost and slept again leaves the jewels lit.
