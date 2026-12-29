---
status: accepted
date: 2026-12-29
topic: Sim and determinism
---
# The trial items are bits of the cheat flags

**Context.** Items as rewards for the stories are a proposal the user hasn't answered. Three of them (one more Life rune, boots for Blink, a crown whose jewels go dark) can be worn from the Tools panel, two at a time, to find out by playing whether they are fun.

**Decision.** What a seat wears, and which jewels of its crown are dark, are the upper six bits of its `Cheats.flags` (`worn.ts`). One new cheat, `wear`, puts an item on or takes it off. A cast that leaves less than one whole rune of a jewel's element marks that jewel (`spendJewels`, `cast.ts`), when it is paid and while upkeep drains the pool. The jewel goes dark when the cast is over, unless letting go early brought the element back to a whole rune, not counting what regen added meanwhile. The mark lies in Ice's place in `Cheats.runes`, which nothing else uses. Runes in the queue aren't spent.

**Why.** The flags already reach every peer, a rollback, a rejoin and the next room, and never a save. So the trial changes no world state, no message between pages and no recorded hash, and taking it out again is deleting one file and its few calls.

**Rejected.**
- Pools of their own for items: right once items are real, with levels and more than three. It would change the hashes and the start message for something that may be dropped.
- Judging by the pool when the cast ends: regen during a held spell fills it again, so the jewel would hardly ever go dark.
- A jewel going dark whenever the pool is under one rune: queueing a spell and letting it go would then cost the jewel.

**Consequences.** The flags' byte is full, and so is the list of cheats: number 31 is kept as the one that means nothing. A fourth item needs pools of its own. The F1 help and the Tune panel's guide still show a Blink's usual cost. "No runes" leaves an item's own rune, as it leaves an attuned one. A night lost and slept again leaves the jewels lit.
