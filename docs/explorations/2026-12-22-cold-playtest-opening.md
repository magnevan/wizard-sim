# Two agents play the opening cold

2026-12-22. The user asked for this once [the opening made clear](2026-12-22-opening-made-clear.md) was in the game: do new players now understand what the first room is and why they're there, where to go, who is talking, and why the sergeant comes at them? Two fresh agents started at the first second, told only "You have just started the game." Method: the `playtest` skill; the first run is [here](2026-12-22-cold-playtest.md).

| Player | Build | Played |
|---|---|---|
| 1 | `1a1035a` | 5¼ min, 103 moves, to the freed well and the first heals |
| 2 | `1a1035a` | 3⅓ min, 67 moves, to the first thorns past the yard |

## The four questions

| Question | Answer |
|---|---|
| What is this room, why am I here? | **Yes, both.** Graduating at a wizard academy, magic failing: "a nice hook". Both were unsure whether they had lit the lamp, made a sword, or got it wrong. |
| Where do I go? | **Yes, nearly always.** The guard, the arrows on speech boxes and the ground arrows worked. The one doubt they shared: after the yard, "main gate, over the bridge" when all the talk had been of the well. Following the orderly settled it for player 1, the ground arrows for player 2. |
| Who is talking? | **Yes, with two exceptions:** the guard's first line and the sergeant's first line (9 and 8 below). |
| Why is she coming at me? | **Yes, both, at once.** "That line's the gate. I'm the goblin. Keep me off it" was player 1's "great instruction" and player 2's "clearest and most charming instruction in the session". |

**From her first blow to the end of the yard:** both learned hop, then Heavy. Player 1 threw her twice in a row; player 2 was floored once, lost a round, and won the next. Both missed a Heavy on the way and couldn't tell. Both broke the drum with three Heavies, taking 30 damage from the arms, and both called it a high point.

![Nine stills, numbered as below](../reference/playtests/2026-12-22-opening.jpg)

## What to fix, worst first

Each was checked against the pictures and the code or a sim run. On stills 1 and 2 the blue ring is where the cursor was.

1. **Clicking on the straw goblin misses it.** The cursor aims at the ground behind the body, so up close the blow goes wide. Player 1 needed about 15 s and 15 uses of the blade for one goblin; player 2, mostly holding the button for Heavies, felled one of the three and left: "the closest I came to frustration". Not every miss was this: some were aimed at where the goblin had been before the camera moved. In the sim, from the same spots, the blows on the body miss and one at the goblin's foot lands. [#538](https://github.com/magnevan/wizard-sim/issues/538)
2. **The first heal misses the same way** (player 1): beam on the old soldier's chest, landing on the empty stretcher behind. Also #538.
   Behind both: **a miss shows nothing**, on straw, the sergeant or thorns. [#539](https://github.com/magnevan/wizard-sim/issues/539)
3. **"Let your friend stop her", alone** (player 2). It shows a solo player who has thrown her once and is then knocked down. They stood still and lost the round. [#540](https://github.com/magnevan/wizard-sim/issues/540)
4. **"I can't get through that. Cut it!" beside an open road.** Both noticed. Player 1 stood in the roots, where nothing can be cut, for 7 swings. [#541](https://github.com/magnevan/wizard-sim/issues/541)
5. **"That's us" answers a horn nobody hears or reads,** and her promise "Two on the horn, and I come" is hidden: the orderly speaks at the same moment and is nearer. [#542](https://github.com/magnevan/wizard-sim/issues/542)
6. **The first vine at the infirmary bites four times harder than the well's** (player 1): it belongs to a tent line. From 64 health to 40, with no way to heal yet. [#543](https://github.com/magnevan/wizard-sim/issues/543)
7. **By the cart, a Heavy fells the straw but doesn't count as the Strike,** so player 2 was never shown Sweep. [#544](https://github.com/magnevan/wizard-sim/issues/544)
8. **"Gate's gone, Bram" is heard at the cart,** before anyone has met her: it sounds like news of the real gate. [#545](https://github.com/magnevan/wizard-sim/issues/545)
9. **The guard's first line seems to come from a graduate:** he is below the bottom panel, and the arrow points down onto the graduate in the black hat (player 2). Also #545.

Smaller, not filed: both first took the hop to go toward the cursor, not away from it. Neither understood "2/3" under D, or why the blade vanished and refilled in the yard. That Bram is the old soldier is never said: player 1 guessed it, player 2 took him for the young guard. Player 1 arrived as the show ended and took the sergeant for someone helping a hurt man. The orderly's light goes out before a hurt player learns what it does. Her way to the bridge crosses the lawn just after "It's down this road". The bottom panel hides what is below you, often where you're being sent. The lines after the drum took about 25 s of standing still.

## What worked

- **The drum breaking loose:** "a real scare", with orange for danger, blue for safe and "3 to go".
- **The well coming free** was player 1's best moment: each cut opened more of the cage, then Life came just when they were badly hurt.
- **The hop's filling ring** needed no words, and its prompt coming back after a failure "felt kind".
- **"You mend machines." "Mostly."** made both laugh, and the orderly's dead lantern gave both their reason to go to the well.

## Claims that didn't hold

- *The drum turned the other way* (player 2): their own guess from stills; they later called it that.
- *Four cuts on the bridge did nothing* (player 1): their first swing took what was in reach (a sim run agrees); the rest stood further along. That is #539 again.

## How cold they were

Not perfectly. Both were given a little of the project's recent chat; they report only a note about credits, the folder name `wizard-sim`, and a line calling the project "Magicka-inspired", and nothing about these scenes. None of the user's earlier notes on the opening turn up in what they said while playing. The usual limits hold: no sound, time stops while they think, and the words are handed to them as text, so a person will miss more lines and find the hop harder.
