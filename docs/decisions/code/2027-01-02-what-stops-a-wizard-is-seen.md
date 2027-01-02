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
- A far shore is wild bank: reeds and sedge, drawn as the river's own plants, with now and then a stone or one to three bushes, back from the water by more or less, and not the same on both sides.
- A stream that leads off into closed country is shut where the open ground beside it ends: boulders lie across it, and its banks beyond have no brush. Water could be waded up to 80 u from a road and open ground ends at 64, so one could walk on for long between two banks that both stopped one.
- Shut water (`tools/wilds/shut-water.mjs`) is rock to everybody, and still the river's: the room writes it `=`, and the sim reckons the current, the depth and the falls over it and the open water together. As plain rock each cut was an end of the river, and up to two thirds of its water stood still or ran backwards. Water that open ground no longer leads to is shut too, and so is what would leave a cell the compiler can't draw.
- On the mountain pass the line is heaps, a slab, an outcrop or a boulder with small stones beside it, and sedge and low stones between them and behind; on the chalk hills it has boulders in place of flat slabs a hand high.
- No stone or log of it has its middle where one walks or wades, nor most of its width: what one gets to is told as the compiler cuts the cells (to a quarter of a u). Bushes, reeds and sedge may reach over the line a little: one goes through them.
- A wide land is thrown away when more than `MOST` of the ways by its roads and places end at nothing one sees (`stopFaults`). Live lands had 1.4 to 12 %; the ones laid since have under 0.5 %, so it is there for what comes later and costs no seeds now. A land on which nothing could be asked is thrown away too.

**What came of it.** Ten live lands laid again from their seeds: ground that ends stops 3,932 ways (36,863 before), pines and oaks none (49,102), and 544 go into an old tree's roots (3,150). Since then some roots block no more, so that goblins get past: on one wood 125 in place of 78.

**What is left as it was.** Lands that aren't laid again. Of the 14 wide lands in `game/kept-lands`, seven still have 5.5 to 22.5 % (`landb1046f2f`, `landb10beb84`, `landb1114e04`, `landb1594692`, `landb168bd3c`, `landb1755313`, `landb1c40033`); the roads made once have it too, `trip` most (20.9 %), `trip2` and `trip5` about 6 %. Dealing the kept ones again from their seeds doesn't bring them back: of seven tried, three seeds are refused today and on the other four 73 to 364 of the markers lie elsewhere, which their stories' tests stand on. Narrow lands aren't asked; they have 1.0 to 1.4 %.

**What it costs.** 2,900 to 5,800 pieces of brush on a land and 6,500 on the one with the most, a mountain pass (700 to 1,000 before): bushes grown in code, stones, and in the green country about a third reeds and sedge, which are flat cards and cost next to nothing. With bushes alone that came to about 1 s more of a fast machine's time to build a land and 200,000 to 300,000 triangles over the whole of it, of which a view has a few thousand.

**Rejected.** Shut water as plain rock with the river's ends written into the room: the current is solved from the whole water, so its shape is needed as well. Opening the closed ground instead, along the streams too: what lies behind it is bare, so one would walk into nothing and be stopped a little later. Giving the brush its own collision: the line bodies stop at would move. Asking for no such stop at all: a few ways in a thousand always graze a corner.
