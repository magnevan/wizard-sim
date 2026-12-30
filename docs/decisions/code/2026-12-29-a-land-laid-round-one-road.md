---
status: accepted
date: 2026-12-29
topic: Content pipeline
---
# The long furrow's road is laid before anything else on its land

**Context.** The other stories put their places wherever each has room, one after another. [The long furrow](../design/2026-12-29-the-long-furrow.md) can't: an ox 6 u long has to walk from the bell to the farm on a dealt road, and must never be stuck.

**Decision.**
- **The line comes first.** `planFurrow` (`tools/wilds/furrow-land.mjs`) looks for a farm and a stretch for the bell with a way between them over no bridge, 230 to 760 u long and nearest 430. Then the log fence, Turid and the other places, each beside that line or clear of it. If one has no room, the next pair is tried.
- **The farm is a good way off, yesterday's field by the furrow.** At least 170 u from the start to the farm, or 115 where a land has nothing farther. The field has to have room within 34 u of the ploughed way; only a land with no such pair may have it farther off.
- **Its trouble is last in the list** (`land-story.mjs` TROUBLES). The seed deals by place in the list: in the middle of it, this one changed the trouble of 63 % of all seeds.
- **Places keep 78 u apart, and 58 where that fails.** Only the wide distance threw away too many lands.
- **Nothing is put within 12 u of the line** by the rest of the generator.
- **The yard is laid square to its road** and not along its bends, in the measures the fight was made for in its own room: middle 12 u up from the road, the barn's door 16.5 u beyond, the ways in along the road 34 u to either side. The fight finds it by markers of its own (`farm-yard-0`, `farm-held-0` and so on), so it holds whichever way the road runs. `road-check.ts` throws a land away if anything but the barn stands within 22 u of the middle, which is as far as the yoke lets him go.
- **The deal walks it.** `scripts/deal-lands.mjs` has a test wizard take the bell, lead him home and fight for the yoke on every such land, and throws the land away if he doesn't come to sleep at his door. `bringHome` does the same with two or four.
- **He frees himself.** If he hasn't come 1.2 u further in 8 s with the bell in reach and no thorns before him, he goes to the nearest point of the line, whatever stands there (`furrow-land.ts` `tickStuck`).
- **The sim's rules sit in one wrapper**, `withFurrow`, round the trip's mode. On any other land `w.furrow`, `w.ox`, `w.yoke` and `w.carry` are null. Each story's `withCarry` acts only in its own worlds, or one press of the key would pick the bell up and put it down again. While the yoke is fought a fall of the whole party is the fight's to see to (`trip.ts` `director`), not the road's.
- **The bell's stop moves, so nothing about it is kept by room.** `trip.ts` `wayAt` kept the road marker nearest each stop from the first time it was asked; two peers who first asked at different times sent the bell's archers different ways.
- **Turid hands the stone over from the yard's own lines** (`furrow-yard.ts` `gives`, `story-gift.ts` `giveStory`) and not from a line with `item`, for in her yard she is drawn and is no body of the sim.
- **Whose people are whose in one byte.** Three runs of 84 stops now, with the night's visitors at 255. Before, stops past the fiftieth shared numbers with the people of the first ones.

**Rejected.**
- Checking width along the line when the land is dealt: the walk checks the same thing and what stands there too.
- Bridges he can cross: they are narrower than he is.

**Consequences.** About half of the seeds have such a line. More than 77 stops need a wider array than a byte: `furrow-land.test.ts` fails first.
