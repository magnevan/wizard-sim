---
status: proposed
date: 2026-12-31
topic: Balance and tuning
---
# A trial: a long Blink costs more, and always lands

**Trial, off by default.** With `CASTING.blinkPerU` above 0:

- A Blink always lands where you clicked.
- Up to 12 u (`blinkNear`) it costs 40 Concentration, as now. Each unit beyond that adds `blinkPerU`: at 2.5 a jump of 20 u costs 60.
- You can start one with 25 (`blinkNeeds`). What you can't pay leaves you below 0: your wards and force fields go, and nothing that costs Concentration starts until you are back up.

At 0 nothing changes. Tormod's boots take their usual share off the 40.

**To try it.** The Tune panel (F2), `blinkPerU`: 2.5 to start with. The user decides whether it stays, and at what price.

**Why.** The user, after rating five made fights (chat, 2026-12-31): Blink "does really trivialize some things. But on the other hand, being able to escape feels very good and empowering", and "we may want to consider if we should at least change blink". In those five fights they blinked eight times, 16 to 23 u each, which is about 3.5 s of walking, so whoever stood near had to start over. For 84% of the time they had the Concentration for another. Of dying in live play they wrote that it happens when "you didn't have enough concentration for a blink when you were relying on it".

So the escape stays, also for somebody who is low, and what gets dear is starting the fight over from far away. From a full pool two jumps of 20 u leave you at -20, and the next can start 9 s later instead of 4.

**Costs.**
- A Blink from 25 can leave you without a ward for up to about 15 s. That can turn an escape into a slower death, and players may learn to live in debt.
- The bar over your wizard stays empty while you are below 0, and doesn't say how far. If the trial is liked, it has to.

**Rejected for the trial.**
- Going only as far as you can pay. The user: a hop "like half a wizard length", or into "a crowd you wanted to blink past", and "a bad blink could be pretty infuriating" (chat, 2026-12-31).
- A price from the first unit. The user: "Teleporting back and forth past a wall might also end up too powerful with this cost metric, since it'll be very cheap as the crow flies, but far for enemies to walk". So a short one never costs less than now.
- A preview on mouse down and the jump on mouse up, and guessing what the player meant: both were the user's ideas for a Blink that can land short, and this one can't. Waiting for the button to come up would also slow the spell that has to be instant.
- A shorter reach: it takes the long jump away for good, and the user asked for reach without a limit ([2026-12-23](2026-12-23-playtest-numbers.md)).
- A dearer flat price ([25 to 40 on 2026-12-26](2026-12-26-blink-costs-more.md)): the jump that saves you gets refused more often, and the one that resets a fight stays as good.

**Record.** `concNeed`, `blinkFar` and `release` in `game/packages/sim/src/cast.ts`. Test: `structures.test.ts`.
