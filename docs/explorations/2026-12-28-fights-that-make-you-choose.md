# 2026-12-28: Fights that make you choose

The user: "I'm trying to think about how we can make more interesting balanced encounters with fun challenges and decisions. Ideally without me needing to test and iterate on every one in the long term." The benches so far say how much a pack hurts. This trial asks whether it matters what you do about it.

## In short

- **A choice can be measured.** The same script with six plans meets the same pack from the same 24 starts. Where all plans end alike there is no choice; where they differ a lot, seeing the right one is the fight.
- **The best plan does change with the fight,** but one idea wins most often: go for those at the back first. In the 15 fights with somebody at the back, always running in at them costs 0.18 more than the best plan for each fight and always shooting them from a distance 0.19, against 0.56 for always going for the nearest and 0.64 for keeping far off.
- **The clearest choice is a brute with two menders.** In the open, going past the brute to the menders never ends in a fall. Fighting whoever is nearest falls in 58 % and isn't done in 75 s in another 25 %.
- **Too easy and too hard look the same here:** twelve goblins and two brutes in a corridor leave nothing to choose, because every plan wins the first and loses the second.
- **Waves change how hard a fight is more than what to do in it.** 8 s apart they are as hard as everybody at once, 16 s apart about half as many fights are lost, and saving runes for the next wave never paid.

## The plans

All are `person`, with its ward up from the start, its heals and its pace ([a script closer to the user](2026-12-28-a-script-closer-to-the-user.md)). Only where it goes and whom it goes for differ (`game/tools/packs/bench.ts`).

| Plan | What it does |
| --- | --- |
| stand | Stays where it is |
| person | Goes for the nearest, 5.5 u away |
| kite | The same, 9 u away |
| snipe | Goes for those at the back, 5.5 u away |
| dive | The same, 2.5 u away. With nobody at the back: the nearest, 2.5 u away |
| breakout | First runs to one side, through whoever stands there, until nobody is ahead, then as `person`. On open ground they all stand on that side, so it runs through the whole pack |

## Results

Share of 24 fights it fell in. "Cost" is health bars lost, and one more for a fall or a fight not won in 75 s. With nobody at the back (goblins, brutes, the knight), `snipe` is the same plan as `person`, and the two are counted as one. The best plan is by cost; the last column is how often it stays best when the 24 fights are drawn again.

| Pack | Ground | Best plan | Its cost, falls | `person` | Sure |
| --- | --- | --- | --- | --- | --- |
| brute, 2 menders, 2 goblins | open | dive | 0.03, 0 % | 1.73, 58 % | 99 % |
| | two sides | snipe or dive | 0.29, 4 % | 2.24, 83 % | 56 % |
| | corridor, both ends | dive | 0.90, 20 % | 2.15, 87 % | 90 % |
| 4 archers, 6 goblins | open | snipe | 0.40, 0 % | 0.64, 12 % | 93 % |
| | two sides | snipe | 0.62, 0 % | 0.73, 8 % | 74 % |
| | corridor, both ends | dive | 1.32, 41 % | 2.16, 87 % | 98 % |
| 4 archers, 2 grabbers, 2 goblins | open | breakout | 0.44, 4 % | 0.74, 4 % | 86 % |
| | two sides | person | 0.54, 4 % | 0.54, 4 % | 81 % |
| | corridor, both ends | snipe | 1.52, 50 % | 2.30, 95 % | 84 % |
| 2 shields, 2 archers, 4 goblins | open | dive | 0.14, 0 % | 0.21, 0 % | 83 % |
| | two sides | breakout or snipe | 0.30, 0 % | 0.72, 25 % | 55 % |
| | corridor, both ends | none | 1.98, 83 % | 2.10, 91 % | 55 % |
| drummer, brute, 6 goblins | open | breakout | 0.23, 0 % | 0.62, 16 % | 88 % |
| | two sides | dive | 0.22, 0 % | 0.41, 0 % | 96 % |
| | corridor, both ends | person | 0.77, 12 % | 0.77, 12 % | 79 % |
| 2 brutes, 4 goblins | open | dive | 0.22, 4 % | 1.13, 50 % | 99 % |
| | two sides | dive | 0.25, 8 % | 1.21, 54 % | 99 % |
| | corridor, both ends | none | 2.05, 95 % | 2.05, 95 % | 67 % |
| knight, 6 skeletons | open | person | 0.34, 0 % | 0.34, 0 % | 98 % |
| | two sides | person | 0.50, 4 % | 0.50, 4 % | 74 % |
| | corridor, both ends | breakout | 0.96, 16 % | 1.09, 20 % | 66 % |
| 12 goblins | open, two sides | any but breakout | 0.10 to 0.18, 0 % | 0.10, 0.16 | |
| | corridor, both ends | breakout | 0.04, 0 % | 0.25, 0 % | 99 % |

## What seems to make a choice

- **Somebody at the back who matters more than who is in front:** a mender, archers. That is most of the choices here, so a game made only of these would teach one answer.
- **Fights where that answer is wrong, or half right:** the drummer's pack in a corridor, where fighting the nearest costs 0.77 and going for the drummer 0.97 or 1.15. With archers behind grabbers in the open, shooting the archers from a distance falls in 4 % and running in at them in 41 %.
- **Ground turns a fair fight into a lost one.** In a corridor 6 u wide with enemies at both ends, shields with archers and two brutes have no good answer with these runes. That needs a wider place, a way out or fewer enemies.

## A hole in the brute?

A single brute hardly ever hit a script that walked sideways 1.5 to 4.5 u away: it lost under 0.05 health bars in 8 fights at each distance. It did nearly as well at 5.5 u, so this alone doesn't explain why `dive` does so much better than `person` against two of them (4 % falls against 50 %). A person may find the same. Whether that is a skill or a hole is for a fight with the user to show.

## Waves

The user asked whether any of the fights have waves or reinforcements. None of the above did, so the same enemies were met all at once and in three waves, from the two sides in turn: goblins, archers and a brute, with the small ones first or the big one first, and skeletons twice with a dead knight and archers last. 16 fights each. Falls over the three groups together (48 fights):

| When the next wave comes | `person` | snipe | dive | kite | saver | lingerer |
| --- | --- | --- | --- | --- | --- | --- |
| all at once | 54 % | 37 % | 29 % | 56 % | 66 % | 58 % |
| every 8 s | 58 % | 27 % | 27 % | 58 % | 56 % | 58 % |
| every 16 s | 27 % | 10 % | 8 % | 41 % | 66 % | 42 % |
| when two are left | 33 % | 8 % | 22 % | 47 % | 64 % | 27 % |
| when all are beaten | 18 % | 6 % | 12 % | 25 % | 41 % | 21 % |

Two new plans, both as `person`: `saver` casts one rune at a time, and only with more than three ready, while six enemies or fewer stand. `lingerer` keeps away from the last three until its runes and health are back.

- **The time between waves sets how hard it is.** Waves 8 s apart are as hard as everybody at once. At 16 s the plans that go for the nearest or for the back lose half as many fights, or fewer. A full set of runes takes 14 s to come back.
- **Saving runes never was the best plan.** It lets the small ones live longer, and they do harm meanwhile. A wizard with one rune of each element also can't save more than one set.
- **Waves alone add no new choice here.** Going for those at the back stays best for both goblin groups however the waves come. Only the skeletons change it: keep far off when they come at once or 8 s apart, fight the nearest, or shoot at the back, when they are spread out.
- **Not tested well: running off to recover.** The lingerer is hurt while it does so, and gains little. The user says he can outrun nearly everything, so leaving two alive while his runes come back may work far better for him than it does here. That would be a real choice, and a hole if it always works.

## How far to trust it

- **The plans are crude, and one plan lasts the whole fight.** The user changes his: in his replayed fights he killed the shaman and then the fire pots first, but shot at the beekeepers while the goblins came. So a big difference between plans says there is a choice; it doesn't say he would miss it.
- **Falls are the script's.** Its average fits six of his fights, and no other person's.
- **Nothing here measures fun.** It finds fights where the choice counts, and throws out those where it doesn't.
- Standing still is worse than it would be for a person, who would raise a wall.

## Next

The user's idea of a place where agents build fights, guess how they play and get rated fits this well: the trial picks fights and makes the guess, and his ratings show where the guess is wrong. Six of these fights are handed to it with guesses, one of them with no choice on purpose. If the guesses hold, new packs can be sorted this way without him. If not, the misses say what the scripts lack.

To run it again: `game/tools/packs/plans.probe.ts`, then `plans.py`; the waves are `waves.probe.ts`.
