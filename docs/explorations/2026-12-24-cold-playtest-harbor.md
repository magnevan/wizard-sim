# Two agents play from the shield fight to the harbor's end

2026-12-24. The opening's lead asked for this once the harbor's last fight was in. Method: the `playtest` skill.

| Player | Began | Played |
|---|---|---|
| 1 | `?at=shield`, the shield fight | 227 moves, 11 min 40 s of game time, down once |
| 2 | the lighthouse, in player 1's own game, its crystal just put out | 60 moves, 2 min 50 s |

Build `01ee93e`. Both were Opus, told only what the game had said and taught by then; player 2 was also told that Water had just put the crystal out. Quotes are from their words as they played, or from their closing answers. Player 1 got stuck at the lighthouse and stopped. After finding out why, the checker put the crystal out and handed that game to player 2, who reached "The opening ends here for now". So nobody has yet played the lighthouse through cold.

![Nine stills, numbered as below; 9 is the best moment: freezing the sea to walk over it](../reference/playtests/2026-12-24-harbor.jpg)

## Does it do what it is for?

Mostly. Player 1 understood the wall, the basin, the yard and the harbor, each with its reason, and learned the fire ward from the Keeper's stone alone. They worked out without a word that they could freeze the sea and walk over ("the best idea in the game"), and that wet goblins freeze and shatter. Player 2 read the goblins on the floes as a raid, chased them, and used Water then Lightning on them at once, helped by having been told what Water did to the crystal. The lighthouse stops it.

## What to fix, worst first

Each was checked against the pictures, and against the code or the running game.

1. **The right answer at the lighthouse does nothing from half the arch** (player 1; still 1). The crystal counts as 2 u to the right of where it is drawn, inside the tower's solid base, so a Water spray from the left half stops at the stone. Player 1 tried Water, saw nothing, and gave up after 2 minutes. In their closing answers: "In real life I would ask a friend at about turn 214, and quit a few minutes later." The same spray 2.2 u further right worked at once. By its rules the wordless hint (a wave's spray makes it falter) had come at least three times; they never mentioned it. [#771](https://github.com/magnevan/wizard-sim/issues/771)
2. **An unseen edge at the corner to the haul road** (player 2; still 2). They walked at the only way on and stood still, twice, just after the camera had shown it open. [#772](https://github.com/magnevan/wizard-sim/issues/772)
3. **The lighthouse rock's boulders hold you where it looks open** (player 1; still 3). About 5 s at the landing and 30 s by the boat, under the bolts. [#773](https://github.com/magnevan/wizard-sim/issues/773)
4. **Snow hides the way down to the quay, and the first stair is a dead end** (player 1; still 4). About 50 s, and the dock worker's line heard from the wrong side of a wall. [#774](https://github.com/magnevan/wizard-sim/issues/774)
5. **Arrows land where nothing is orange, by the cart** (player 1; still 5). This was their one fall: "the picture told me green is safe". [#775](https://github.com/magnevan/wizard-sim/issues/775)
6. **A bare X, far from what it works**, at the cold store and the lighthouse (both; still 6). [#776](https://github.com/magnevan/wizard-sim/issues/776)
7. **The ward's chip covers the prompts, and a walking click on it ends the ward** (player 2 met the first, player 1 the second; still 7). [#777](https://github.com/magnevan/wizard-sim/issues/777)
8. **Water doesn't put out the torch goblins' fires on the ground** (player 1; still 8), the first thing they tried with it. In the yard it puts out torches and burning straw dummies. [#778](https://github.com/magnevan/wizard-sim/issues/778)
9. **Nobody speaks after the dock worker** (both), through five things done and a road opened. They found the way, not the why. [#779](https://github.com/magnevan/wizard-sim/issues/779)

**Smaller, not filed.** Player 1 fell to 39 health in their own frost fog, and thought it was biting them too; goblins were on them as well, so how much was the fog isn't known. The walk west in the snow, from the gate to the first sight of the harbor, is over a minute with only the fleeing people in it. The cold store's doors pass through bodies. Snowy firs look like broken glass (player 1). The road south of you, and people on it, go under the bottom panel. Player 1 didn't know how to take down their own glass, and it stood in front of the lighthouse crystal and the cold store to the end, where player 2 couldn't tell whose it was. Player 2 never saw when a brute counted as wet. "You used to see the well's light from here" was heard from off screen as the gate opened, which comes from starting at a checkpoint, as in the last run.

## What didn't hold

- *My first guess: player 1's own glass stopped the Water.* It didn't. Your glass lets your spray through, and the crystal went off with the glass still standing.
- *The lighthouse wants something else, or isn't finished* (player 1). It works; see 1.
- *Nothing gives a reason for the ice heap falling* (player 2). It falls because the last goblin did, by design; that this isn't clear is part of 9.

## Seconds at each stop

Game time, from the log. Time stands still while an agent thinks, so fights are calmer than for a person.

| Part | Seconds |
|---|---|
| Start until the wall is shut (one fall) | 80 |
| To the first line at the Water well | 37 |
| Until Water is learned | 30 |
| Until "the rest went for the guards' yard" | 22 |
| The yard, with the walk there | 81 |
| Bram until the gate is open | 16 |
| Gate until the right stair to the quay | 116 (about 50 lost) |
| The quay and the cold store, until its doors are shut | about 95 |
| The last goblins out of the sea | about 40 |
| To the lighthouse's foot, over their own ice | 61 |
| At the lighthouse, until they gave up | 124 |
| Player 2: lighthouse mended until back on the quay | about 40 |
| The three floes and the brute | about 95 |
| Until the closing words | 22 |

## How cold they were

Not perfectly. Both had the project's recent notes in their context, which name the harbor's Cold and the lighthouse's Lightning. Both said so and tried to leave them out. Treat their heading for the lighthouse, and calling its crystal a lightning well, as weaker evidence. The stuck spots come from the pictures and the log.

The checker had seen notes on the harbor's and the lighthouse's story, goals and lessons, and on the stops after them, so the checker didn't play. Player 2 began knowing the answer at the crystal. No sound, and the words are handed over as text, so a person will miss more lines.
