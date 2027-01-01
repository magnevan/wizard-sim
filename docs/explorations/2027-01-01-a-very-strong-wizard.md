# 2027-01-01: A very strong wizard with human hands

The user, on the [wizard that thinks ahead](2026-12-30-a-wizard-that-thinks-ahead.md): "it could be good to have one that is very strong. It should still avoid "cheating" like being able to instantly move the mouse cursor, instantly pressing keys etc. Then it could potentially identify very strong playstyles, and judge if an encounter is even possible".

It is the level `master` in `game/tools/wizard` (README there). Its mouse travels, its keys take time, it sees late and knows only what the screen shows. It attacks with any mix of runes, not with a list somebody wrote, and misjudges nothing. "Harm" below is health bars lost, a fall counted as one more.

## In short

- **No fight we have is close to unbeatable.** It won 40 of 40 tries at the ten hardest fights it wasn't tuned on.
- **Haste is what it needs most, Blink least** of the big tools.
- **Speed and variety aren't what makes it strong.** At the user's pace it wins as often and loses no more, and one attack does nearly as well as any mix.
- **"New combat" closes the gap between kiting and the front for a wizard at the user's level,** by making kiting harder, not the front easier. The very strong one plays every style about as well by both sets of rules.

## What it can't say

It plans in an exact copy of the fight and weighs dozens of ideas each time. So a win means human hands can do it, not that a person would. It plays alone: nothing here is about co-op. Small samples: two wins more or less of 24 is luck.

## Can it be won?

The bare stone, the long stone, kegs while they call, sung from outside, light to light, the closing hedge, and step 6 of the crowd, the bows, the dead knights and the waves: 40 of 40, harm 0.67 (four tries each, 32 spells a minute).

## What does it need?

Six of those fights, four tries each, one thing taken away:

| | Won of 24 | Harm |
| --- | --- | --- |
| Everything | 24 | 0.63 |
| No Blink | 22 | 0.88 |
| Only from afar | 22 | 0.92 |
| No ward | 22 | 1.14 |
| Only close up (rings, blows, no Blink) | 23 | 1.16 |
| One attack (burst of Lightning, Arcane, Fire) | 22 | 1.53 |
| A Lightning turret in place of Haste | 19 | 1.45 |
| No Haste | 19 | 1.79 |
| A Fire and Earth weapon in place of Haste, close up | 13 | 2.21 |

The Sigil has one binding, so a weapon or a turret costs Haste. With everybody's health times 1.5 it won 17 of 18 (1.00), times 2 15 of 18 (1.65).

These two tables are from before friendly fire went and with 60 ticks between spells; the ones below have today's rules.

## Is its speed what makes it strong?

The user saw that it plays far faster than they do, spends its runes at once and uses many spells, and asked whether that is best or how the program happens to play. Six hard fights, four tries each:

| | Attacks a minute | Runes in each | Won of 24 | Harm | A win takes |
| --- | --- | --- | --- | --- | --- |
| As it was | 22 | 1.7 | 23 | 0.88 | 90 s |
| The hands, pace and aim of `player` | 12 | 2.5 | 22 | 0.48 | 144 s |
| Two attacks (Lightning, Arcane, Fire, thrown or as a burst), given up at 180 s | 17 | 3.0 | 21 | 1.07 | 67 s |

- Fast, it spends its runes on small spells; slow, it waits and casts bigger ones. Most of the difference in harm is the fight with bows (1.9 against 0.4).
- On six other fights, 60 ticks between spells lose 0.66 (24 of 24 won), 120 ticks 0.26 (23), 200 ticks 0.42 (21). So the level now waits 120.
- **A trap:** given up after three minutes, slow wizards look weak, since an unfinished fight isn't a won one. `--secs 420` for these.

## Styles

`--skills master+front` and so on: `kite` stays away, `front` stays among them (rings, blows, wards, walls, heals, no Blink), `charge` is `front` with a Blink that hits whoever it lands among. They only say what it may cast and how near it likes to be; nobody tuned one against another. The six fights of [New combat](../decisions/design/2027-01-01-new-combat-as-one-switch.md), today's rules and then the new ones:

| | Won | Harm | Won, new rules | Harm, new rules |
| --- | --- | --- | --- | --- |
| `player+kite` (48 tries) | 30 | 1.76 | 23 | 2.40 |
| `player+front` | 25 | 2.52 | 27 | 2.57 |
| `player+charge` | 25 | 2.46 | 23 | 2.55 |
| `master+kite` (24 tries) | 23 | 0.38 | 23 | 0.53 |
| `master+front` | 23 | 0.52 | 24 | 0.66 |
| `master+charge` | 24 | 0.54 | 23 | 0.65 |

- At the user's level the front costs 0.76 more than kiting by today's rules (95 %: 0.46 to 1.06) and 0.17 by the new ones (-0.17 to 0.52).
- The fights differ: where a stone has to be held, the front and the charge win 8 of 8 and kiting 1.
- What would help those who stand close is something that makes standing there cheaper, rather than one more limit on getting away.
