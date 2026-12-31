# Can an agent tell from a storyboard how a fight felt?

2026-12-31. The user asked whether a middle layer could help, between the [counted pressures](2026-12-31-measuring-what-a-fight-asks.md) and his own rating: "Maybe an agent reviewing fight storyboards and estimating how they think it could've been experienced based on that? (we may need to tweak storyboards to make them expressive in the right way)".

**In short:** agents can say what happened in a fight and how hard it felt, about as well as the health he lost does. They can't yet say how much fun it was: they think big sweeps are the fun, and his ratings followed the fights that hurt him. One reader is enough, since they agree with each other. **They can't foresee a fight from the scripted wizard's play:** for six new fights every guess, theirs and the builder's, was too hard and too fun, and they put the fights in the right order no better than chance.

## The storyboards

A group with `moments: true` ([tools/fights](../../game/tools/fights/README.md)) gets a frame for each change of danger instead of one per spell: another set of dangers, a heavy loss, three down at once, more enemies coming. The frame's title says which. The view is what the player's screen shows, and what is outside it is only an arrow. Time starts when the enemies notice the wizard. A line above says what the player had before that: time and spells to get ready, which enemies were on the screen, who came later. The user pointed out that it was missing: "This is pretty important. What I mean by context is that in most fights in the game right now, we have a relatively open field we're fighting in, I have time to put on whatever wards buffs I want ahead of time, but I usually can't see all the enemies that will be involved in the fight ahead of time".

## The test

Four agents (two Opus, two Sonnet) got pictures of eight fights the user had rated, as he played them, named A to H, with no ratings. "A passage open at both ends" was left out, since it has no words to compare with.

| Fight | His hard, fun | Theirs, hard | Theirs, fun | Did they catch what he wrote? |
|---|---|---|---|---|
| Two stones on the field | 4, 4 | 5 5 4 4 | 3 3 3 3 | Yes: shot to pieces at the start, better once away |
| A lane between rocks | 4, 4 | 4 4 4 4 | 3 3 3 3 | In part: boxed in and pressed, but not that crowd control was his plan |
| The brute and his friends | 2, 2 | 2 2 1 2 | 3 3 2 2 | Yes: never in danger from the brute; nobody saw the invisible walls |
| A drum in the village | 2, 3 | 3 3 3 3 | 3 3 3 3 | No: they wrote about the wheel bearer, he about quick kills and cleaning up |
| They have not seen you | 4, 4 | 4 4 3 3 | 4 4 4 4 | Yes: a strong opening, then nearly dying |
| Five goblins | 3, 3 | 3 3 3 3 | 5 5 5 5 | Yes: the earthquake, and more than he first saw (two of four) |
| A brute with two at his back | 2, 2 | 1 1 1 1 | 2 2 2 2 | Yes: the brute easily avoided |
| Hooks in front, bows behind | 1, 2 | 1 2 2 2 | 3 3 3 3 | Yes: over with the opening, though not which spell did it |

| Off by, on average | Hard | Fun |
|---|---|---|
| Opus | 0.38, 0.5 | 0.75, 0.75 |
| Sonnet | 0.62, 0.5 | 0.62, 0.62 |
| Always 3 | 1.0 | 0.75 |
| The builders, before anybody had played | 0.88 | 0.88 |

- **Hard:** they put 18.5 to 21 of 22 pairs of fights in his order. The health he lost alone gets 19. So the pictures add little to a plain number here.
- **Fun:** 14 to 15.5 of 21 pairs. The health he lost gets all 21. That is eight fights in two evenings and may well be chance, but it is worth asking him: is it coming through a fight that nearly beat you that makes it fun?
- **Agreement:** two readers differ by half a step or less on average.
- **Price:** about 110,000 tokens and 25 s for a reader of all eight, most of it an agent's start.

**Limits.** They saw the fight as he played it, health lost included, while the builders guessed before. The project's notes, with some of his remarks on fights, are in every agent's context from the start; they were told to ignore them and said they had, but the test wasn't blind.

**What they missed on the boards**, in all four's words: what was prepared before the fight, enemies without a shape in the legend, whether a blow could have been seen coming, how long a grab held. The first two are on the boards now.

## Guesses for the three pairs, sealed until he had rated them

The fairer test: guesses for fights he hasn't played, from the scripted wizard's plays at his level (a usual one and the worst of six). One Opus and one Sonnet reader, new boards. *Lost* is the script's median, in per cent of a health bar.

| Fight | Hard | Fun | Feelings | Lost | What they expect him to say |
|---|---|---|---|---|---|
| A gang on the turf | 2, 2 | 2, 3 | powerful | 20 | Standard: kill the small ones, kite the brute |
| Thorns at your back | 2, 2 | 3, 3 | powerful, tested or relieved | 13 | A bit interesting while boxed in, then easy |
| Six bows on the turf | 3, 3 | 3, 2 | tested, stretched | 18 | Arrows from everywhere, tedious to chase them down |
| Six bows among stones | 3, 3 | 4, 3 | clever, tested | 20 | The cover made it more interesting; slow end |
| A crowd on the turf | 4, 4 | 4, 4 | stretched, powerful, relieved | 41 | Intense, nearly swarmed, then easy |
| A gap in the rocks | 3, 3 | 4, 4 | powerful, tested | 26 | Satisfying to blow them all up at the gap |

If fun follows how much a fight hurts, the turf crowd should be the most fun and the thorns the least. If the readers are right, both crowds and the stones come first.

### Again, with the context

Those readers had been told that the player would prepare an opening spell. That was wrong: these six begin at once. So one new Opus and one new Sonnet reader got the boards with the line on what the player had before, and a brief on how these fights differ from most. This was written before anybody had looked at the user's ratings, though he had begun playing.

| Fight | Hard | Fun | Feelings | How sure |
|---|---|---|---|---|
| A gang on the turf | 2, 2 | 3, 2 | powerful | middle, middle |
| Thorns at your back | 3, 2 | 3, 3 | tested, clever, relieved, powerful | middle, middle |
| Six bows on the turf | 3, 3 | 3, 3 | tested, stretched, relieved | middle, middle |
| Six bows among stones | 3, 3 | 4, 4 | clever, tested | middle, low |
| A crowd on the turf | 4, 4 | 4, 4 | tested, powerful, relieved, stretched | middle, middle |
| A gap in the rocks | 3, 2 | 4, 4 | powerful, clever, tested | middle, middle |

The numbers hardly moved, never by more than one step. What they expect him to say did: the thorns are now tense "for a moment", and the turf crowd is about getting a ward and a big spell off in time.

### What he said

Rated the same day, blind to all guesses.

| Fight | Looks | Hard | Fun | Health lost | In short |
|---|---|---|---|---|---|
| A gang on the turf | 2 | 2 | 2 | 0.2 | |
| Thorns at your back | 2 | 1 | 2 | 0.3 | |
| Six bows on the turf | 3 | 2 | 2 | 0.3 | |
| Six bows among stones | 2 | 1 | 1 | 0.7 | They stood and shot at the stones |
| A crowd on the turf | 2 | 1 | 2 | 0.1 | "A full melee group is almost bound to be very easy in an open field" |
| A gap in the rocks | 2 | 2 | 3 | 0.2 | Clever, "though the payoff was cheapened a bit because I don't feel like I necessarily needed to be clever" |

| Off by, on average | Hard | Fun | Pairs in his order, of 9: hard | fun |
|---|---|---|---|---|
| First readers | 1.33, 1.33 | 1.33, 1.17 | 3.5, 3.5 | 4.5, 6.5 |
| Readers with the context | 1.5, 1.17 | 1.5, 1.33 | 2, 2.5 | 4.5, 4.5 |
| The builder | 1.5 | 1.5 | 2.5 | 4.5 |
| Chance, or always 3 | 1.5 | 1.0 | 4.5 | 4.5 |

- **No guess was too low.** Everybody thought each fight as hard as or harder than he did, and as fun or more fun.
- **Reading a play works, foreseeing one doesn't.** The same kind of reader had 18.5 to 21 of 22 pairs right when the boards showed his own play. Here they showed the scripted wizard's, who fights another fight (table below). So the weak link is more likely the player in the pictures than the reader. The test that would settle it, readers on his plays of these six, wasn't run.
- **Ground that lets you do something made the most of the same enemies:** the gap gained a step of fun and one of hard over the open crowd. The stones lost one of each, since the archers shot at them, and the thorns lost one of hard.
- **What was missing is need.** In the gap he had a plan that worked and noticed that he hadn't needed one.
- Fun didn't follow health lost: the stones cost him the most and were the least fun.

How the two fight the same five fights (all but the gap; he once each, the scripted wizard at his level six times each):

| | He | The scripted wizard |
|---|---|---|
| Blinks a fight, and how far | 1.8, 15 u | 0.7, 5 u |
| Attack spells a minute | 10 | 17 |
| Runes in one | 2.3 | 1.4 |
| Distance to the nearest enemy, median | 6.8 u | 4.4 u |
| Health lost, share of a bar | 0.21 | 0.36 |

Both begin with a ward and a big spell. Then he blinks right away from everybody and prepares the next big one, while the script stays among them and casts small ones.

**Tried since:** the scripted wizard was [taught the long Blink and bigger, rarer spells](2026-12-30-a-wizard-that-thinks-ahead.md#after-fifteen-rated-fights). It orders his rated fights no better. So a reader is for fights that he has played, and the scripted wizard for what a fight asks for.
