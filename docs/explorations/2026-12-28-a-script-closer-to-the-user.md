# 2026-12-28: A scripted wizard closer to the user

The user, on the [fight storyboards](https://claude.ai/artifact/Jar6dg6buTcAFSFH6HdfFE): "It's hard to make a real AI I suppose, but we should try to make it closer". The bench's wizard only attacked, and its health was put back as it fell. This one is built from what he does: `person` in `game/tools/packs/bench.ts`.

## In short

- **What was missing was the ward.** He puts a plain ward on once he has been hurt, and keeps it up from then on, over several fights. Against the six packs he has fought, the new script falls in 18 of 36 fights without its ward, and in none with it.
- **In his hardest fight it now loses about what he lost:** 112 health on average where he lost 117, and it heals 67 where he healed 84. Its six tries range from 52 to 232, and it fell in one. The script that only attacks lost 276.
- **With a ward up, most packs are easy.** Over 31 packs it falls in 9 % of the fights, against 35 % without the ward, and 18 packs never bring it down in 12 tries.
- **What still beats a warded wizard:** a rider or a brute with a mender, brutes in general and in a corridor above all, archers with grabbers, and archers with others at both ends of a corridor.

## What he does

Read from six stretches of two F9 reports (five minutes, about 70 enemies), replayed exactly, spell by spell.

| Habit | In his fights | In the script |
| --- | --- | --- |
| Ward | Puts a plain one on after losing more than half his health (41 left), or after the fight, and then wears it for the rest of the evening. It costs no runes, only Concentration when hit | Goes on under 60 % health, and is renewed when it is gone and there is Concentration for it (over 50). On the bench it is up from the start |
| Healing | One Life rune on himself, five times at 37 to 60 health in the hardest fight, once or twice after others | One Life rune under 60 % |
| Holding back | Between those heals he casts nothing but at who is within about a step. His other runes are full by then, so the next one back is Life, about 3 s later | The same, with who is within 2.5 u |
| Pace | A spell every 3.5 to 4 s while there is somebody to hit, slower with more room | 1.5 s of pause after each spell, which gives one every 3.7 s |
| Runes | Never under 3.6 | Under 3 now and then |

Left out: Mist aura with Opening (twice, in one fight), a drawn frost field, his ice bow, and charged rocks. They were too few to call habits.

## How close it comes

Put into the start of his fights, at six moments a third of a second apart. Means of the six: health lost, healed after the slash, and how long.

| Fight | He | New script | Attacks only (`human`) |
| --- | --- | --- | --- |
| 4 archers, 2 wheels, 3 goblins, grabber | 117 / 84, 65 s | 112 / 67, 42 s, fell once | 276, would have died in all six |
| beekeepers, goblins, archer | 42 / 21, 60 s | 42 / 11, 34 s, fell once | 19, 31 s |
| 15 skeletons and a few more | 40 / 21, 44 s | 23 / 4, 33 s | 13, 35 s |
| dead knight, 11 skeletons | 18 / 0, 34 s | 24 / 7, 43 s | 16, 40 s |
| fire pots, grabber, shieldbearer | 10 / 0, 76 s | 6 / 0, 27 s | 7, 30 s |
| 3 grabbers, 2 goblins | 0, 24 s | 0, 15 s | 0, 15 s |

- **The order is his,** and the averages are near his. A single try says little: the beekeepers cost it anything from 0 to 101.
- In four of the six he had his ward on already, and any script carries that on. So those four say nothing about the ward.
- It is quicker than he is almost everywhere, because it always knows where the next enemy is.
- **Not quite the same enemies.** The scripts met archers with [the aim they have now](../decisions/code/2026-12-28-aim-ahead-by-the-walk-they-get.md), patched into the old build; he met them before that.
- **Few fights, and the same ones the habits were read from.** Only a new report can test it properly.

## The packs again

The same bench as in [what each role brings](2026-12-28-what-each-role-brings.md), 12 fights each. The ward is up from the start; "without" is the same script that never casts one (`bare`). Lost is in health bars and can pass 1 through healing.

| Pack | Falls | Lost | Falls without | Lost without |
| --- | --- | --- | --- | --- |
| rider, mender, 2 grabbers | 8 of 12 | 1.26 | 12 | 1.44 |
| brute, mender, 2 archers, 2 goblins | 5 | 0.81 | 8 | 1.34 |
| brute, mender, 2 grabbers, 2 goblins | 4 | 0.77 | 4 | 1.03 |
| 4 archers, 2 grabbers, 2 goblins | 3 | 0.71 | 10 | 1.41 |
| 3 archers, 2 shields, 2 grabbers | 2 | 0.83 | 10 | 1.48 |
| brute, 2 archers, 2 grabbers | 2 | 0.75 | 6 | 1.34 |
| dead knight, 6 skeletons | 2 | 0.55 | 8 | 1.30 |
| 4 archers, 2 goblins, 2 grabbers behind | 2 | 0.48 | 10 | 1.26 |
| 3 archers, 2 wheels, 2 grabbers | 1 | 0.97 | 8 | 1.56 |
| 4 archers, 2 shields, 2 goblins | 0 | 0.50 | 9 | 1.84 |
| 4 archers, 4 goblins | 0 | 0.31 | 3 | 1.09 |
| 4 archers, 2 wheels, 2 goblins | 0 | 0.20 | 2 | 1.26 |
| 16 goblins | 0 | 0.18 | 1 | 0.99 |

Of the other 18 packs, four brought it down once and the rest never.

**What holds:** something big with a mender is the hardest, crowds are cheap, and most groups like those on the roads are easy. **What changes:** wheels before archers no longer add anything, and shields before them add less than they did. Archers do better with grabbers than with a screen. The ward takes three quarters of each arrow for as long as Concentration lasts, and most packs don't hit often enough to wear it out.

### Sides and corridors again

Lost, and how many of 12 fights it fell in:

| Pack | Open: one side | two sides | all round | Corridor: one end | both ends |
| --- | --- | --- | --- | --- | --- |
| 8 goblins | 0.07 | 0.13 | 0.13 | 0.07 | 0.13 |
| 16 goblins | 0.18 | 0.19 | 0.19 | 0.11 | 0.16 |
| 4 archers | 0.12 | 0.12 | 0.04 | 0.60 | 0.68 |
| 4 archers, 6 goblins | 0.55, 2 falls | 0.50, 1 | 1.07, 3 | 0.56, 1 | 1.31, **9** |
| 2 shields, 2 archers, 4 goblins | 0.31 | 0.32, 1 | 0.60, 2 | 0.61, 3 | 1.12, **9** |
| 4 grabbers, 4 goblins | 0.15 | 0.10 | 0.18 | 0.18 | 0.12 |
| 2 brutes, 4 goblins | 0.54, 5 | 0.71, 7 | 0.75, 7 | 1.19, **12** | 1.14, **12** |

Against [where they stand](2026-12-28-where-they-stand.md):

- **Holds:** archers with others at both ends of a corridor, brutes in any corridor, and mixed packs all round.
- **Shrinks:** both ends cost archers with goblins 2.3 times one end, not seven times.
- **Gone:** two sides on open ground cost hardly more than one, except with brutes.

## For the user

**On the roads the plain ward decides most fights.** It costs no runes, stays up between fights, and takes 75 % off everything (`STRUCT.wardSoftens`). He chose that number himself, and [the shield nerf](../decisions/design/2026-12-28-walls-spread-thin.md) left it alone because it was the mildest of the shields for somebody who stands still among goblins. In a real fight it is up nearly all the time, since most packs hit too seldom to wear it out. Whether that is how he wants it is his call. Nothing is changed here.

## Open

- The difficulty estimate in [where they stand](2026-12-28-where-they-stand.md#real-against-perceived) was fitted to the old scripts, without a ward.
- Pairs of roles, the gap between archers and the number of goblins are not measured again.
