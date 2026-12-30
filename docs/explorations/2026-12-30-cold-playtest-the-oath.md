# The oath, played by one who doesn't know it

2026-12-30. One run of [the oath on its land](../decisions/design/2026-12-30-the-oath-on-its-land.md), by the `playtest` skill: a fresh player alone, all runes, only pictures and real inputs, on `#landb188c8d4` (build 9c717496b). 291 moves, about 18 min of game time. The player beat the knight in the cutting and the one who counts strokes at Steinar's house, beat the king by move 137, and met the sheepfold's brothers and the north of the land after that. They fell four times there and never found the wedding.

Journal and moves are in the project's files, `land-tales/playtest-oath-1/`.

![Twelve stills from the run, in order](../reference/playtests/2026-12-30-the-oath.jpg)

**What worked.** The king's fight was "the best thing I played": his doors burn (5), the levy marches (6), and Yrsa's "Behind him! He has no door on his back!" was understood at once (7, 8). One wizard with two knights won beat him, without falling. The writing, all through it: "Nine to nought. I'm beaten." (3), "Three hundred years. You took your time." (9). The first knight's "Now I may go up. I'm not to say to whom" read as a proper mystery, and the player worked out by themselves that an oath ends when its knight is beaten. Doors dropped along the road said "Dismissed" without a word. The table made of a gravestone, and the picture as you make camp.

## What went wrong, and is fixed

1. **Beaten knights walked away backwards** (3). A turn had its sign the wrong way round.
2. **The brother with the door stepped aside instead of between.** The same sign, found while checking. With him on the right side a scripted wizard alone never won, so he now goes round slowly.
3. **"Then I only need to lose"** (11), said by a brother once the king is dead, answered nothing the player had heard. It is now "Dead, is he? Then I only need to lose."
4. **Ingrid didn't notice she had been helped.** She was silent, and then said her first line again. She now thanks you.
5. **The last fight began by accident.** The player walked up to the two knights at the gate (4) and the king stood up behind them. Yrsa now waits in the gateway, with the knights in two files and a lane between them, says who is still missing, and warns that he comes out if you go in. The fight begins 7 u further in.
6. **Nobody said there was a wedding to go to.** It was 330 u to the south and the player went the other way (10). Yrsa now says which way it is, and the map marks it.
7. **The dismissed dead raided the camp** that night (12). Goblins do it now.
8. **The view stayed on Yrsa** while the player walked away, after the king fell. It lets go once she has sent them all home and the party is 9 u from her.

## Not fixed here

- The archers on both sides of the road, a stop every land has, took 53 to 72 health a blow, and killed the player more than once within seconds. [#1289](https://github.com/magnevan/wizard-sim/issues/1289)
- Nothing explains how to put a ward on somebody else, which is what helps Yrsa most. [#1290](https://github.com/magnevan/wizard-sim/issues/1290)
- Tiredness greys the picture unexplained. [#1224](https://github.com/magnevan/wizard-sim/issues/1224) Going down has no word. [#1143](https://github.com/magnevan/wizard-sim/issues/1143) Signposts have none. [#1147](https://github.com/magnevan/wizard-sim/issues/1147)

**Dropped after checking.** Grey boxes for the chalk sheep, a stool and the milk yoke: the test copy was built before this land's files were unpacked, so their models weren't in it. The public page has them.

**Not to trust from this run.** One player, alone. The bridge, the small barrows, the white path's rearguard and the wedding haven't been played cold, and the brothers were met as they were before their fix. The game stands still while the player thinks, so danger reads milder than it is, and it plays silent.
