---
status: superseded
superseded-by: design/2027-01-02-the-wall-the-crowd-and-the-roof
date: 2027-01-02
topic: Enemies
fights: [the-falling-mine]
fights-line: A new fight indoors, a mine whose roof falls in behind you, with blocked ways to shoot open or go round
---
# A mine that falls in behind you

**Decision.** A fight to rate (`the-falling-mine` in `#challenge`), in plain blocks: three screens of mine from left to right, whose roof comes down a stretch at a time behind you. Getting out at the right end wins it, whoever still lives. Twice the way forks, and twice fallen rock shuts the only way on. Rules: `packages/sim/src/mine.ts`; the fight: `challenges/mine-1.ts`.

**Why.** The user asked for it (2027-01-02): "a long corridor like environment (but with some branching paths). The map is collapsing from the left to right so there's some sort of timer you have to effectively work with, and you have to use some spells to clear a path, in addition to fighting off enemies." Building this one first, before they had answered the page with the other scenarios, was Claude's choice, which is why it stays in plain blocks.

**What you do with it.**
- *The roof* marks the next stretch in amber, then cracks red for 4 s. Whoever is under it loses a third of their health and comes out on the far side, so one mistake doesn't end it, and three do. Enemies under it die: leading them back is a plan.
- *It hurries* when everybody is far ahead, so running doesn't buy a rest.
- *Blocked ways.* At each fork the short way is shut and the long way has enemies in it: runes or health. Timber goes fastest by Fire, and the roof falls 5 s sooner for it.
- *A wall of rock or ice* where it cracks holds it for 10 s, once a stretch. That is a spell you know, doing a new job, with no new key.
- *A side pocket* has a light that brings runes back faster, and three goblins.

**For a party.** One can hold the roof or the corridor while the other shoots the rock. Nobody is left behind: the roof throws even a fallen friend out ahead.

**The cost.** It fights the camera: a third of the screen behind you is what you have to watch, and you walk away from it. The marks on the floor and the sign have to carry that.

**What the scripts showed.** They compare versions. They don't say how hard it is.

| Version | Result |
| --- | --- |
| Wider galleries, nothing shut on the main way | Run through in 30 s without a fight |
| Galleries 3.5 u wide, so that bodies fill them, and a rockfall at the hall's end | The player's level won 5 of 8 |
| The same, made to take the blocked short ways | Won 3 of 8 |
| One goblin fewer at the end, and the last stretches 1 to 2 s slower | Won 21 of 32, the last 20 of them by `tools/wizard/run.mjs` (12 won, in 78 to 121 s) |

Breaking a block takes about 6 s. In those last 20, four losses came at the shieldbearers and archer of the second fork, and four at the brute between you and the last rockfall. The expert level won 6 of 8. The stone, which the user called hard 2, was won by the same script in 2 of 6, so "hard 3" may be too much.

**Rejected.**
- A roof that kills: one wrong step would end the fight, and being beaten by a timer teaches nothing about the enemies.
- Rubble that only hinders the walk: then the best plan is always to keep running.
- Enemies who hunt from the start: the corridor would be empty after the first bend.
