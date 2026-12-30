# 2026-12-30: A wizard that thinks ahead

The user, on how the scripted wizards fight: "It would be interesting to think through how feasible it would be to take this to the next level and have the wizards fight more intelligently." ... "Ultimately we want an AI that plays realistic, and not necessarily perfectly. Ideally it would also be able to emulate different skill levels." And after the first version: "We should also make them move like a mouse player, ie you can't move sideways while casting".

How to run it: `game/tools/wizard/README.md`. Why it is built this way: [the record](../decisions/code/2026-12-30-a-wizard-that-searches.md).

## In short

- **It works without rules for each enemy.** The wizard tries spells and ways to walk in a copy of the fight, looks up to three seconds ahead, and does the best.
- **Skill levels come out in order.** Of 45 fights `new` wins 1, `fair` 32, `good` 44 and `expert` 45. The four are guesses at such players, not measured from any.
- **One level is fitted to the user.** Over the fights it was fitted on it loses about what he lost: 0.41 health bars a fight against 0.37.
- **It can't yet say which fight is harder than which.** At that it is no better than the old script.
- **Casting less is safer.** The expert held to 17 spells a minute instead of 42 loses less (0.22 against 0.33) and takes longer. Held to eight attack spells like the user's, it loses more than twice as much (0.76), but not at the slow pace (0.30).
- **Storyboards show a reader what numbers don't:** that he gathers a group before he strikes, lines enemies up for a beam, and gets hurt when his ward has just run out.

## How it differs from a person

Counted the same way in eight of the user's rated fights, replayed exactly, and in five tries at each of nine fights by every level.

| Who | Won | Health bars lost | Falls | Seconds | Spells a minute | Distance to the nearest, u | Stands still |
| --- | --- | --- | --- | --- | --- | --- | --- |
| The user | 8 of 8 | 0.37 | 0 | 40 | 12 | 5.6 | 46 % |
| `player`, fitted to him | 44 of 45 | 0.41 | 0.09 | 48 | 19 | 4.1 | 37 % |
| `expert` | 45 of 45 | 0.34 | 0.04 | 26 | 42 | 3.9 | 43 % |
| `good` | 44 of 45 | 0.42 | 0.11 | 32 | 29 | 3.8 | 37 % |
| `fair` | 32 of 45 | 0.98 | 0.64 | 60 | 21 | 4.6 | 35 % |
| `new` | 1 of 45 | 1.49 | 1.98 | 40 | 15 | 3.0 | 37 % |

- **Few big spells against many small ones.** In a fight he makes about 10 attack spells a minute of 125 damage each, on 2.5 enemies; the expert about 33 of 50, on 1.8. (These, and the next line, were counted before the two leaks below were closed.)
- **He stays with an element.** Half of his attacks share one with the attack before, against 9 % of the expert's. Switching costs the search nothing and a person some thought.
- **He can carry a prepared spell to a good spot.** The search chooses, presses and casts, and has no such idea.
- `player` casts more often than he does and stays closer. It has his pace and habits, not his plans.
- **The mouse matters.** In the replays he walks within a fraction of a degree of where he points, and stands still for 88 % of the time he casts. Held to one cursor, `player` went from 0.28 to 0.62 health bars lost, until it also learned to let go of a beam to dodge (0.42).

**Small leaks flatter a search.** Until a review found it, the wizard's feet went by where enemies truly were at that moment, and its thoughts knew of later groups. The expert lost 0.26 then. With both closed, and feet that go by what it saw a moment ago, it loses 0.34.

## What of his way of playing is good

The expert with one thing changed, six tries at each of nine fights:

| Expert | Health bars lost | Seconds | Spells a minute |
| --- | --- | --- | --- |
| As it is | 0.33 | 26 | 42 |
| Pauses 3.3 s after each spell instead of 0.7 | 0.22 | 33 | 17 |
| Only eight attack spells close to the user's | 0.76 | 40 | 36 |
| Both | 0.30 | 38 | 17 |

So the small repertoire costs a fast wizard a lot and a slow one little: at the user's pace, with spells like his, the expert does as well as it does with everything (it won 53 of 54). Fight by fight, the slower pace saves 0.11 (95 % range 0.01 to 0.22). The repertoire is an approximation, and says what the search loses by it, not what a person would.

## Does it know which fights are hard?

1 means it puts the fights in the user's order, 0 that it knows nothing (rank correlation).

| Against | Fights | `player` | `expert` | Old script `person` |
| --- | --- | --- | --- | --- |
| How hard he rated them | 9, fitted on | 0.51 | 0.51 | 0.42 |
| Health he lost | 9, fitted on | 0.07 | 0.05 | 0.23 |
| Health he lost | 6 road packs, not fitted on | 0.37 | 0.60 | 0.77 |

The old script was itself built from those six packs, so the last row favours it. The user has one try at each fight, and a second could change the order. On the six packs `player` loses 0.35 on average, as the old script does (0.36) and the user did (0.37), but a knight with eleven skeletons beats it in 5 of 10, where he lost 0.18.

## Do storyboards help an agent read a fight?

One fresh agent got three pairs of fights (the user's and the expert's) as [storyboards](../../game/tools/fights/README.md), another the same films as a written log of each spell. Both had the same questions and weren't told who was who; they had seen the user's own words on how he plays, so it wasn't quite blind.

- **Only the storyboards showed** that he waits for groups to come together before one big spell, that he runs until enemies stand in a line, that his ward had ended when the two worst hits came (checked in the replays), and that he kept a spell on a shield that stopped it. The log's reader wrote that he had no ward at all.
- **Both** found the worst moments, the best moves, and told the user from the program each time. That was easy: the program opens every fight with the same aura, and lets go of spells half cast.
- **Neither** can see miscasts or intentions. A storyboard doesn't show an enemy's wind-up, so not whether a blow could have been dodged.
- **Cost** was alike: 113,000 tokens against 91,000.

## What to do with it

- Use it beside the old scripts on a new fight: they are quick and fit for wide sweeps, this one shows whether a fight can be played well, and by whom. Don't read a fight's difficulty off either.
- Next: ideas that hold a spell until a group has gathered, or walk until enemies line up.
- Recordings of other people, above all of a beginner, would turn the general levels from guesses into measurements.
