# 2026-12-28: A scripted wizard closer to the user

The user, on the [fight storyboards](https://claude.ai/artifact/Jar6dg6buTcAFSFH6HdfFE): "It's hard to make a real AI I suppose, but we should try to make it closer". The bench's wizard only attacked, and its health was put back as it fell. This one is built from what he does: `person` in `game/tools/packs/bench.ts`.

## In short

- **What was missing was the ward.** He puts a plain ward on once he has been hurt, and keeps it up from then on, over several fights. The same script without its ward falls in 17 of 36 fights against the six packs he has fought, and with it in 1.
- **In his hardest fight it now loses about what he lost:** 104 health on average where he lost 117, and it heals 77 where he healed 84. The old script lost 276.
- **With a ward up, most packs are easy.** Of 31 packs, 22 never brought it down in 12 tries. Archers behind wheels, near the top of the old table, take 0.2 of a health bar.
- **What still beats a warded wizard:** something big with a mender, something big with archers or grabbers, and archers with goblins at both ends of a corridor.

## What he does

Read from six stretches of two F9 reports (five minutes, about 70 enemies), replayed exactly, spell by spell.

| Habit | In his fights | In the script |
| --- | --- | --- |
| Ward | Puts a plain one on after losing more than half his health (41 left), or after the fight, and then wears it for the rest of the evening. It costs no runes, only Concentration when hit | Goes on under 60 % health, and is renewed whenever it is gone. On the bench it is up from the start |
| Healing | One Life rune on himself, five times at 37 to 60 health in the hardest fight, once or twice after others | One Life rune under 60 % |
| Holding back | Between those heals he casts nothing but at who is within about a step. His other runes are full by then, so the next one back is Life, about 3 s later | The same, with who is within 2.5 u |
| Pace | A spell every 3.5 to 4 s while there is somebody to hit, slower with more room | 1.5 s of pause after each spell, which gives one every 3.7 s |
| Runes | Never under 3.6 | Under 3 now and then |

Left out: Mist aura with Opening (twice, in one fight), a drawn frost field, his ice bow, and charged rocks. They were too few to call habits.

## How close it comes

Put into the start of his fights, at six slightly different moments each. Health lost, and healed after the slash:

| Fight | He | New script | Old script (`human`) |
| --- | --- | --- | --- |
| 4 archers, 2 wheels, 3 goblins, grabber | 117 / 84, 65 s | 104 / 77, 49 s | 276, would have died in all six |
| dead knight, 11 skeletons | 18 / 0, 34 s | 42 / 23, 65 s | 16, 40 s |
| 15 skeletons and a few more | 40 / 21, 44 s | 16 / 0, 33 s | 13, 35 s |
| beekeepers, goblins, archer | 42 / 21, 60 s | 20 / 7, 36 s | 19, 31 s |
| fire pots, grabber, shieldbearer | 10 / 0, 76 s | 7 / 0, 29 s | 7, 30 s |
| 3 grabbers, 2 goblins | 0, 24 s | 1, 15 s | 0, 15 s |

- **The hard fight is much closer, the easy ones are as they were.** There he had his ward on already in four of the five, and any script carries that on.
- In half of its tries at the knight it wandered on into the next groups (up to 41 enemies), which is why those last longer and cost more.
- It is quicker than he is almost everywhere, because it always knows where the next enemy is.
- **Few fights, and the same ones the habits were read from.** Only a new report can test it properly.

## The packs again

The same bench as in [what each role brings](2026-12-28-what-each-role-brings.md), 12 fights each, with the ward up from the start. "Lost" is in health bars and can pass 1 through healing.

| Pack | Falls | Lost | Lost by the old script |
| --- | --- | --- | --- |
| rider, mender, 2 grabbers | 75 % | 1.07 | 3.72 |
| brute, mender, 2 grabbers, 2 goblins | 42 % | 0.74 | 1.10 |
| 4 archers, 2 grabbers, 2 goblins | 25 % | 0.74 | 0.91 |
| brute, mender, 2 archers, 2 goblins | 25 % | 0.73 | 1.76 |
| brute, 2 archers, 2 grabbers | 17 % | 0.80 | 1.17 |
| dead knight, 6 skeletons | 17 % | 0.54 | 0.70 |
| 4 archers, 2 goblins, 2 grabbers behind | 17 % | 0.46 | 1.08 |
| 3 archers, 2 wheels, 2 grabbers | 8 % | 0.87 | 1.37 |
| 3 archers, 2 shields, 2 grabbers | 0 | 0.77 | 1.79 |
| 4 archers, 2 shields, 2 goblins | 0 | 0.50 | 2.04 |
| 4 archers, 4 goblins | 0 | 0.31 | 0.88 |
| 4 archers, 2 wheels, 2 goblins | 0 | 0.20 | 2.10 |
| 16 goblins | 0 | 0.18 | 0.34 |

(A brute, a drummer and six goblins fell it once in 12 too. The other packs never did, and cost it 0.04 to 0.57.)

**What holds:** something big with a mender is the hardest, crowds are cheap, and most packs on the roads are easy. **What changes:** a screen in front of archers is no longer worth more than the archers, and grabbers with archers are worth more than before. The ward takes three quarters of each arrow for as long as Concentration lasts, and most packs don't hit often enough to wear it out.

### Sides and corridors again

Lost, and the share of 12 fights in which it fell:

| Pack | Open: one side | two sides | all round | Corridor: one end | both ends |
| --- | --- | --- | --- | --- | --- |
| 16 goblins | 0.18 | 0.19 | 0.19 | 0.11 | 0.16 |
| 4 archers | 0.12 | 0.12 | 0.04 | 0.60 | 0.66 |
| 4 archers, 6 goblins | 0.54, 8 % | 0.50, 8 % | 1.04, 25 % | 0.54, 8 % | 1.13, **75 %** |
| 2 shields, 2 archers, 4 goblins | 0.29 | 0.32, 8 % | 0.68, 17 % | 0.58, 25 % | 1.04, **83 %** |
| 4 grabbers, 4 goblins | 0.15 | 0.10 | 0.16 | 0.18 | 0.12 |
| 2 brutes, 4 goblins | 0.46, 42 % | 0.59, 50 % | 0.59, 50 % | 0.96, **100 %** | 0.86, **100 %** |

So the main findings of [where they stand](2026-12-28-where-they-stand.md) hold for a warded wizard where archers come with somebody else, or where a brute stands in a corridor. Two sides on open ground cost nothing extra.

## For the user

**On the roads the plain ward decides most fights.** It costs no runes, stays up between fights, and takes 75 % off everything (`STRUCT.wardSoftens`). He chose that number himself, and [the shield nerf](../decisions/design/2026-12-28-walls-spread-thin.md) left it alone because it was the mildest of the shields for somebody who stands still among goblins. In a real fight it is up nearly all the time, since most packs hit too seldom to wear it out. Whether that is how he wants it is his call. Nothing is changed here.

## Open

- The difficulty estimate in [where they stand](2026-12-28-where-they-stand.md#real-against-perceived) was fitted to the old scripts, without a ward.
- Pairs of roles, the gap between archers and the number of goblins are not measured again.
