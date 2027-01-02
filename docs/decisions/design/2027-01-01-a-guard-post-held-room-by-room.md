---
status: proposed
date: 2027-01-01
topic: Enemies
fights: [guard-post]
fights-line: A new fight indoors, three rooms held until help comes, with doors you can bar
---
# A guard post held room by room

**Decision.** The first place made for fighting indoors is a guard post: gate hall, guardroom and bell room in a row, with two inner doors that don't line up. It is a fight to rate (`guard-post` in `#challenge`) in plain blocks. You have 45 seconds to make ready, then hold out until help comes, 2 minutes 15 seconds later, while the waves grow. A cellar hatch in the middle room lets goblins in from the first minute on, after rattling for four seconds. Rules: `packages/sim/src/post.ts`; the fight: `challenges/post-1.ts`.

**Why.** The user picked it from three painted places (2027-01-01), wants "more indoor combats as well, which will limit movement a lot more", and gave this kind of thing as an example: choke points, places to retreat to, enemies who breach. Of the stone they said a fight of holding should start slowly, be longer and ramp up. The way back is the point: giving up a room is a plan, not a loss.

**The doors changed a day later:** they now stand shut from the start and a wizard walks through them one way, see [the record](2027-01-02-a-door-you-walk-back-through.md). What follows about barring them, and the numbers in the table, are the first version's.

**How a door was used.** Stand by the bar behind it for 0.9 s with nobody in the doorway. That needs no new key, and it has to be done from the inner side, so you must win a moment first. Small enemies do a door 15% of their harm. Your own spells do it none, and a shut door stops them as the walls do.

**What the scripts showed.** They prepare nothing and hold a place badly, so these numbers compare plans, they don't say how hard it is.

| Plan | Result |
| --- | --- |
| One rock wall in the first doorway, and nothing else | Beaten after 16 s: the wall stands a few seconds |
| A Shield wall there, and nothing else | Beaten after 30 s |
| Behind both barred doors, and nothing else | First door gone at 50 s, second at 67 s, beaten at 75 s |
| The same with walls behind the second door | Beaten after 75 s |
| The player's level, told to hold the hall, the first door, the last door, or to fall back | Won 4, 2, 2 and 3 of 8, for 1.5 to 1.7 health bars |
| Falling back again, once slams stopped at a shut door | Won 3 of 16, for 1.5 health bars |

So neither one wall nor hiding wins, and no room is clearly the best. The stone (hard 2 to the player) was won by the same script in 2 of 6.

**What had to change for it.** At first, hiding behind two shut doors won without a scratch: the brutes stood a step behind the goblins at the door and never struck it, because an enemy only strikes what blocks the cell beside it, and a brute is too wide to get that near. In a fight with a post a big one now strikes from as far off as it is wide. And a brute's slam rolled on through a shut door and took a third of the health of whoever had just barred it, at the one place the rule sends you: here a slam now stops at walls and shut doors. Elsewhere nothing changed.

**Rejected.**
- A key for doors: one more thing for the fingers, for two doors.
- Help as soldiers who walk in and fight: later, if the fight is worth it. For now everybody falls when help comes, as at the stone.
- The building system already now: the walls are blocks until the layout has proved itself, as with the three rooms before it. It gets its painted look, made with the building system, once it plays well.
