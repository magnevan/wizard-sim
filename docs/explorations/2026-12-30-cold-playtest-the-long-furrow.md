# The long furrow, played by ones who don't know it

2026-12-29 and 30. Three runs of [the long furrow](../decisions/design/2026-12-29-the-long-furrow.md) on its land, by the `playtest` skill: a fresh player each, all runes, only pictures and real inputs, on `#landb1046f2f`.

| Run | Stretch | Moves |
| --- | --- | --- |
| 1 | From Turid to the goblins at the grain cart | 91 |
| 2 | From the grain cart to the cabbage farm | 150, cut off as the machine ran out of memory |
| 3 | From the fork to the yoke's second round | 286, 17 min of game time |

Journals, moves and stills are in the project's files, `land-tales/playtest-furrow-1/` to `-3/`. **Nobody has played the ending cold**: run 3 stopped with about half the yoke left, down for the second time.

![Twelve stills from run 3, in order](../reference/playtests/2026-12-30-the-long-furrow.jpg)

**What worked.** The ox, every time ("huge, funny, beautiful"). Ferns behind him as a guide and as a jungle to wade through (1, 5). Working out that the bell goes round in a relay, and breaking it by killing the one who waits. Him plodding after you, and coming to find you when you flee (7). The log fence with him as a wall (8). "He was small when he left", beside a barn door far too small for him (9). Roots that go pale and splinter as they are pulled tight (10). The boars' thorn hedges, once understood (3).

## What went wrong, and is fixed

1. **The two goblins on the grain cart couldn't be hit where they stood** (run 2). They were drawn on the sacks but stood on the ground in front, and the cart's edge stopped sprays. They now stand on the cart, spells reach them there, and one of them burning for 0.6 s lights the load.
2. **The one with the bell couldn't be told from the others** (run 3; 1, 2, 5). He is as small as they are, the ferns hide him, and the player chased a wrong goblin. He now has the bell at full size on a pole over his shoulder, above the ferns.
3. **Nothing said it was a relay** until one fell with the words "Take it! Don't stop walking!" (6), which was the player's 70th move there. One who hands it on now says "Your turn! Keep him walking!"
4. **The last of them called to nobody.** With no one left to take the bell he said the same words, and the player thought it had got away. He now says "Nobody left... to walk him..."
5. **An empty log fence was marked on the map** before the bell was taken (run 1).

## Not fixed here

- The ox stands between you and the root. [#1254](https://github.com/magnevan/wizard-sim/issues/1254)
- Tiredness greys the picture and slows the runes unexplained: worst of all in run 3, which was at its end for a hundred moves. [#1224](https://github.com/magnevan/wizard-sim/issues/1224)
- Small goblins cling to you, and you can't see it. [#1219](https://github.com/magnevan/wizard-sim/issues/1219)
- Fleeing downwards, the camera leaves you at the top edge. [#1222](https://github.com/magnevan/wizard-sim/issues/1222)
- Going down has no word. [#1143](https://github.com/magnevan/wizard-sim/issues/1143) Signposts have none either. [#1147](https://github.com/magnevan/wizard-sim/issues/1147)
- The guards by the bell are four hammer brutes one after another, and by the third it drags. The boar farm is long and hard alone, about 95 moves with one fall. Both are for the user to judge by hand.
- "It feels strange to set the poor ox on fire to free him." Nothing hurts him, but nobody says so.

**Dropped after checking.** "Beaten fights came alive again": run 3 was set down halfway into the story, so its boars and cart goblins had never been fought. The film moment that "flashed by": the player held the heal key, which skips it. Spells that hit nothing at the bell carrier were sometimes aimed at where he had been.

**Not to trust from these runs.** The game stands still while the player thinks, so danger reads milder and moving targets harder than they are. It plays silent, and a ringing bell would have told where the carrier was. The player's context held notes about the project, on brutes and tiredness among them.
