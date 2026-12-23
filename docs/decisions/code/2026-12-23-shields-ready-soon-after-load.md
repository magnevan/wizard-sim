---
status: accepted
date: 2026-12-23
topic: 3D view
---
# A shield's and a ward's looks compile in the background, and simpler glass stands in until they are ready

**Context.** Magne, after a playtest: "Shield shaders don't warm up" ([#462](https://github.com/magnevan/wizard-sim/issues/462)). The first shield of each element, and the first of every set of coats on screen together, built a 15 to 69 KB program as it was drawn. A ward was worse: its material was thrown away when it changed, and with the last material goes the program, so the same ward compiled again at every cast. A bench that casts them all (`game/bench/shield-mixes.json`, headless, software drawing) built 28 programs in play, the worst in a frame of 796 ms.

**Decision.**
- The pane draws in groups, one material for each set of coats a segment wears. So there are at most the bare glass, seven coats and the pairs, however many shields stand, and never a program for "Fire and Cold on screen".
- Each look is kept for good on a mesh that is never drawn and is in no scene, so frames do not walk it (`field.pane.kept`, `ward.kept`), so its program stays.
- The loading screen compiles the bare glass, the mirror ward and the fire coat's haze. The seven coats and seven wards (since [the arc](../design/2026-12-23-ward-arc-over-the-head.md) only the imbue's four tinted skins: a ward is always the mirror) are handed to the driver one at a time from the first frames of play, and a pair when first worn (`FirstUse`, `fx/first-use.ts`).
- A shield or ward whose program isn't ready draws with its lead coat alone, or bare, until it is, or for 300 drawn frames at most: a driver may never say one is ready before it is drawn.
- The meshes get a position attribute when they are made. Whether a mesh has one is part of three's program key, so the bare glass used to compile once at load and again at the first shield.

**Rejected.** Compiling all fourteen behind the loading screen: no slower in software drawing, but these shaders have taken Direct3D many seconds before ([code/2026-12-10-pane-shader-per-coats](2026-12-10-pane-shader-per-coats.md)), and a longer load costs everyone for something few need in the first seconds.

**Consequences.** On the same bench the first use of a look costs frames of 13 to 31 ms (two of about 90 ms right after loading, when the map is still settling), and load time is the same within a second. A coloured shield cast in the first moments after loading, or the first mix of two elements, can show plainer glass for a moment. Labs, stills and `npm run profile` have no loading screen, so they still compile as they draw. Not timed on a real graphics card.
