---
status: accepted
date: 2026-12-29
topic: Content pipeline
---
# The long furrow's road is laid before anything else on its land

**Context.** The other stories put their places wherever each has room, one after another. [The long furrow](../design/2026-12-29-the-long-furrow.md) can't: an ox 6 u long has to walk from the bell to the farm on a dealt road, and must never be stuck.

**Decision.**
- **The line comes first.** `planFurrow` (`tools/wilds/furrow-land.mjs`) looks for a farm and a stretch for the bell with a way between them over no bridge, 230 to 760 u long and nearest 430. Then the log fence, Turid and the other places, each beside that line or clear of it. If one has no room, the next pair is tried.
- **Places keep 78 u apart, and 58 where that fails.** Only the wide distance threw away too many lands.
- **Nothing is put within 12 u of the line** by the rest of the generator.
- **The deal walks it.** `scripts/deal-lands.mjs` has a test wizard take the bell and lead him home on every such land, and throws the land away if he doesn't get there.
- **He frees himself.** If he hasn't come 1.2 u further in 8 s with the bell in reach, he goes to the nearest point of the line, whatever stands there (`furrow-land.ts` `tickStuck`).
- **The sim's rules sit in one wrapper**, `withFurrow`, round the trip's mode. On any other land `w.furrow`, `w.ox` and `w.carry` are null.
- **Whose people are whose in one byte.** Three runs of 84 stops now, with the night's visitors at 255. Before, stops past the fiftieth shared numbers with the people of the first ones.

**Rejected.**
- Checking width along the line when the land is dealt: the walk checks the same thing and what stands there too.
- Bridges he can cross: they are narrower than he is.

**Consequences.** About half of the seeds have such a line. More than 77 stops need a wider array than a byte: `furrow-land.test.ts` fails first.
