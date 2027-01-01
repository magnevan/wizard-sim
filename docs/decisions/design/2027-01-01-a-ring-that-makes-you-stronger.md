---
status: proposed
date: 2027-01-01
topic: Enemies
fights: [the-bright-ring, the-ring-moves-on]
fights-line: Two new fights with a ring on the ground from which a wizard hits twice as hard
---
# A ring on the ground that makes you stronger

**Decision.** Two fights to rate with a new rule (`might`, `packages/sim/src/twists.ts`): all that a wizard standing within a ring of 3 u does to enemies hits twice as hard. It changes nothing for enemies and doesn't win the fight by itself. In *The bright ring* it lies in the open, in front of two walls one can stand behind. In *The ring moves on* it goes to another of three places every 12 s, and the next place shows 4 s before. It is a trial in these two fights only.

**Why.** The user asked for "areas that you can stand in to be stronger, limiting mobility but giving you a reward" (chat, 2027-01-01). The stone ties you to a place because you must stand there. The ring can be left at any time, so it asks again and again whether the power is worth what comes at you.

**What was measured.** The scripted wizard at the player's level, 12 goes each. "Goes for it" is told of the ring and wants to stand there, "ignores it" isn't.

| Fight | | Won | Health bars lost | Seconds |
| --- | --- | --- | --- | --- |
| The bright ring | goes for it | 10 | 1.0 | 65 |
| | ignores it | 11 | 0.9 | 96 |
| The ring moves on | goes for it | 8 | 1.3 | 74 |
| | ignores it | 8 | 1.1 | 86 |

So the ring trades safety for time, and neither way is clearly right. That is a script's view: it neither prepares a way in nor picks its moment. A wizard who only runs circles loses 0.3 health bars in 10 s in The bright ring and 0.6 in The ring moves on. The fights rated 1 for fun cost 0.3 to 0.45, so the first may turn out too easy to run from.

**Rejected.** 1.6 times the harm: in a first version with more bows, going to the ring won 6 of 12 goes and lost 1.5 health bars, against 11 and 1.2 for ignoring it. A ring that also protects: then there is nothing to weigh, and the best place is always the same.
