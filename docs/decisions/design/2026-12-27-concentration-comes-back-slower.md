---
status: accepted
date: 2026-12-27
topic: Balance and tuning
---
# Concentration comes back at 5 a second

**Decision.** Concentration refills at 5 a second instead of 10 (`CASTING.concRegen`), everywhere. The pool stays at 100, so an empty one is full in 20 s.

**Why.** The user suspected that part of why fights were trivial is that Concentration comes back too fast, set it to 5 in the Tune panel during an evening on two generated lands, and kept it there (issue 995). Even at 5 the lowest anyone noted that evening was 42%, so it isn't scarce in ordinary use.

**What changes for a wizard.** Upkeep is the same, so what is left after it shrinks:

| Held | Upkeep a second | Left at 10 | Left at 5 |
|---|---|---|---|
| a ward | 1.5 | +8.5 | +3.5 |
| a wall (5 pieces) | 3.75 | +6.25 | +1.25 |
| a wall and a ward | 5.25 | +4.75 | -0.25 |
| a full ring (16 pieces) | 12 | -2 | -7 |

- In the opening's shield fight a wall under fire now loses about 1 a second instead of gaining 4, so it holds for about a minute.
- Survive starts with a pool of 50, so a plain ring there lasts about 3 s, not 11.
- A wall and a ward together now just about hold, where they used to refill you as well.
- An untouched ring of plain Shield stands about 10 s from a full pool, not 36. Stone and ice still cost nothing to hold.
- Blink: still two from a full pool, a third about 4 s later, then one every 8 s instead of 4. That also makes running away harder.

**To try others.** The Tune panel (F2), `concRegen`.
