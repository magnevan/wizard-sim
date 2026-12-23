# Two agents play the Water stop

2026-12-23. The opening's lead asked for this once [the fight at the Water well](../decisions/design/2026-12-23-the-fight-at-the-water-well.md) was live, before its real look; the well, chain house and rim were stand-ins. It follows the user's wish for agents to play parts they haven't given feedback on. Method: the `playtest` skill.

| Player | Began | Played |
|---|---|---|
| 1 | `?at=shield`, the shield fight | 123 moves, 6 min of game time |
| 2 | `?at=water`, the dry basin | 64 moves, 2 min 40 s |

Build `ff8427f`. Both were Opus, each told only what the game had said and taught by then, and each played alone (the runner has one keyboard). Both reached "The opening ends here for now". Nobody went down. Both had the project's recent notes in their context, said so, and said they didn't steer by them; weigh "I understood the yard at once" with that in mind.

![Four stills: the player as the creatures get past, far off screen; the foot of the ramp; the creature hidden at the well; the walk to the gate](../reference/playtests/2026-12-23-water-stop.jpg)

## Does it do what it is for?

Yes from the basin on. Both mended the well, got Water, used it at once without being told it beats fire, watched the basin fill, followed the runner and its fires to the yard, and put it out. Water filling the basin was one player's favourite moment and "the prettiest thing in the test" for the other. The way there is the weak part, and only player 1 walked it.

## What to fix, worst first

Each was checked against the pictures, and against the code or a replay of the same moves.

1. **The three creatures that get past the wall are never seen** (player 1; still 1). They run in as the wall sets off, while the party is still at the mended pylon. The replay has them about 60 u west of the wizard, off screen for the whole run. The view's small lead west doesn't reach them, and the pull-out that would needs a wizard near the cart. [#682](https://github.com/magnevan/wizard-sim/issues/682)
2. **At the foot of the ramp nothing says which way the basin is** (player 1; still 2). They turned west, reached the court garden and walked back: about a minute of the 81 s from the guard's news to the basin. [#683](https://github.com/magnevan/wizard-sim/issues/683)
3. **The last creature at the well hides in the fire, and X does nothing without saying why** (player 2; still 3). About 25 s and nine moves; "a real player might have left the well for good". Player 1 had no trouble. [#684](https://github.com/magnevan/wizard-sim/issues/684)
4. **Nothing marks the yard as saved** (both; still 4). Bram walks off and points without a word. Both followed; neither knew who he was (the brief didn't name him, and player 2 never saw the lesson) or what lay beyond. [#685](https://github.com/magnevan/wizard-sim/issues/685)

**Smaller, not filed.** The small creatures on the burning cart read as part of it until late (player 1), and as hard to tell from logs and flames at the well (player 2). The runner's own fires burned player 2 twice as they followed it. Player 2 found the prompts and the closing words, far left in the pixel font, easy to miss.

**Dropped.** Both heard "You used to see the well's light from here" from off screen as Bram pointed. That comes from starting at a checkpoint: a whole run hears it on leaving the yard the first time, and it isn't said twice.

**Not tried by either:** drawing the creatures off the well with a new flame.

## Seconds at each stop

Game time, from the logs. Time stands still while an agent thinks, so fights are calmer than for a person.

| Part | Player 1 | Player 2 |
|---|---|---|
| Guard's news to the basin | 81 (about 60 lost) | (began there) |
| Reaching the well until X is offered | 32 | 50 (about 25 on the hidden one) |
| Well steadied (not counting the hold) until "the rest went for the yard" | 22 | 20 |
| Walk to the yard | 33 | 30 |
| The yard | 58 | 46 |
| Yard to the closing words | 10 | 10 |
