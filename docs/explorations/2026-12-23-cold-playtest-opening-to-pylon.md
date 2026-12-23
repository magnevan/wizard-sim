# Two agents play the rebuilt opening, court to dark pylon

2026-12-23. The user asked for this once the fixes from their own play and [the last cold run](2026-12-22-cold-playtest-opening.md) were in: the four-step lesson, the fight at the gate, the infirmary's camp, the battery's new ending, the ravine. Method: the `playtest` skill.

| Player | Build | Played |
|---|---|---|
| 1 | `d0709c0` | From the first second to the infirmary's tents: 79 moves, 4½ min |
| 2 | `d0709c0` | From the way into the infirmary (`?at=infirmary`) to "The opening ends here for now": 152 moves, 8 min |

Player 1 was told only "You have just started the game", player 2 what the game had said and taught by then. Each stretch had one player, so a finding is one player's unless it says otherwise. Nobody quit, nobody went down, and both wanted to go on.

**Weigh what they did before what they liked:** the first cold agents praised a lesson the user then found "very bad".

![Nine stills, numbered as below](../reference/playtests/2026-12-23-opening-to-pylon.jpg)

## What to fix, worst first

Each was checked against the pictures, and against the code or a sim run.

1. **In the yard the healer's green circle stays behind when she leaves, and heals nobody** (player 1). They stood in it hurt, then in her lamp's glow, and reached the infirmary with 54 health. A bug: in the sim, 5 s in the circle leaves 70 health at 70. [#628](https://github.com/magnevan/wizard-sim/issues/628)
2. **The camp's third healing lesson teaches the wrong cast** (player 2). Its prompt gives the ring's keys, which make the ring only with the cursor on yourself. Aimed at a person, as anyone would, they make the Healing palm. In the sim the palm mends two of the three, the ring all three, and both clear the prompt. The player never learned the ring exists. [#629](https://github.com/magnevan/wizard-sim/issues/629)
3. **"Turrets failing! Take manual control" comes at the foot of the battery's stairs** (player 2), with no turret in sight. They pressed X on a pattern in the paving, then at the crystal; about 30 s from the prompt to the first turret, part of it spent missing the stairs. [#630](https://github.com/magnevan/wizard-sim/issues/630)
4. **From inside a lotus you can't see the crystal failing** (player 2, and the last battery player). It is below the picture's edge, so the burst after a won wave "felt as if the story did it". [#631](https://github.com/magnevan/wizard-sim/issues/631)
5. **The one who leads you west says nothing, and "another well" is a pylon** (player 2). They guessed left, took Maren for a guard going to her post for about 15 s, and tried Fire on the dead pylon. The well isn't built yet; the words already promise it. [#632](https://github.com/magnevan/wizard-sim/issues/632)
6. **"You've learned to channel fire" came back four more times in 30 s** (player 2, and the last battery player), after they had used it. [#633](https://github.com/magnevan/wizard-sim/issues/633)
7. **Nothing says the hop goes away from the cursor** (player 1, and both on 22 December). [#634](https://github.com/magnevan/wizard-sim/issues/634)
8. **A rolled-up tent in the camp stands where the arrows point, and stops you dead** (player 2). [#635](https://github.com/magnevan/wizard-sim/issues/635)
9. **The soldier saved on the lawn thanks "wizards" from the key-prompt box** (player 2), the one spoken line without a speech box. [#636](https://github.com/magnevan/wizard-sim/issues/636)

Seen again, already filed: the lamp-lit passage mistaken for the way to the gate ([#604](https://github.com/magnevan/wizard-sim/issues/604), about 10 s this time), three swings at the well's yellow flowers with no answer ([#605](https://github.com/magnevan/wizard-sim/issues/605)), a Sweep on one dummy that didn't say why it failed ([#612](https://github.com/magnevan/wizard-sim/issues/612)), nothing of the attack to see in the garden ([#614](https://github.com/magnevan/wizard-sim/issues/614)), stripes on the grass by the last pylon ([#621](https://github.com/magnevan/wizard-sim/issues/621)).

Smaller, not filed: "Here. Come and see the well" is said where only road and grass show. At the ramp's mouth player 1 went onto the lawn above it twice and ran against the end of its wall, about 14 s; the two before them didn't. Both were startled by a house in the way turning into a bare floor inside grey walls, which is the approved look. At the thorns on the ramp about half of player 1's ten swings fell short, and nothing showed it. The two soldiers on the road still walk bent after "We can walk from here".

## What they understood

| Place | What they said it was |
|---|---|
| Court | Graduation; the lamp bursting and "third thing this morning" was "an instant hook". Nobody says why things break, and both still wondered at the end. |
| Main gate | A rescue. The sergeant was first taken for a man, until "She'll teach you". |
| Yard | In order and unprompted: blade, one, two at once, too hard, stop the drum, hop. "A lesson turning into a real problem." |
| Infirmary | Free the well, get Life, heal everyone. By the end they chose a cast for a reason: the beam for far, the spring for many, the palm for close. |
| Battery | Drive the turret, lose it, get Fire, light the crystal: "I'm the one who repairs them". Its waves were "very well taught". |
| Past the bridge | The wall has a hole and somebody must close it. Where the dark well is, they couldn't say. |

**Told what they already knew:** the Fire prompt (6). "You mend machines" comes twice, but the second sets up "Mostly." "Mind the thorns" comes after three clumps of them.

**Liked best:** the drum breaking loose; the green light running from the well to the beds; "Ha! Didn't know you lot could do that"; the shards rising as the crystal is lit; Maren waiting for them.

## Seconds at each stop

From the log, in game time. Agents walk in straight pulls and stop to look, so a person will differ.

| Stretch | Seconds | What happened in it |
|---|---|---|
| Court | 28 | |
| Court to the main gate | 51 | walking, one remark |
| Gate fight | 4 | |
| Yard | 84 | about 13 s from the blade prompt to the drum loose, 16 loose, 22 for the hop, 24 of talk standing still |
| Yard to the thorns on the ramp | 57 | walking, no words until the thorns |
| Thorns on the ramp | 18 | |
| Ramp to the tents | 35 | walking, two lines at the end |
| *Player 2:* freeing the well | 27 | |
| The camp | 64 | the last 7 going back for the last tent |
| Camp to the two on the road | 76 | walking, one line: the longest quiet stretch |
| The two, the ramp and the bench | 23 | |
| Up to the lawn | 21 | walking |
| Fight on the lawn | 22 | |
| Lawn to the battery's stairs | 24 | walking |
| Finding a turret | 37 | |
| In the lotus | 98 | with waits of 3 to 7 s before a wave came into view |
| Burst and Fire's arrival | 6 | |
| Fight on foot | 32 | lowest health 40 |
| Lighting the crystal, the sergeant's words | 17 | |
| West to the pylon and the end | 40 | walking |

So walking between stops took 143 of player 1's 277 s, and about 160 of player 2's 488. Player 1 asked for "a real fight or a new power soon", and both for the orderly or somebody else to talk more on the way.

## What didn't hold

- *The wizard was tinted red through the fight on foot* (player 2): it is their red robe from behind, with the flash of a hit or a heal.
- *The bench soldier stood inside the parapet* (player 2): the parapet is cut away so that he shows.
- *The palm fell short on the sinking guard three times* (player 2): twice; the third healed her 23, unnoticed.

## How cold they were

Not perfectly. Both saw the folder name `wizard-sim` and a line calling the project "Magicka-inspired", and say nothing else about it reached them. Player 2 started at a checkpoint, so they never saw the orderly bring them in. The usual limits hold: no sound, time stands still while they think, and the words are handed to them as text, so a person will miss more lines and find the hop and the fight on foot harder.
