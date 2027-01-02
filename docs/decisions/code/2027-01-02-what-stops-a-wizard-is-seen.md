---
status: accepted
date: 2027-01-02
topic: 3D view
---
# What stops a wizard on a generated land is seen

**Context.** Invisible walls kept being reported on wide lands after [the brush where the way ends](2026-12-27-where-the-way-ends.md). `game/scripts/land-stops.mjs` now measures them: it sends bodies in 16 directions from spots along the roads, round the places and over the open ground, through the sim's own walls, and compares each stop with what is drawn. Over 23 live lands, on 1.5 million ways by roads and places:

| What stopped them | Ways | Cause |
|---|---|---|
| ground that ends | 22,807 | gaps of 3 to 6 u in the brush, and far shores: water became something one wades, and its other side was closed with nothing by it |
| pines | 26,708 | drawn as a thin stem with the crown overhead; they still blocked 5 u across, as wide as the model they replaced |
| oaks | 7,510 | the same, 7 u across |
| (walked into) roots of old trees | 2,319 | only the trunk blocked, and the roots round it stand higher than a wizard's waist |

**Decision.**

- Trees block [as wide as their stems](2027-01-02-trees-block-by-their-stems.md).
- The brush (`tools/wilds/hem.mjs`) also lies on the far side of water, and after the clumps a second pass closes every gap a body would seem to fit through, mostly with one small bush in the middle of it.
- On the mountain pass and the chalk hills that brush has boulders in place of flat slabs a hand high.
- A wide land is thrown away when more than `MOST` of the ways by its roads and places end at nothing one sees (`stopFaults`). Live lands had 1.4 to 12 %; the ones laid since have under 0.4 %, so it is there for what comes later and costs no seeds now.

**What came of it.** Ten live lands laid again from their seeds: ground that ends stops 3,932 ways (36,863 before), pines and oaks none (49,102), and 544 go into an old tree's roots (3,150).

**What it costs.** Three to four times as many bushes on a land (700 to 1,000 before), each grown in code: about 1 s more of a fast machine's time to build a land and 200,000 to 300,000 triangles over the whole of it, of which a view has a few thousand.

**Rejected.** Opening the closed ground instead: what lies behind it is bare. Giving the brush its own collision: the line bodies stop at would move. Asking for no such stop at all: a few ways in a thousand always graze a corner.
