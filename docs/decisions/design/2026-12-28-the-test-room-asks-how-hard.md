---
status: proposed
date: 2026-12-28
topic: Balance and tuning
---
# The test room asks how hard a pack looks, and how hard it was

**Decision.** In the packs of the foes room (`?room=foes&at=line` and `&at=ahead`), played alone, the game stands still as a pack appears and asks "How hard does this look?", and once it is beaten "How hard was it?". Both have the same five answers, from Trivial to Deadly, by click or by the keys 1 to 5. 0 or Esc skips the pack, and "Stop asking" ends it until the page is loaded again. Each pair goes in the match log with the seconds, the health lost and the falls, and an F9 report carries it as one line of text (`client/src/judge.ts`).

**Why.** The user's goal for packs is "Real Difficulty / Perceived Difficulty = 1" (2026-12-28). Only a player can say what they expected, and only before the fight. The bench's scripted wizard [can't](../../explorations/2026-12-28-where-they-stand.md).

**Trade-off.** It stops the room twice for each pack, so it is in no other room and never while somebody else plays too, on this page or online. The answers leave the page only with a report the player sends.

**Rejected.** Asking while the fight runs: the answer would be about its first seconds. Asking on the roads: it would break the journey.
