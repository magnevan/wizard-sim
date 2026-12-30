# The endings of The gang and The lamps, played by two who don't know them

2026-12-30. The first runs of both stories ([the gang](2026-12-29-cold-playtest-the-gang.md), [the lamps](2026-12-29-cold-playtest-the-lamps.md)) stopped before the end. The user wants agents to look at the stories "particularly after they're implemented so that they can catch issues" (chat, 2026-12-28). Method: the `playtest` skill with nine runes, only pictures and real inputs, each player dropped into the story where the last had stopped (`--setup`), on commit e1236f666.

- **The gang** on `#landb1114e04`, from after Pots is beaten: Morten's confession, the barn, the chief, the village. 288 moves, 15 min 6 s of game time.
- **The lamps** on `#landb18fe3d9`, from the town with the antlers on: the way to the stones, the whole stag's fight, giving them back. 205 moves, then 29 more from just outside the town for its last walk.

Journals and moves are in the project's files, `land-tales/playtest-gang-3/` and `land-tales/playtest-lamps-2/`. The project's notes were in the players' context; both were told to leave them out.

![Nine stills from the gang's second half, in order](../reference/playtests/2026-12-30-the-gang-ending.jpg)

![Nine stills from the lamps' ending, in order](../reference/playtests/2026-12-30-the-lamps-ending.jpg)

**Both stories can be finished without help, and both endings land.** The gang: the ambush at the barn ("my planned trap actually paid off"), the emptied camp ("Where is everybody? How much silver IS there?": "superb pay-off"), the armchair, the cushion as a trophy, and the goblin who stays at the gate because he likes it. The lamps: standing so that the stag hits the stone, "YES. I'm so happy it isn't about killing him", and the walk through the dark street with a lamp catching behind the last deer: "beautiful timing".

## What went wrong, and is fixed

**The gang**

1. **The village never came with its pitchforks.** The player had beaten all three leaders and then the chief on foot, in the open, and the scene was tied to where he was carried. It comes wherever he sits down once nobody is left to take him in.
2. **Morten and Sissel were gone without a word**, and the player walked the land for four minutes looking for them. People and the goblin at the gate now say where Morten is, and the map glows there until they have been heard.
3. **Goblins attacked the camp the night after the gang was beaten.** "Who are these?" On this land the dead come instead, from then on.
4. **The chief sat silent for good.** "I'd have loved one more sulky line." He has three.
5. **"He's in the camp"** came without saying who. Now "Their chief's in the camp".
6. **Marta said "Get ready first" and then shouted anyway.** She now says that she'll shout when you're back beside her.

**The lamps**

1. **Nobody had a shadow in the lamplight**, in the story about getting the shadows back; the light was a flat disc with a hard edge that left people blue. The lamps now light people, walls and street, and everybody in the light throws a shadow away from the lamp, Per's twice as long as the rest.
2. **Nothing led back to the town** after the stag had its antlers, so its walk, the end of the story, would have been missed. The whole herd turns to look that way, the screen says so, and the town glows on the map.
3. **Half a minute of silence after the herd had passed**, and then Signe's lines in an odd order. She speaks first, as soon as it is by.
4. **A line from somewhere else stood under the best picture in the game**: Egil's "No, I'm not coming down" as the stag rises. Words that were up before a moment are hidden in it, and a moment's own words are no longer cut off at the bottom (both players).
5. **"Look out for the gate you have to hold"**: the map's name in a person's mouth. It is now the gate that opens slowly.
6. **A lamp was hard to light by its lantern.** Fire aimed at the lantern counts as aimed at the lamp. The spare lamp stood where nobody came by; it now stands on the way in.

## Not fixed here

- A grabber who still holds you doesn't show. [#1219](https://github.com/magnevan/wizard-sim/issues/1219)
- A turret left far behind keeps your only Sigil. [#1220](https://github.com/magnevan/wizard-sim/issues/1220)
- The village's fight with Bees and the chief together is a big jump. [#1221](https://github.com/magnevan/wizard-sim/issues/1221)
- The camera leaves the wizard at a cliff's top. [#1222](https://github.com/magnevan/wizard-sim/issues/1222)
- Walking stops dead at trunks and fences. [#1223](https://github.com/magnevan/wizard-sim/issues/1223)
- Tiredness isn't explained. [#1224](https://github.com/magnevan/wizard-sim/issues/1224)
- Places are ticked at a story's end without a word. [#1225](https://github.com/magnevan/wizard-sim/issues/1225)
- A ward that can't be paid for says nothing (#1153), and getting up among those who felled you (#1155): six falls to one group of archers.

Also said, and not filed: the last sliver of health on Bees, the chief and the stag takes long; thin gold lines flicker over the inn's door; a cloud of frost was still there the next morning; the stag's charge is hard to line up with a stone.

**Not to trust from these runs.** The game stands still while the player thinks, so how hard the fights are is a guess. The fixes were looked at in the game afterwards by who made them, not by a fresh player.
