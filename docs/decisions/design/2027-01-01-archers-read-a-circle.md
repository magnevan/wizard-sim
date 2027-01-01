---
status: proposed
date: 2027-01-01
topic: Enemies
---
# Archers who read a circle, as a trial

**Decision.** A new trial rule in the fights room, "Archers read a circle" (`hunt.round` at 1; 0 in the game). Archers, shamans, priests and everybody else with an arrow or a bolt take you to keep your distance from them as you walk, and aim along that bow all the way ahead, not along a straight line at 80 %. Fire pots, the ballista and the brute's rider aim as they did, and so do charges.

**Why.** The user beat 23 and 40 archers by running circles round them (chat, 2026-12-31: a "simple "exploitative" strategy"), and wrote after the larger fight: "Maybe if archers were a little better at anticipating movement it would also massively ramp up difficult. Its basically only solvable because there's a strict pattern we can exploit". On the paths they ran in three fights, worked out arrow by arrow (a one-off count, not kept as a script), 147 of 825 arrows would have struck with this rule against 51 with today's aim (65 truly did).

**What should beat it.** A turn back or a stop just before they shoot, once their aim is set, which asks you to watch them. Walking straight at them doesn't: in a small probe an archer hit with 7 of 11 arrows. A test holds the rule to the first: one archer hits a wizard who circles it, and at most half as often one who turns back every 70 ticks. Who turns only every 200 is hit most of the time.

**What it can't tell.** The user will move differently once the circle fails, so the numbers are an upper guess. The scripted wizard never circles and wins as often with the rule as without (8 of 8 at step 3 of the bows), so only a person can rate it.

**Rejected.** Remembering how somebody has turned over the last second reads a circle about as well (123 of 825), but every wizard would need a heading kept in the world's state. Keeping one's distance needs no memory.

**Record.** `leadOf` in `game/packages/sim/src/hunt.ts`; `archers-round` in `game/packages/client/src/trial-rules.ts`.
