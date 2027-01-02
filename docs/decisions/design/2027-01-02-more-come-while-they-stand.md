---
status: proposed
date: 2027-01-02
topic: Enemies
fights: [bones-for-knights, bruisers-and-mender, four-kinds-of-trouble, runes-on-the-ground, volleys, kegs-while-they-call, the-long-stone, the-bare-stone, light-to-light]
fights-line: Three new fights in waves; whoever comes in later from beside the screen no longer stands behind a fence
---
# More come for as long as the strong ones stand

**Decision.** Three fights for one wizard, to play by the rules New combat:

- **Two knights and their dead.** Bones all round, and for each knight who stands 2 or 3 more skeletons come every 13 s, one lot from each side while both do. Beat a knight and half as many come; beat both and nobody does. None come while 12 are about, so leaving the small ones alive holds the rest off, at the price of having them all on you.
- **The masked procession.** The same rule with two cult bruisers and their cultists, every 14 s and none while 14 are about. One priest mends the bruisers, the other burns the ground ahead of you.
- **Between two stones.** Four waves, 11, 23 and 34 s after the start, or sooner once two are left, and each asks something else: archers behind goblins; a beekeeper and fire pots; grabbers and skeletons; then sixteen goblins from both sides at once.

The rule is a field of a fight, `sends`, so the game master can use it too. Newcomers begin beside the screen of where you are by then. Where the usual place has no straight way to a wizard, they take the nearest one round the screen that has, in this and every other fight that brings them in that way (`roams`).

**The next play session** is now: A goblin crowd, step 3 (to feel the mended surrounding), Two knights and their dead, Between two stones, Kegs while they call, The masked procession, Two knights and their bows. Ratings from before the mending don't count as done for it.

**Why.** The user of "Bones all round" (chat, 2027-01-02): "I think you can probably wipe the skeletons pretty fast, so they won't be that much of an issue, but the death knights could be a little hard. Waves would make it way harder". Of four waves (rating, 2027-01-01): "More interesting than the other fights, the waves provided a more interesting challenge for sure. The fact that all waves were identical made it less interesting, because there was nothing new to absorb". And of Kegs and bones, that waiting until the kegs ran out would have helped. Here waiting only brings more.

**What the scripted wizards did** (New combat, after [nobody turns away any more](2027-01-02-who-surrounds-never-turns-away.md)):

| Fight | At the user's level, won of 24 | Health bars lost | Length when won | The strongest, won of 4 |
|---|---|---|---|---|
| Two knights and their dead | 10 | 1.5 | 79 s | 4 |
| The masked procession | 22 | 0.9 | 75 s | 4 |
| Between two stones | 18 | 0.9 | 75 s | 4 |
| Bones all round, to compare | 2 of 14 | 1.5 | 60 s | |
| A goblin crowd, step 3, to compare | 10 of 14 | 0.8 | 79 s | |

"Two knights and their dead" begins with 9 skeletons and one archer instead of 12 and 3, so for the script it is easier than its model, where most of the harm comes at once. The user clears small ones in bigger bursts than the script, so for them it may be the other way round.

**How a fight in waves ends.** The user's commonest complaint is a slow clean-up. In the first drafts one archer, drummer or brute left over kept the script busy for up to 100 s. So those who keep away come early or not at all, and the last to come are those who run at you. Now the last danger is 1 to 14 s before the end.

**Found on the way.** A wizard who ran far along the dark town's wall had a skeleton brought in behind it, which stood there until the end: the fight could not be won without finding it. With the wizard put at 154 places about the verge, 237 of 770 newcomers had no straight way to them, now 66. Of those, 58 are from places where the wizard was put into rock or a tree, which can't happen in play. That leaves 8 who still have to find their way round something.

**Rejected.**
- *Two bolt carriers who send for bows:* won 3 of 8, 158 s long when won, and much like the older fights with bows.
- *A drummer who sends the waves:* he has 60 health, so the first spell that reaches him ends it.
- *A brute with a rider in the third wave:* he outlived everybody and was the clean-up.
- *More knights, or the archers back among those who come:* harder only by being longer.

**Open.** Whether clearing and going for a knight feel like a choice, or like a chore that comes back every 13 s.

**Record.** `game/packages/sim/src/challenges/more-1.ts`, `sends` in `challenges/challenge.ts`, `sent` and `waysIn` in `challenge.ts`.
