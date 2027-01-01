# 2027-01-01: A very strong wizard with human hands

The user, on the [wizard that thinks ahead](2026-12-30-a-wizard-that-thinks-ahead.md): "it could be good to have one that is very strong. It should still avoid "cheating" like being able to instantly move the mouse cursor, instantly pressing keys etc. Then it could potentially identify very strong playstyles, and judge if an encounter is even possible".

It is the level `master` in `game/tools/wizard` (README there). Its mouse travels, its keys take time, it sees late and knows only what the screen shows. It attacks with any mix of runes, not with a list somebody wrote, and misjudges nothing. "Harm" below is health bars lost, a fall counted as one more.

## In short

- **No fight we have is close to unbeatable.** It won 37 of 40 tries at the ten hardest fights it wasn't tuned on, and lost one.
- **Haste is what it needs most.** Without Blink it does as well.
- **Neither speed nor variety makes it strong.** At the user's pace, or with one attack, it wins as often and loses no more.
- **Cold isn't weaker than Fire in fights,** though it deals less damage.
- **"New combat" closes the gap between kiting and the front for a wizard at the user's level,** by making kiting harder, not the front easier. The very strong one wins with every style by both sets of rules, and kiting costs it least.

## What it can't say

It plans in an exact copy of the fight and weighs dozens of ideas each time. So a win means human hands can do it, not that a person would. It plays alone: nothing here is about co-op. Small samples: two wins more or less of 24 is luck.

All numbers of `master` are from after its mixes were put right (at first it sometimes pressed runes that cancel each other), with `--secs 420`.

## Can it be won?

The bare stone, the long stone, kegs while they call, sung from outside, light to light, the closing hedge, and step 6 of the crowd, the bows, the dead knights and the waves, four tries each: 37 of 40 won, one lost (the waves), two not over in seven minutes.

## What does it need?

Six hard fights, four tries each. The last column is the difference from "everything", try by try, with its standard error:

| | Attacks a minute | Runes in each | Won of 24 | Harm | Difference |
| --- | --- | --- | --- | --- | --- |
| Everything | 17 | 2.0 | 23 | 0.61 | |
| Half the wait between spells (60 ticks) | 22 | 1.7 | 24 | 0.58 | -0.03 (0.18) |
| The hands, pace and aim of `player` | 12 | 2.2 | 22 | 0.46 | -0.15 (0.18) |
| Two attacks: Lightning, Arcane, Fire, thrown or as a burst | 15 | 3.0 | 24 | 0.59 | -0.02 (0.16) |
| No Blink | 17 | 2.1 | 24 | 0.50 | -0.11 (0.18) |
| No ward | 17 | 2.2 | 23 | 0.72 | 0.12 (0.17) |
| No Haste | 14 | 2.2 | 20 | 1.12 | **0.52 (0.28)** |

- Only Haste stands out, and mostly in two fights (kegs and bones, light to light).
- The user saw it play far faster than they do and use many spells, and asked whether that is best or how the program happens to play. It is how it plays: slower, it casts bigger spells and does as well. What is left to make it strong is that it tries each move in a copy of the fight first; that is a guess, not measured.
- **A trap:** given up after three minutes, slow wizards look weak, since an unfinished fight isn't a won one.

## Is Cold underpowered?

The user's question, since they use Fire, Lightning, Earth and Arcane for damage and saw the wizard use Cold mostly for Ice. Five dummies packed together, the best ring of any mix of up to five runes:

| Runes of each | With Fire | With Cold and Water (Ice) | With Cold, no Water | With neither |
| --- | --- | --- | --- | --- |
| 1 | 390 | 430 | 240 | 230 |
| 2 | 640 | 628 | 450 | 440 |
| 4 | 775 | 628 | 510 | 550 |

Six fights, harm with everything, without Cold and without Fire:

| | Everything | No Cold | No Fire |
| --- | --- | --- | --- |
| `player` with any mix (48 tries) | 1.48 | 1.58 | 1.21 |
| `master` (24 tries) | 0.39 | 0.43 | 0.22 |
| `master`, four runes of each, enemies 1.5 times as tough (24 tries) | 0.18 | 0.29 | 0.18 |

- Without Water, Cold adds next to no damage, but its slowing makes up for it in fights: both wizards do without Fire more easily than without Cold (0.37, standard error 0.14, and 0.21, 0.16).
- Deeper pools favour Fire for damage, since nothing has to be mixed any more. On small enemies the first Cold rune does nearly all the slowing.
- `master` has Cold in a third of its attacks, and in almost half when it can't use Fire.

## Styles

`--skills master+front` and so on: `kite` stays away, `front` stays among them (rings, blows, wards, walls, heals, no Blink), `charge` is `front` with a Blink that carries elements. They go off where it lands by the new rules only; by today's they go off on the spot it left, so its first two columns aren't a real charge. They only say what it may cast and how near it likes to be; nobody tuned one against another. The six fights of [New combat](../decisions/design/2027-01-01-new-combat-as-one-switch.md), today's rules and then the new ones:

| | Won | Harm | Won, new rules | Harm, new rules |
| --- | --- | --- | --- | --- |
| `player+kite` (48 tries) | 30 | 1.76 | 23 | 2.40 |
| `player+front` | 25 | 2.52 | 27 | 2.57 |
| `player+charge` | 25 | 2.46 | 23 | 2.55 |
| `master+kite` (24 tries, 22) | 24 | 0.23 | 22 | 0.30 |
| `master+front` (24, 23) | 23 | 0.65 | 23 | 0.65 |
| `master+charge` (24, 23) | 23 | 0.63 | 22 | 0.59 |

The run of `master` by the new rules was stopped with 4 of its 72 tries missing. The rows of `player` are from before `kite` was forbidden the frost spray.

- At the user's level the front costs 0.76 more than kiting by today's rules (95 %: 0.46 to 1.06) and 0.17 by the new ones (-0.17 to 0.52).
- For the very strong one it costs 0.41 more by today's rules (standard error 0.16) and 0.32 by the new ones (0.15): no clear change.
- The fights differ: where a stone has to be held, the front and the charge win 8 of 8 and kiting 1.
- What would help those who stand close is something that makes standing there cheaper, rather than one more limit on getting away.
