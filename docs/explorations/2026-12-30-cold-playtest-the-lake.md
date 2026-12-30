# The lake, played by one who doesn't know it

2026-12-30. The first run of [the lake](../decisions/design/2026-12-30-the-lake-on-its-land.md) on its land. Method: the `playtest` skill, one fresh player with all runes, only pictures and real inputs, on `#landb168bd3c`, build d71cf06fb. 269 moves, 12 min 20 s of game time, from the road in the south-east to the end of the story, without help.

Journal, moves and the stills are in the project's files, `land-stories/lake/playtest-1/`.

![Twelve stills from the run, in order](../reference/playtests/2026-12-30-the-lake.jpg)

**What worked.** The goblins and their bed ("There's a deposit on this!", 1). Parting the lake: "the best idea in it. The arm follows the cursor and the whole trench swings" (2). The bell and the knoll: goblins "huddled like people at a bus stop", then marched down into a fireball. The Landlord in his canyon of water (4), and that his own wave leaves him bare, which the player found out alone (5): "leading him felt like fishing". That he tears the arm out, and loses it (6). The lines of Liv, Leif, Reidar and Oddny: "warm and funny" (11, 12).

## What went wrong, and is fixed

1. **The end fell flat.** Four causes, all in the code:
   - The villagers counted the beaten Landlord as an enemy near them. Liv and Leif cowered for as long as he sat there (10), which was until the player had been away from the lake. The player took them for frightened strangers and nearly left the story without hearing them.
   - He was beaten as he ran into the wall of water, and it closed over him (9): "the giant simply isn't there any more". The water now draws back from him at once, and his sitting down is a moment of its own, like the two before it.
   - He kept his health bar and his red arrow, and his tenants fought on. Bar and arrow are gone, and everybody of his by the square and in the street runs.
   - Reidar and Oddny come only when nobody is near the church, and the player was there. They now come out of its door, and Reidar calls the party up to it.
2. **Who calls from the tower was a riddle to the end**, and so was whose village it is, for whoever comes from the east and never meets Liv. The first word from the tower is now to the party, as they come down on to the lake's floor: who he is, and what is wrong.
3. **From the square to the church in one step** as the lake falls in (6, 7): "I couldn't tell how". Reidar now says it.
4. **The Landlord in two places** (8): as he climbed out, his bar hung over the water behind him. It is over him now.

## Not fixed here

- Tiredness dims the picture and nothing says so; F1 doesn't either, and the player knew of C, for camp, only from the test's own list of keys. [#1224](https://github.com/magnevan/wizard-sim/issues/1224)
- Going down and waking up elsewhere has no word. [#1143](https://github.com/magnevan/wizard-sim/issues/1143)
- Ticks on the map at places never visited, once the story ends. [#1225](https://github.com/magnevan/wizard-sim/issues/1225)
- Signposts have no words. [#1147](https://github.com/magnevan/wizard-sim/issues/1147)
- From the shore, spells stop where the lake begins, although the goblins on the dry floor behind it are in plain sight; and the gap by the knoll looks as if one could hop down it. [#1244](https://github.com/magnevan/wizard-sim/issues/1244)

**Dropped after checking.** "Crossbowmen who look like villagers" are the street's highwaymen, who wait at their doors until somebody is near. "The spot at the dropped arm is unclear": the player stood 3 u from it, and the words went away once they stood by it.

**Not to trust from this run.** The game stands still while the player thinks, so how hard the yard and the Landlord are is a guess. It plays silent, and much of the lake is told by its bell, its drums and its water. The player's context held notes about the project; its guesses about the drummer and about tiredness may come from there. The fixes were looked at by who made them, not by a fresh player.
