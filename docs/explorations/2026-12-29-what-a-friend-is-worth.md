# 2026-12-29: What a friend is worth in a fight

The user: "I wonder if we should try to make two player versions of the fights as well. I'm thinking we need to explore how to tune difficulty when its about different number of players". This measures what a second wizard changes, and which way of making the enemies stronger gives the fight back. Six [fights for two](../decisions/design/2026-12-28-fights-to-rate.md) put the answer to players.

## In short

- **Against the same enemies, each of two wizards loses about a third of what one alone does**, in half the time. A friend is worth far more than half: two set out with twice the runes, and every enemy that dies early never strikes.
- **More enemies make it a fight again.** With half as many again (rounded up) each of two pays nearly what one did alone, and with twice as many a little more, but the fight gets riskier: it is lost nearly three times as often.
- **Sturdier enemies mostly make it longer.** Twice the health on the same enemies costs each wizard two thirds of the solo price, and takes as long as the solo fight did.
- **Enemies that hit half as hard again** cost about half the solo price: the fight is over too soon for it to matter.
- **About three more enemies for every four** is where a fight for two should start. Crowds of goblins hardly get harder at all, whatever is done to them.
- **The roads give a friend much less than that**: at a typical stop a sixth more enemy health. How much harder a stop gets after easy fights hides it.

## The numbers

Nine of the fights to rate, 16 tries of each with one scripted wizard and with two (`person`: a ward once hurt, one Life rune to heal, a Life beam at a friend who is down). A try ends after two minutes. Means over the nine:

| Who fights whom | Health bars lost, each | Falls, each | Lost | Lasted | Enemy health |
| --- | --- | --- | --- | --- | --- |
| One wizard, the fight as made | 0.69 | 0.26 | 9 % | 53 s | 1 |
| Two, the same enemies | 0.24 | 0.03 | 1 % | 27 s | 1 |
| Two, half as many again | 0.56 | 0.19 | 7 % | 42 s | 1.7 |
| Two, twice as many | 0.74 | 0.36 | 24 % | 43 s | 2 |
| Two, 1.5 times the health | 0.39 | 0.11 | 2 % | 39 s | 1.5 |
| Two, twice the health | 0.45 | 0.10 | 2 % | 51 s | 2 |
| Two, blows 1.5 times as hard | 0.33 | 0.09 | 3 % | 27 s | 1 |
| Two, half as many again and 1.3 times the health | 0.69 | 0.30 | 18 % | 49 s | 2.2 |

"Half as many again" rounds up for each kind, so a lone brute becomes two: that is why it is 1.7 times the health.

Health bars lost by each, fight by fight:

| Fight | One | Two | Half more | Twice as many | Twice the health |
| --- | --- | --- | --- | --- | --- |
| Two stones on the field | 0.89 | 0.16 | 0.34 | 0.97 | 0.45 |
| They have not seen you | 0.96 | 0.21 | 0.60 | 0.61 | 0.48 |
| A lane between rocks | 0.51 | 0.34 | 0.66 | 0.91 | 0.54 |
| Five goblins (waves) | 1.21 | 0.34 | 0.98 | 1.04 | 0.69 |
| The brute and his friends | 0.50 | 0.25 | 0.73 | 0.87 | 0.52 |
| A brute with two at his back | 1.33 | 0.25 | 0.80 | 0.88 | 0.55 |
| A passage open at both ends | 0.49 | 0.41 | 0.74 | 1.11 | 0.50 |
| A drum in the village | 0.13 | 0.07 | 0.09 | 0.15 | 0.16 |
| A dozen goblins | 0.16 | 0.09 | 0.08 | 0.16 | 0.13 |

It differs by fight. A friend helps most on open ground against archers and menders, where one can reach those at the back, and least in a passage, where both stand in the same arrows. Archers grow fastest with their number.

## Against real players

25 fights from the co-op evening (three reports, replayed exactly, those of 20 s or more): in the middle one the two of them beat enemies with 1065 health in 42 s, and each lost 0.70 health bars. That is what one scripted wizard pays alone, and near what the scripted pair pays against 1000 to 1500 health (0.4 to 1.2, but for the two easy fights). They called the evening a "fun kind of tough" and said they "struggled quite a bit". So as a first measure the scripts are in the right place.

Those stops held about twice what their lists say. The lists add only a sixth for a friend, and the rest came from how the roads grew after easy fights.

One thing the scripts don't show: the two real players seldom paid the same. In the middle fight one lost 0.34 health bars more than the other.

## What this doesn't say

- Scripts don't plan together. Two players who split the work, or one who draws arrows while the other goes round, may gain more from each other than this.
- Two is all that was measured. A third and a fourth wizard help each other against the same few enemies, so each is probably worth less than the second.
- Nothing here measures fun. Twice the health may cost the same and be dull.

## The six fights for two

Each asks one thing, and holds its own guess for two wizards.

| Fight | What it asks |
| --- | --- |
| Nine archers and two stones | The solo fight with nearly twice the enemies |
| Five sturdy archers and two stones | The same fight with three times the health instead: is it as good? |
| A brute on either side | Two dangers far apart: split up or stand together |
| Both ends of a passage | Back to back, or both through one end |
| A drum at either end of the street | Two places to be at once |
| Eight goblins | Waves, and who saves runes for the next |

## Open, for the user

Whether the roads should add more for each friend. By these numbers a stop of eight would get about six more for a second wizard, where most now get two or three. It waits for ratings of the fights for two.

Script: `game/tools/challenges/party.probe.ts`.
