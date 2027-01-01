---
status: proposed
date: 2026-12-31
topic: Enemies
---
# The hardest fight a player can win, found in steps

*Since 2027-01-01 the room no longer offers these steps, and tells the guess after any of them: [a fight that one spell solves](2027-01-01-a-fight-one-spell-solves.md).*

**Decision.** Four kinds of fight, each in six steps on the same open turf. They come at once, so there are only a few seconds to make ready. From one step to the next the number of enemies grows, by a third at the lower steps and a sixth at the upper ones (dead knights by more). The crowd also gets more brutes and shields among it. The room offers step 3 first, goes two steps up after a win and two down after a loss, then takes the steps between, until the hardest step won lies right below one lost. Any step can also be picked by hand. After a loss it asks: "Could you have won it?" (yes, I know what I did wrong / maybe, with practice / no, it was too much).

| Kind | Enemies, step 1 to 6 | Won by the scripted wizard, of 10 | What it is about |
|---|---|---|---|
| A goblin crowd | 22, 30, 38, 45, 52, 60 | 8, 7, 7, 3, 4, 1 | many weak ones at once |
| A host of bows | 17, 23, 31, 40, 50, 60 | 9, 8, 7, 6, 3, 3 | harm from afar |
| Dead knights | 4, 8, 12, 16, 24, 32 | 10, 7, 4, 2, 3, 1 | a few strong ones who charge |
| Four waves | 20, 28, 32, 40, 48, 60 | 7, 5, 10, 7, 3, 2 | the next group comes 12 s after the last, or once nobody is left |

**Why.** The user (chat, 2026-12-31): "I wonder for the next round of challenges if we should try to find the difficulty where i cannot solve it. We've been spending a lot more time in the easy pool. We should find the boundary between difficult and unbeatable". They had won all fifteen fights rated so far.

- One kind at a time, growing in number, tells which kind of enemy stops being fun before it gets hard. The question after a loss separates "hard" from "not to be won".
- A win counts however many goes it took, and the goes are in the rating. A step won only on the third go is hard; one never won is past the edge.
- The guess for a kind says where its edge should lie, so it is told only once the edge is found.
- Each set of trial rules has its own edge: the steps are counted apart for each.
- About four fights settle a kind, so all four take some sixteen.

**What the scripted wizard can't tell.** It plays at the user's level but differently: worse against crowds (it lost 0.75 health bars where they lost 0.07), better at dodging arrows. So its wins only show that the steps rise and that nearly every one can be won by somebody. The level `best` was no better at large crowds, one try each, so nothing shows how far a perfect player would get.

**Tried.**
- More or less time between waves of the same size (18 s down to 4 s): it won 3 to 5 of 8 at nearly every step, so time alone made no steps.
- The mixed gang times two to six: it rises too, but the waves already mix the same enemies, and a fifth kind would cost the user another four fights.

**Trade-offs.** The names say the step, so "how hard does it look" is worth less here. Practice counts too: the user meets the same kind some four times in a row. A fight may now have up to 61 enemies, two thirds of the room for bodies, where half was the limit.

**Record.** `game/packages/sim/src/challenges/edge-1.ts`, `game/packages/client/src/challenge-steps.ts`.
