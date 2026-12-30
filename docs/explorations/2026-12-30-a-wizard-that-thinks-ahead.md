# 2026-12-30: A wizard that thinks ahead

The user, on how the scripted wizards fight: "It would be interesting to think through how feasible it would be to take this to the next level and have the wizards fight more intelligently." ... "Ultimately we want an AI that plays realistic, and not necessarily perfectly. Ideally it would also be able to emulate different skill levels." And after the first version: "We should also make them move like a mouse player, ie you can't move sideways while casting".

How to run it: `game/tools/wizard/README.md`. Why it is built this way: [the record](../decisions/code/2026-12-30-a-wizard-that-searches.md).

## In short

- **It works without rules for each enemy.** The wizard tries spells and ways to walk in a copy of the fight, looks up to three seconds ahead, and does the best.
- **Skill levels come out in order.** From new player to expert they win 4, 35, 45 and 45 of 45 fights. The four levels are guesses at such players, not measured from any.
- **One level is fitted to the user.** On average it loses about what he lost (0.42 health bars against 0.37), over the fights it was fitted on.
- **It can't yet say which fight is harder than which.** It beats the old script at that on the fights it was fitted on, and not on six others.
BALANCE_SHORT
## How it differs from a person

Measured the same way in eight of the user's rated fights, replayed exactly, and in five tries at each of nine fights by every level.

| Who | Won | Health bars lost | Falls | Seconds | Spells a minute | Distance to the nearest, u | Stands still |
| --- | --- | --- | --- | --- | --- | --- | --- |
| The user | 8 of 8 | 0.37 | 0 | 40 | 12 | 5.6 | 46 % |
| `player`, fitted to him | 43 of 45 | 0.42 | 0.13 | 56 | 19 | 4.2 | 38 % |
| `expert` | 45 of 45 | 0.26 | 0.04 | 27 | 41 | 3.7 | 42 % |
| `good` | 45 of 45 | 0.39 | 0.02 | 34 | 29 | 3.8 | 37 % |
| `fair` | 35 of 45 | 0.99 | 0.51 | 64 | 21 | 4.4 | 37 % |
| `new` | 4 of 45 | 1.43 | 1.82 | 46 | 15 | 3.0 | 38 % |

- `player` casts more often, stays closer and takes longer. It has his pace and habits, not his plans: it can't think "I'll lead them round that rock" beyond three seconds.
- **The mouse matters.** In the replays he walks within a fraction of a degree of where he points, and stands still for 88 % of the time he casts. Held to one cursor, `player` went from 0.28 to 0.62 health bars lost, until it also learned to let go of a beam to dodge (0.42).

## Does it know which fights are hard?

1 means it puts the fights in the user's order, 0 that it knows nothing (rank correlation).

| Against | Fights | `player` | Old script `person` |
| --- | --- | --- | --- |
| How hard he rated them | 9, fitted on | 0.67 | 0.42 |
| Health he lost | 9, fitted on | 0.42 | 0.23 |
| Health he lost | 6 road packs, not fitted on | 0.60 | 0.77 |

The old script was itself built from those six packs, so the last row favours it. Each fight has one try by the user, and a second try could easily change the order. On the six packs `player` loses 0.29 on average, the old script 0.36, the user 0.37.

**A knight with eleven skeletons is where it is clearly worse than he is:** `player` loses 0.62 and `expert` 0.84, the user lost 0.18.

BALANCE
## What to do with it

- Use it beside the old scripts on a new fight: they are quick and fit for wide sweeps, this one shows whether a fight can be played well, and by whom.
- Recordings of other people, above all of a beginner, would turn the general levels from guesses into measurements.
