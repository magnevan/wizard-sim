# Two agents play the infirmary and the battery cold

2026-12-22. The user asked whether an agent can playtest the game and spot what a new player trips on, and to try it on a stretch they hadn't given notes on. Two fresh agents played with only the picture and real inputs. How to run one: the `playtest` skill (`.claude/skills/playtest/`).

| Player | Build | Started | Played |
|---|---|---|---|
| 1 | `9eae0db` | the infirmary's gate (`at=infirmary`) | 16 min, 221 moves, to the battery's repaired well |
| 2 | `d588e90`, with the sergeant's arrival | the battery's south gate (`at=battery`) | 10½ min, 160 moves, to the logs that jam the glass |

![Eight stills, numbered as below](../reference/playtests/2026-12-22-infirmary-battery.jpg)

## What to fix, worst first

Each was checked against the pictures and the code.

1. **Cutting the infirmary's vines gives no sign it is working.** Player 1 needed two and a half minutes at the well. The thickest vines, the two arms in front, aren't targets; the last real one stands behind the well and looks like dead root. No shake or falling leaf was seen, and a health bar appeared only late. "I would have looked it up or quit." The thorn clump on the ramp also looked untouched after eight swings.
2. **"Stabilize the well" doesn't say what the well is.** Player 2 stood just below the crystal, pressed X, got nothing, ruled it out and searched for almost four minutes, as far as the meadow over the bridge. X works within 4 u of the crystal (`WELL.repairReach`); they stood 5 u away. The prompt shows everywhere, and a press out of reach is silent. The crystal doesn't look sick, and the chimney house looks like the source. Player 1 guessed right at once.
3. **The hurt arrive before you can heal them.** They set out when one vine is left (`wellStirs`), so a player who can't find it stands among five wounded people under a prompt to use Life, which they don't have. The prompt then spends its one showing (`CARE.ring`), and doesn't return when Life comes.
4. **After the infirmary's well nothing says where to go.** Player 1 waited over a minute, then wandered for five. The nurse's line that points up the road is in [the agreed flow](2026-12-22-flow-after-the-yard.md) but not in the game, and the road's lamps are out of view from the well. The guard's "Go on" faces those who come from the camp, so it sent a player coming the other way back into it. Part of this is the test's: starting at the gate, they didn't know which road they had come down.
5. **Clicking low to walk down pauses the game into Rebind Runes.** Both players, twice in the middle of a fight. The screen also shows all nine runes as if you had them.
6. **The sergeant and her guard stand still while archers shoot them.** After her one charge they go only for what comes within 6 u (`GATE_HOLD.keep`) and archers shoot from further, so they stood on a sliver of health until the player killed the archers.
7. **At the infirmary's ramp you can look as if you stand on it when you are beside it.** Twice player 1 was drawn on the lower flight, then on the grass below, and took it for a fall through the railing. The sim had them outside the ramp's south wall throughout (y 19.7; the flight covers y 15 to 19): they had walked in beside its foot. So the railing holds, and the picture and the sim disagree. *Corrected the same day: this first said the slip was reproduced, but that run started outside the ramp.* [#507](https://github.com/magnevan/wizard-sim/issues/507)
8. **Speakers off screen.** The nurse at the gate and the sergeant's first line came with nobody in view. [The opening made clear](2026-12-22-opening-made-clear.md) is already putting words at the speaker; these two need it as well.

Smaller: "The well is choking..." made player 1 think of the Life well. A heal beam stops at the first body, so "Heal the soldier" healed a goblin. The turret shows no health of its own, so neither knew whether goblins hitting it mattered. The glass comes back out of view of the well, and player 2 nearly missed it. The dev buttons are always on screen.

New shield pylons and a ground strip are coming to the battery. They may change how the glass's return reads, and none of the eight above.

## What worked

- **The lotus lesson was both players' best part:** one spell a wave, enemies to suit it, then the turret dying under you, then finding that its fire is yours on foot.
- **"The horn. Twice."** Player 2 remembered the promise and was glad of it.
- **The hurt on the road up.** "Best moment": the two holding each other up told their story without words.
- **"Follow the glass west"** was the clearest direction in either run. They reached the logs and tried to burn them, which is what the next stop will ask. It isn't built, so the dead end there is expected.

## How well the method works

**It can do it.** Both found the user's kind of issue without being told of any in this stretch, and gave the picture and the thought behind each. Both hit 5 and 8 and both named the lotus lesson best, which says the findings aren't one player's whim.

**What it got wrong or can't see**
- *A false alarm.* Player 2 said nothing could hit the raiders at the crates. A probe shows they take fire and blade; the crate stood in the way. Claims about cause need checking.
- *Fights.* Player 1 stood still through a brute's swing in one two-second move. Neither can say whether a warning is long enough. The runs also played silent.
- *Too patient.* They kept on where a person would have left, so time lost is a floor.
- *The start.* Player 1's checkpoint left the ramp's thorns uncut and the way in unknown, and some of their wandering is that.
- *Not fully cold.* Both were given the project's recent chat, with the user's notes on the start court and yard. Those are about directions and unseen speakers, so weigh 4 and 8 with that in mind. The rest isn't in the notes.

**Changed after player 1:** a move is cut short a third of a second after the player is badly hurt, and they can walk while casting. Fighting needed no scripts.

**Before it plays the opening:** start at the real beginning with an empty "what you know"; run two players; keep the user's notes out of the players' reach if we can, since they are about that very stretch.
