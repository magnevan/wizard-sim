# Events that feel unfinished

What a player runs into on a wide land should have a beginning they can understand, something to do, and an end they notice. This goes through every kind of stop on the 46 live wide lands (the dark town left out, as it is being reworked), from the data and from scripted visits in the sim. Decisions that came out of it: [every stop begins and ends](../decisions/design/2027-01-02-every-stop-begins-and-ends.md), [signposts](../decisions/design/2027-01-02-signposts-say-where-the-roads-go.md), [no tick for places left empty](../decisions/design/2027-01-02-places-left-empty-get-no-tick.md).

## How it was counted

A scripted wizard walks up to each stop of each land, stands there, and from 5 s into the fight everybody falls one by one, the big ones first. Written down: each line somebody says before and in the fight, and in the 16 s after it. A line counts as new if it came with this work, so the same run gives before and after. 453 visits; 432 of them were won within 75 s.

| | Before | Now |
|---|---|---|
| Visits where somebody says something as it starts | 148 of 453 | 394 of 453 |
| Visits where somebody says something once it's won | 91 of 453 | 291 of 453 |
| Visits that end with the last one running away | 0 of 453 | 205 of 453 |

The script kills the big ones first, which a player often doesn't, so the ends are on the kind side: with a big one left standing there is no runner.

## The stops, worst first

Ranked by how many visits had no word at the start plus how many had none at the end, over the lands that have the stop.

| Stop | Lands | No word at the start | No word at the end | What is left |
|---|---|---|---|---|
| the goblins' contest (`brawl`) | 22 | 22 → 0 | 22 → 12 | Nobody ran in these: the last one is big, dead or has a name |
| the woodcutters (`cutters`) | 22 | 22 → 0 | 22 → 0 |  |
| the archers up the slope (`overlook`) | 21 | 21 → 0 | 21 → 13 | Whoever mans a bolt cart can't run |
| the shaman who calls (`callers`) | 21 | 16 → 0 | 21 → 1 |  |
| the camp in the woods (`camp`) | 24 | 10 → 0 | 24 → 6 | Nobody ran in these: the last one is big, dead or has a name |
| the goblins' hives (`apiary`) | 16 | 16 → 0 | 16 → 0 |  |
| the bridge with goblins at both ends (`bridge`) | 16 | 15 → 1 | 16 → 7 | Nobody ran in these: the last one is big, dead or has a name |
| the villager carried off (`carried`) | 15 | 15 → 0 | 15 → 0 |  |
| the archers on both sides (`crossfire`) | 12 | 12 → 0 | 12 → 0 |  |
| the village (`village`) | 32 | 15 → 1 | 6 → 6 | Ends with its villagers coming out, who have always talked |
| somebody at a lone grave (`vigil`) | 9 | 9 → 0 | 9 → 9 | He falls and that is that. Villages speak of it |
| the goblins who fill the pots (`potmakers`) | 11 | 6 → 0 | 11 → 8 | Nobody ran in these: the last one is big, dead or has a name |
| the cart on the road (`ambush`) | 8 | 8 → 0 | 8 → 0 |  |
| the keepers of the old gate (`doorkeepers`) | 8 | 8 → 0 | 8 → 8 | The same |
| the goblins' toll gate (`toll`) | 10 | 5 → 0 | 10 → 8 | Nobody ran in these: the last one is big, dead or has a name |
| the grave robbers (`diggers`) | 6 | 6 → 0 | 6 → 0 |  |
| the dead knight on his round (`march`) | 6 | 6 → 0 | 6 → 6 | The same |
| the goblins' drill (`drill`) | 7 | 3 → 0 | 7 → 4 | Nobody ran in these: the last one is big, dead or has a name |
| the gate that opens slowly (`hold`) | 5 | 5 → 0 | 5 → 5 | The coffer opens, which is its end |
| the village and the dead (`besieged`) | 9 | 9 → 9 | 0 → 0 | The couple inside call before it; the necromancer wakes too late to speak first |
| `lastfold` | 4 | 4 → 0 | 4 → 0 |  |
| `watchgraves` | 4 | 4 → 4 | 4 → 4 | Never won by the script |
| the straw army (`straw`) | 4 | 4 → 0 | 4 → 0 |  |
| the water hole (`waterhole`) | 4 | 4 → 0 | 4 → 0 |  |
| `oatfield` | 4 | 4 → 4 | 4 → 4 | Rootwalkers: nobody there can speak |
| `loading` | 4 | 4 → 4 | 4 → 4 | The sack throwers have no words, though they could |
| `roadhome` | 4 | 4 → 4 | 4 → 4 | Only with the ox's bell in hand |
| `springwell` | 4 | 4 → 4 | 4 → 4 | Nobody there can speak |
| `whitepath` | 4 | 4 → 4 | 4 → 4 | The dead on the oath's road, left to that story |
| `smallbarrows` | 4 | 4 → 4 | 4 → 4 | The same |
| the soldiers with the wagon (`patrol`) | 4 | 4 → 0 | 4 → 0 |  |
| the cult's pickets (`pickets`) | 5 | 1 → 0 | 5 → 5 | The cult runs by itself when beaten |
| the necromancer at the stones (`barrow`) | 6 | 0 → 0 | 6 → 6 | The necromancer's own end; the captives walk home |
| the ring of stones that closes (`stones`) | 3 | 3 → 3 | 3 → 3 | The thorns fall, which is its end |
| the soldiers' barricade (`barricade`) | 3 | 3 → 0 | 3 → 0 |  |
| `wallow` | 3 | 3 → 3 | 3 → 3 | Boars |
| the Water class (`waterclass`) | 5 | 5 → 5 | 0 → 0 |  |
| the Cold class (`coldclass`) | 5 | 5 → 5 | 0 → 0 |  |
| the road under the cliff (`cliff`) | 4 | 0 → 0 | 4 → 4 | Nobody ran in these: the last one is big, dead or has a name |
| `quilt` | 4 | 0 → 0 | 4 → 0 |  |
| `goatroad` | 4 | 0 → 0 | 4 → 0 |  |
| `chainbridge` | 4 | 0 → 0 | 4 → 0 |  |
| `fleeces` | 4 | 0 → 0 | 4 → 4 | Nobody ran in these: the last one is big, dead or has a name |
| `trollpot` | 4 | 0 → 0 | 4 → 0 |  |
| `dugin` | 4 | 0 → 0 | 4 → 0 |  |
| `cabbages` | 3 | 3 → 3 | 1 → 1 | Boars |
| the goblins' yard on the shore (`lakeyard`) | 4 | 0 → 0 | 4 → 0 |  |
| the old den in the reeds (`oldden`) | 4 | 0 → 0 | 4 → 0 |  |
| the drowned street (`lakestreet`) | 4 | 0 → 0 | 4 → 4 | Nobody ran in these: the last one is big, dead or has a name |
| the cult's procession (`procession`) | 5 | 1 → 0 | 2 → 2 |  |
| the goblins with the bed (`bedbearers`) | 3 | 0 → 0 | 3 → 3 | Nobody ran in these: the last one is big, dead or has a name |
| the cult hauling stone uphill (`haulers`) | 5 | 1 → 0 | 1 → 1 |  |
| the cult's circle (`circle`) | 5 | 1 → 0 | 1 → 1 |  |
| `bell` | 4 | 1 → 1 | 1 → 1 |  |
| the cult digging (`dig`) | 1 | 1 → 0 | 1 → 0 |  |
| the cult burning the dead (`pyre`) | 1 | 1 → 0 | 1 → 1 | The dead are the last |
| the goblins who are leaving (`runaways`) | 1 | 1 → 0 | 1 → 1 | Nobody ran in these: the last one is big, dead or has a name |
| the goblins' last stand (`laststand`) | 1 | 1 → 0 | 1 → 1 | Nobody ran in these: the last one is big, dead or has a name |
| the village and the cult (`taken`) | 5 | 1 → 0 | 0 → 0 |  |
| `cutting` | 4 | 0 → 0 | 0 → 0 |  |
| `sheepfold` | 4 | 0 → 0 | 0 → 0 |  |
| `stonecamp` | 4 | 0 → 0 | 0 → 0 |  |
| `steinar` | 4 | 0 → 0 | 0 → 0 |  |
| the pike by the road (`lakepike`) | 4 | 0 → 0 | 0 → 0 |  |
| the knoll by the road (`lakeknoll`) | 4 | 0 → 0 | 0 → 0 |  |
| the hut and the dead (`hut`) | 1 | 0 → 0 | 0 → 0 |  |

## Questions that go for all of them

- **From the other side, or walking past:** whoever is there speaks when they notice you, whichever way you come. Walk past at a distance and nothing is said, and the stop waits.
- **Later:** every other villager talks of what has been beaten. The place itself stays as the fight left it.
- **After the land's story is over:** goblins who left by themselves used to leave a tick on the map, as if you had been there. It is a small grey dot with "(nobody there now)" now (#1225).
- **Two or more players:** the words come up for each screen that is within 26 u of who speaks.
- **Things that promised something and had nothing:** 482 signposts without a word (#1147), now with words; a merchant beside a goblin camp who said nothing about it, who does now. The villager carried off and lost looked the same as one saved and paid the same (#1161).

## Lands without a story of their own

Four of the 46 are about a camp, the old stones or a dig and have no tale with an end. Beat the place and nobody noticed. Now the land is over at that point, the quiet village is ringed on the map, and its people say so and share what they have put together. Two of the four (landb16165db, landb1a30184) have no village that is at peace from the start. There the village that had it worst says it, once it is free itself.

## Not done

Ranked by how much a player would mind.

1. Stops where the last one is big or dead still go quiet: the lone grave, the old gate, the knight on his round, and half the contests, toll gates and potmakers' yards. Something for the place to do would be better than a line: the gate the knights kept could open, the pots could go up.
2. The fights of the long furrow that have no words (`oatfield`, `loading`, `springwell`) and the dead on the oath's road. They belong to approved stories, so their words are for whoever works on those.
3. Villages have no names, so a sign can only say "the east village".
4. The yellow bush that stops you while others don't, also in #1147.
