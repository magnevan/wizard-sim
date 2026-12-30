# The spare sun, played a second time by one who doesn't know it

2026-12-30. Follows [the first run](2026-12-30-cold-playtest-the-spare-sun.md), after a land had been made that puts Arvid and the spade before the first fight. Method: the `playtest` skill, one fresh player with all runes, only pictures and real inputs, on `#landb146d4e2`. 258 moves, 8 min 44 s of game time. The player reached the pit after about three minutes and stayed there, alone, until the moves ran out: nine falls, two of three mirrors broken at best, and the high priest never hurt. The end was first seen in [the third run](2026-12-30-cold-playtest-the-spare-sun-3.md).

Journal, moves and nine turns are in the project's files, `spare-sun/playtest-2/`.

![Nine stills from the run, in order](../reference/playtests/2026-12-30-the-spare-sun-2.jpg)

**What worked.** The way there: Arvid ("excellent: funny, sad, and a complete, clear task in four lines"), then the spade ("a delightful surprise that made me like the cult"), then the wagon, then banners to the pit. Cultists who turn into villagers and run home: "the best idea here". The evening light "arriving as Arvid promised". The pit as a picture: "I understood the rule at a glance".

## What went wrong, and is fixed

1. **A wall across all three lights was gone after a second.** Each light ate at it by itself, so the best wall, close behind him, stood 0.9 s where the rule says three. The player got it right twice and thought their own spells had broken it. Now it stands three seconds whether it stops one light or three.
2. **Running off to heal undid the fight.** After six seconds away a mirror stood again, whole. The player broke two, ran with 2 health left, and from the second retreat on met three. Now it takes half a minute away, and the mirror that comes back is a cracked one. While everybody is away he calls down no light and nobody new comes.
3. **No room to breathe.** His people kept coming by the clock, whatever had just been won. A broken mirror now gives fifteen seconds without new ones.
4. **"Put up a wall", but not how.** The player found out by accident, after 70 moves, that a wall is dragged out. The keys are now shown after the rule, and again each time he holds the pit's light.
5. **Ragna was a woman without a name.** The fight began before she had said a word, and it silences her. She now calls out who she is and what to do to anybody who comes by her.

The scripted party of the tests, alone in the test room, took 131 to 192 s for the fight after this, against 165 to 195 s before (four seeds; falls 2, 0, 0, 3 against 2 each).

## Not fixed here

- Getting up alone in the middle of those who felled you: down again within a second or two, twice. [#1155](https://github.com/magnevan/wizard-sim/issues/1155)
- Tiredness greyed the picture through the whole fight without a word. [#1224](https://github.com/magnevan/wizard-sim/issues/1224)

Also said, and not filed: the light is yellow on yellow ground, noticed only when it burned; from below the high priest, he and the mirrors are cut off at the top of the screen; "I only came for the hat!" is funny about twice; why the wagon's people attack somebody who carries their spade; the big mirror off the wagon is gone after its fight.

**Not to trust from this run.** The player threw a wall or a shot at where somebody had stood in a still picture, couldn't dodge while aiming, and spent about 45 moves lying down. Whether a person alone wins this was still a guess after it; [the third player did](2026-12-30-cold-playtest-the-spare-sun-3.md).
