# Measuring what a fight asks of you

2026-12-31. The user asked for "metrics, like ways AI can try to report if we're sort of hitting the pressures right, hitting the feelings right", calibrated against real play. This is the first try: a report made from a fight's film ([tools/fights](../../game/tools/fights/README.md)), the same for the user's replayed fights and a scripted wizard's.

**In short:** the scripted wizard at the user's level meets roughly the pressures the user met, and its best moments come in the same fights. It doesn't foresee how badly a fight will hurt him, his worst moment, or how the fight will end. Nine fights, one play each by the user.

## The nine rated fights

The user's fight, and in brackets the mean of six by the scripted wizard (`player`). Levels from 0 to 3. *Tail*: seconds after the last danger.

| Fight | close | far | room | escape | react | cover | helped | grows | Lost | Lowest | Tail |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Two stones on the field | 1 (1.5) | 2 (2.2) | 2 (1.3) | 1 (1.8) | 0 (1.7) | 1 (0.8) | 0 (0.0) | 2 (2.0) | 1.34 (0.21) | 26 % (79 %) | 6 s (4 s) |
| A lane between rocks | 2 (2.2) | 1 (0.8) | 3 (2.2) | 3 (2.2) | 1 (2.8) | 1 (2.2) | 0 (0.0) | 0 (0.0) | 0.77 (0.18) | 23 % (82 %) | 18 s (3 s) |
| The brute and his friends | 1 (2.5) | 0 (0.0) | 2 (1.3) | 1 (1.2) | 1 (2.8) | 0 (1.7) | 0 (2.3) | 0 (0.0) | 0.04 (0.29) | 96 % (76 %) | 28 s (5 s) |
| A drum in the village | 3 (1.8) | 2 (1.0) | 2 (2.3) | 3 (2.2) | 0 (0.0) | 3 (2.8) | 0 (0.3) | 0 (0.3) | 0.64 (0.11) | 40 % (89 %) | 0 s (3 s) |
| They have not seen you | 1 (1.8) | 1 (0.5) | 1 (1.8) | 1 (2.0) | 2 (2.3) | 2 (2.2) | 0 (0.0) | 0 (0.0) | 0.71 (0.25) | 30 % (75 %) | 28 s (7 s) |
| Five goblins | 1 (2.3) | 2 (1.8) | 0 (2.2) | 0 (1.8) | 3 (2.8) | 2 (1.8) | 0 (0.0) | 3 (3.0) | 0.45 (0.88) | 55 % (25 %) | 6 s (1 s) |
| A brute with two at his back | 0 (2.0) | 0 (0.0) | 0 (1.3) | 0 (1.2) | 0 (3.0) | 1 (1.2) | 1 (1.8) | 0 (0.0) | 0.00 (0.26) | 100 % (78 %) | 35 s (2 s) |
| A passage open at both ends | 1 (1.0) | 1 (1.5) | 3 (2.7) | 3 (2.3) | 0 (0.0) | 1 (1.7) | 0 (0.0) | 0 (0.0) | 0.28 (0.11) | 72 % (89 %) | 5 s (2 s) |
| Hooks in front, bows behind | 1 (1.5) | 2 (1.2) | 1 (0.7) | 2 (0.7) | 2 (1.7) | 1 (0.8) | 0 (0.0) | 0 (0.0) | 0.09 (0.12) | 91 % (88 %) | 0 s (3 s) |

The user's nine replayed without a single difference on the builds they were played on (3d250ce07 and e1236f666). The scripted wizard played today's rules, one to three days newer.

## Does it say what the user said?

His words were turned into expectations before the numbers were looked at. Four measures were changed after that first look, so this isn't a blind test: the best moment counts health gone instead of the health of those who fell (one brute outweighed everything), the ending counts enemies left instead of their health, a war drum no longer counts as an enemy left to beat, and rates over a fight shorter than 30 s are taken over 30 s. A reviewer's findings then changed how near misses, charges, blows during a shot's flight and drums are counted. The limits of the levels were left alone.

| His words | The report |
|---|---|
| Two stones: "destroyed in the beginning until I got some distance" | 87 % of the harm in the first third, nearly all from shots |
| The lane: "surrounded" | No way out for 15 s on end, health down to 23 % |
| The brute: "invisible walls that trapped me"; then "kite the other monsters" | No way out only 1.5 s at a time; the last 28 s without danger |
| The drum: "most enemies went down very quickly", then "cleaning up" | A third of their health in 1.5 s; 16 s with a quarter left |
| Not seen: "pretty close to dying"; "a lot of damage done with an opening fireball" | Lowest health 30 %; but the best moment is a small one, 18 % of their health |
| Five goblins: "only saw the 5 goblins" | *Grows* at 3, and six down at once |
| Two menders: "easily avoid the brute" | Nothing lost, hardly any pressure; the last 35 s without danger |
| Hooks: "trivialized it" with one opening spell | 69 % of their health in 1.5 s, the most of all; but the report still shows shots and grabs, more than he spoke of |

So six fit, and two (the fireball, the hooks' pressure) only in part. "A passage open at both ends" came without words.

## How far the scripted wizard can stand in for him

- **Pressures:** within one level of the user's in 56 of 72 cases. It misses by 0.62 of a level on average; taking the average fight for every fight misses by 0.87. Best at *far* and *grows*, which the setup mostly decides. Hardly better than the average fight at *close*, *room*, *escape* and *react*, which depend on where he goes: the brute was near the scripted wizard for most of the fight and hardly ever near the user, who walked away from him.
- **Power:** the fights where many fall at once are the same for both (order alike 0.94 of 1).
- **Harm, lowest health, the worst 2 s and the tail:** no likeness (order alike between -0.22 and 0.15). What a fight costs the scripted wizard still says little about what it costs the user, as [found before](2026-12-30-a-wizard-that-thinks-ahead.md).

## Ratings are only a rough check

The user warned against leaning on his older ratings: they are relative to what he had just played. So nothing was fitted to them. Among the eight he rated in one sitting, harder and more fun both go with the most health lost within 2 s (0.81 and 0.95), and the two with the longest tails among the fights that cost him next to nothing were rated 2 for fun. Eight fights are too few to call that a rule.

## The first fights made with it: the same enemies on two grounds

Three pairs on one stretch of turf ([the round](../../game/packages/sim/src/challenges/grounds-1.ts), [why](../decisions/design/2026-12-31-the-same-enemies-on-two-grounds.md)), six tries each by the scripted wizard at the user's level and by the expert. Their guesses were written before any script had played them.

| The pair | What the ground should add | On the open turf | On the other ground |
|---|---|---|---|
| A gang, with thorns behind you | No way out | escape 0.2 and 0.2, room 0.3 and 1.0 | escape 1.5 and 2.2, room 1.7 and 2.5 |
| Six bows, among stones | Cover, for both sides | cover 0.2 and 0, far 2.3 and 2.2 | cover 1.7 and 1.5, far 2.0 and 1.2 |
| A crowd, through a gap | One big sweep | 27 % and 35 % of their health in 1.5 s | 36 % and 40 % |

(The user's level first, then the expert.) The first try of the stones, with five short ones, gave cover only 1.0, so there are seven longer ones now. That was found without anybody playing it, which is what the report is for. Every script won every try, for 0.7 of a health bar or less on average and well over one in the worst single try, so how hard they are is still a guess.

## What to do with it

- Use the levels to check that a new fight has the pressure it was meant to have, above all in pairs of the same enemies in different places.
- Watch the tail in real play: a fight may be over long before it ends.
- Replay each newly rated fight through this, and ask what it felt like, so that the feelings get something to be compared with.
