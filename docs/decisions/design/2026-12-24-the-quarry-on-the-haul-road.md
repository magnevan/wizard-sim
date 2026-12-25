---
status: accepted
date: 2026-12-24
topic: The opening and the battery
---
# Earth comes from a quarry on the haul road up from the harbor

**Context.** The cliff road behind the harbor was three tiers with a buried anchor to wash clear, from [2026-12-11](2026-12-11-cliff-road-in-three-tiers.md). Asked what Earth is used for in this world, the user said "Maybe mining, construction?", called the quarry that came of it "Directionally much better" (2026-12-23), and then agreed to a map and four pictures of it and of the court after it ("Yes, build toward these", 2026-12-24).

**Decision.** The academy cut its stone from the cliff behind the harbor. The road home goes through the quarry, because it is the road the wagons used.

- **The haul road** starts where the rocks shut it, beside the icehouse, and climbs along the cliff with the bay beside it: 4 m up to the quarry floor.
- **The quarry floor** is 38 × 30 u at -8 m, open to the bay on the south. The hammer stands up the screen from where you come in: an Earth well in the west, a post, and a slab 5 u across that is level with the floor, so it blocks nobody.
- **The bend.** A cut 8 u wide climbs north out of the floor to a level 4 m under the plateau, turns east there and climbs on to the plateau.
- **The west road** runs from there past the west ranges to the west gate, and you come to the armillary from the west, by the lawn road.

**Why.** One place says what Earth is for before you have it. Every stretch has its open side down the screen: rock south of a wizard would hide them, so the benches south of the bend lie a little under it and not at the plateau's height (the builder's change to the tested shape; the user can turn it round).

**Measured** with one scripted wizard at walking pace, from the haul road's foot:

| Stretch | s |
|---|---|
| The haul road | 10.6 |
| Across the quarry floor | 4.0 |
| Up the cut to the bend | 10.4 |
| Over the plateau to the west road | 21.5 |
| Down to the west gate's stair | 6.8 |
| The lawn road to the armillary | 27.0 |
| **All of it** | **80.3** |

**Trade-offs.** The ramps are 1 in 4, steeper than the academy's roads at 1 in 5: at 1 in 5 the lowest one's railing reached into the corner by the icehouse and left 5 u to turn in. The old road's upper tier, a long straight for rams, is gone.

**State.** Played from `?at=quarry`. [The hammer, its fight and Earth](2026-12-24-the-quarrys-hammer.md) are built; so are [the wagons and the bend](2026-12-24-the-wagons-and-the-bend.md) and the real look of the ground. `game/packages/sim/test/quarry.test.ts` walks the whole way.

**For the parts that follow.**

- **First sight of the hammer.** From the floor's entrance it stands above the picture. Slab, post and the head at rest are first all on screen at about sim (-295, 26), some 14 u in from the entrance (camera 30, 16:9). The hammer's first blow should start there, or the view lean there once. A head raised higher than the stand-in's needs a step more.
- **Free width.** The cut is 8 u between its walls all the way up. The bend is level for only 12 × 8 u, and the ramp on from it is 8 u wide as well: tight for a brute with archers behind it.
- **The real look** is [cut stone by rule](../code/2026-12-24-worked-stone.md): sawn sandstone round the floor, the benches and the cut, red rock only above it and outside; dust with the wagons' ruts from the haul road past the slab and up the cut. The edges are dressed, never the ground you fight on, and nothing there is brighter than the hammer.
- **What shuts the road's foot** is still there in normal play: whatever ends the harbor's fighting calls `freeRoad`.

**Rejected.** Frost splitting the stone (a rule for one place only) and a well that holds the cliff together ("a little odd", the user, 2026-12-23). Coming home by the grand stair from the north instead of the lawn road: the last fight is planned to open on the armillary from its western steps.

**Record.** [The opening thread](../../threads/opening.md), [the district](../../campaign/01-opening/district.md), [the seams](../../campaign/01-opening/seams.md).
