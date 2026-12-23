# Two agents play the shield fight

2026-12-23. The opening's lead asked for this as soon as [the shield fight](../decisions/design/2026-12-23-shield-fight-in-the-opening.md) had its real look; until then only scripts had played it here. Method: the `playtest` skill.

| Player | Told besides the brief | Played |
|---|---|---|
| 1 | nothing | 49 moves, 2 min 25 s |
| 2 | "You are impatient and like to try your own way" | 42 moves, 1 min 55 s |

Build `a19bd59c`. Both began at the battery with the crystal burst (`?at=battery-repair`), so they lit it and walked west themselves, and knew only what the game had said and taught by then. Both reached "The opening ends here for now". Nobody went down; player 2 got to 10 health.

![Twelve stills, numbered as below; 11 and 12 are glass doing its job](../reference/playtests/2026-12-23-shield-fight.jpg)

## Does it do what it is for?

Yes. Both said, in order and unprompted: the wall is dark because of the well, the cart stops it, goblins put the fire out, burn them and hold them off, and the wall shuts. Both took the gully for a drop.

- **The glass is the easy way.** Player 1 crossed behind two panes, player 2 behind one and then with a Blink. On the pale strip behind it: "like a proper shelter", "Great drama".
- **Nobody tried to kill the archers.** Player 1: "a hazard to get past, not enemies to fight". Player 2 said they couldn't reach them.
- **What the impatient one tried instead:** found Blink (the right button with Shield queued) while the wall was still running, ran on through the first shout anyway (lost 80 of 90), then healed behind a pane and Blinked 17 u to the cart. "My favourite discovery." The game took it well. They didn't try a ward on themselves, or Fire on the archers.
- **Nobody stood behind glass with nothing to do.** They healed, or drew the next pane.

## What to fix, worst first

Each was checked against the pictures, and against the code or a replay of the same moves.

1. **After the wall shuts nobody speaks and nobody finds the way on** (both). About 14 and 10 s standing still, then west along the wall, because everything had led west. Neither saw the ramp, 30 u south of the cart and off the picture. The closing words are tied to a line west of the ramp, so whoever does take it never gets them. [#645](https://github.com/magnevan/wizard-sim/issues/645)
2. **The soldier can die in your fire, and nobody notices** (player 2; player 1 set one alight at the well). He goes for the goblins on the cart, where you are told to burn. They thought the silence afterwards was their fault. [#646](https://github.com/magnevan/wizard-sim/issues/646)
3. **The shield bar freezes while it refills** (both): 100 on the number, under half on the bar. A bug, and the health bar shares it. [#647](https://github.com/magnevan/wizard-sim/issues/647)
4. **Glass you can't afford is refused without saying why** (player 2), and the rune stays queued in front of your Fire. [#648](https://github.com/magnevan/wizard-sim/issues/648)
5. **The view slides west while you heal the soldier beside you** (both, three beams missed). It leads to the cart from the moment Shield lands, up to 10 s before the wall moves. [#649](https://github.com/magnevan/wizard-sim/issues/649)
6. **"Burn that cart!" with no cart in the picture** (player 1), for whoever stayed at the well. They saw it about 13 s later. [#650](https://github.com/magnevan/wizard-sim/issues/650)
7. **"Steady the well" shows anywhere, X works only within 2.6 u** (player 1). A 3 s hold at 3.3 u did nothing and said nothing. [#651](https://github.com/magnevan/wizard-sim/issues/651)
8. **"It's out: light it again" with goblins still on the cart** (player 2). Relit twice, stamped out twice. [#652](https://github.com/magnevan/wizard-sim/issues/652)
9. **The tip about rearranging runes pops up over the wall shutting** (both). It waits for the story's end, so every new player gets it there. [#653](https://github.com/magnevan/wizard-sim/issues/653)
10. **Dark half-circles behind the lit lamps**, where the gully's rock is behind them (player 2). [#654](https://github.com/magnevan/wizard-sim/issues/654)

**For a person to judge: the first volley.** It hit both, 40 and 80 health, in spite of its warning (1.9 s from the words to the first arrows). Player 1 dragged at once, but their pane stood a step to the west. Player 2 was in the middle of a 4 s run. Then, at 10 health, four prompts followed each other within 2 s: "Run for the cart", "Arrows! Drag out your glass", "Wait for them to land", "Hurt? Heal yourself". Time stands still while an agent thinks, so this one needs hands.

Smaller, not filed: neither thought the well looks like a well until the prompt named it. "Burn that cart!" sat right over player 2, with the soldier off the picture, "as if I'm the one saying it". The felled logs at the west end stop a flame, and the bare gap at their south end, without a word, just after you learned that Fire burns wood. Both soldiers are called "Guard", so neither player knew which was their guide.

## Seconds for each part

From the log, in game time, from the first goblin at the pylon coming awake. The design's measure with scripts was 50 to 75 s to the wall shut. Rounded, so a column may add up to a second more.

| Part | Player 1 | Player 2 |
|---|---|---|
| Driving the goblins off | 16 | 14 |
| Steadying the well | 7 (one failed hold) | 4 |
| Quiet, until a pane is up | 5 | 4 |
| Until the first shout | 20 (healing the soldier) | 9 |
| Crossing under the arrows | 9, three volleys | 7, two volleys and a Blink |
| At the cart, until the wall shuts | 12 | about 18 |
| **All** | **68** | **about 55** |
| Until the closing words | 18 | about 14 |

**Told what they already knew:** the Fire keys at the crystal and the cart, the glass keys a second and third time. Neither minded.

**Liked best:** the wall sliding shut through the burnt cart (both); lit pylons beside dead ones, which explained the job without words; the glass cracking under blows as the next pane goes up; "They're stamping it out!", which told both exactly what had gone wrong.

**Where next?** Both: west, past the logs, by habit. Second choice for both: back to the sergeant to tell her it's done.

## What didn't hold

Things they reported that came from the test, or that the replay contradicts:

- *Healing at 10 health made green glass in the gully instead* (player 2): the test cuts a move short when a player is badly hurt, and that left their drag half done.
- *Player 1's guide was badly burned at the well* (player 1): the guide lost no health. The other soldier's wounds were mostly the goblins'.

## How cold they were

Not perfectly. Both saw general notes that mention a wizard game, one of them the words "Magicka-inspired", and say these didn't steer them. The questions they answered at the end were in the brief from the start, so they knew that something might fail to go as people wanted. Starting at a checkpoint, they never met the sergeant before. No sound, and the words are handed to them as text, so a person will miss more lines.

One replay came out exact to the last step, the other until the last seconds at the cart; player 2's times from there on are read from their own log, to about a second.
