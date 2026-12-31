# How hard the land stories' fights are

2026-12-31. The user, after the gang's chief: "we should probably use our new wizard AI to make sure the fights are reasonably challenging" (chat). So the [scripted wizard](2026-12-30-a-wizard-that-thinks-ahead.md), at the level fitted to the user (`player`), played the fights of all ten land stories alone, on their kept lands (`game/tools/wizard/stories.mjs`).

**What to aim for.** In the user's nine rated fights fun was 2 under 0.1 health bars lost, 3 at 0.3 to 0.6 and 4 from 0.7. The same day the user asked for a mix: some trivial fights, where a whole trail of small goblins goes down in one blast, most of them medium to hard, a few especially hard. So a small number below isn't a fault by itself; a story with nothing else is.

## What came out

- **The stories have that mix.** Of 89 fights measured, 19 cost under 0.2 health bars, 49 between 0.2 and 0.6, and 21 more.
- **The game's own rule does much of the work.** A stop grows after easy fights. Grown by two, the war's water hole goes from 0.13 to 0.35, the evening class's three small lessons from about 0.15 to 0.3 to 0.5. They are easy for whoever meets them first.
- **The gang's chief was the odd one:** a last fight that cost 0.22, less than most fights on the way to it. [Changed](../decisions/design/2026-12-31-the-chief-is-worth-fighting.md).
- **The supper bell had the most easy fights,** and two of them stayed easy when they grew, because all that came were more small goblins. The last fold and the four with the pot [changed](../decisions/design/2026-12-31-the-supper-bells-easy-fights-grow.md): 0.33 and 0.38 when grown by two, from 0.16 and 0.15. Kaja's quilt stays a walkover: it is the story's first fight.
- **The hardest are the cult's doorkeepers,** wherever they stand (four of six tries lost), the war's drill and the evening class's camp. Archers did much of the harm nearly everywhere.

## The numbers

Health bars lost by one wizard, before the supper bell's change and after the chief's, at the usual size (in brackets: grown by two). Six tries or more where there are brackets, otherwise two, so read those as easy, middling or hard and no closer. With "!" he fell at least once; with "…" at least one try wasn't over after 120 to 150 s, which says more about him than about the fight.

| Story | Easy, under 0.2 | Middling | Hard, from 0.6 |
| --- | --- | --- | --- |
| The taken | apiary 0.14 (0.39), cutters 0.16 (0.24) | march 0.30, ambush 0.43, besieged 0.45…, camp 0.48… | bridge 0.79 (0.88)!, barricade 0.91 |
| The gang | callers 0.17, village 0.19… | cutters 0.21, brawl 0.30, drill 0.38, potmakers 0.41, chief (leaders, barn beaten) 0.52 | carried 0.67!, overlook 0.86, chief 1.04!… |
| The lamps | – | crossfire 0.24, toll 0.24, ambush 0.38, callers 0.49 | camp 0.72! |
| The war | waterhole 0.13 (0.35) | village 0.20, bridge 0.22 (0.36), potmakers 0.29, callers 0.40, overlook 0.48 | straw 0.72, fort 0.73…, drill 1.50 |
| The evening class | toll 0.12 (0.29), waterclass 0.15 (0.47), coldclass 0.19 (0.42) | village 0.22, callers 0.28, ambush 0.29, cliff 0.33, overlook 0.54 | mine 0.78…, doorkeepers 0.97!, camp 1.49 |
| The long furrow | wallow 0.18 | village 0.26, oatfield 0.28, bell 0.32 (0.45), springwell 0.43, camp 0.46 | doorkeepers 1.00! |
| The lake | lakepike 0.02…, lake 0.12… | oldden 0.20, bedbearers 0.23, village 0.33, callers 0.43, crossfire 0.45, potmakers 0.47, lakeknoll 0.50!… | lakestreet 0.83…, bridge 1.00!, lakeyard 1.03! |
| The spare sun | – | pickets 0.26, circle 0.34, haulers 0.41, taken 0.44…, procession 0.47 | doorkeepers 1.23! |
| The oath | doorbridge 0.01 (0.01), besieged 0.10…, cutting 0.18 (0.20) | whitepath 0.21, stonecamp 0.24 (0.40), crossfire 0.30, apiary 0.38, sheepfold 0.40, steinar 0.57 | smallbarrows 1.00! |
| The supper bell | lastfold 0.02 (0.16), quilt 0.09 (0.14), trollpot 0.12 (0.15), chainbridge 0.17, village 0.19 (0.39)… | fleeces 0.21, dugin 0.36, goatroad 0.39 | watchgraves 0.71, stronghold 1.13… |

**Not measured:** fights he never reached or that begin only when somebody does something he doesn't know of (the lamps' stag and slow gate, the furrow's farm, road home and cabbages, the lake's vigil, the spare sun's pit, the oath's hollow, the troll's hollow, the barrow and the diggers). The last fights of the war, the class, the lake and the bell were begun but not won: each has a trick he doesn't know. The two on a bridge on the lake's and the taken land are hard on him because he stands still there.

**How far to trust it.** He plays about as well as the user on average, but can't say which of two close fights is harder. He came fresh and rested to each. Two wizards weren't tried.
