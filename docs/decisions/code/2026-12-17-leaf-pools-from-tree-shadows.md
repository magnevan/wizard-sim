---
status: accepted
date: 2026-12-17
topic: 3D view
---
# Leaf shade: each tree's pool along the sun, and drifting shade on lawns

**Context.** The map lead turned down two rounds of leaf shade at L04, A10 and C1. The first round made bars. The second made a flat sunlit lawn with no shade. The repaints (astra/2026-12-16b) show dark, cool pools of leaf shade broken into soft round clusters, with warm flecks of sun. The pools sit on lawns and, more faintly, across the roads. The re-film's shade at C1 turned out not to come from any tree: the nearest is 55 u away. It was the drifting "trees out of view" pattern. Replaces the canopy part of [the lawn-sweeps record](2026-12-16-lawn-sweeps-and-open-leaf-shade.md).

**Decision.**
- *Pools from the trees.* `bakeContact` (lab/lamp-bake.ts) takes every `setpiece.tree-*` crown, with its centre, radius, top, foot and underside from its box. Each crown throws a capsule from its underside's shadow to its top's, drawn along the sun. The capsule is 1.5 times the true shadow's length, so a low morning sun's pools reach the paths, as the concept paints them. The bake's b is 1 at a pool's core and fades out past the crown's edge.
- *Drift.* Drifting patches stand for trees out of view. Each patch is built from overlapping soft discs, 3 to 6 u across, blurred over their outer half, so a patch never has a straight or stepped edge (value-noise patches read as camouflage stains). They are held at a pool's middle density, never its solid core, and darken at 60% of a pool's strength, so they carry the same flecks and soft clusters. They fall on lawns, and on paths within about 8 u of a lawn. They never fall on plazas, in walled courts (most sides shut by built pieces) or under a wall. The bake's a says where. Morning's `dapple.drift` is 1. Tune › URL options › Leaf shade of trees out of view (`?drift=0`) shows the trees alone.
- *Shape.* Leaf shade is one cluster pattern of four octaves, about 0.5 to 2 u, at a fixed scale. Density sets the threshold: dense dark at a pool's core, scattered clusters at its rim, softer edges where it thins.
- *Colour.* Shade keeps a cooler, darker share of the sun (0.25, 0.29, 0.52, from 0.3, 0.38, 0.56). Its sky light cools too, so shade on grass reads violet-blue rather than darkened olive. The flecks keep their warm boost.
- *Built only.* Only built pieces close a court: the kit's occluders, without trees, `cliff.*` and rock `edge.*`. A lawn under a cliff stays open ground.

**Rejected.**
- A third of the shade everywhere on open ground. It printed bars and grey washes, and its varied cluster sizes were rings (hotfix, PR 218).
- Trees as plain discs round the crown. The shade landed under the tree, not where its shadow falls.
- Drift on all open paving. It smudged the battery court at B-11, which is open on two sides.

**Consequences.** The bake reads up to 256 crowns and 16 built-height and 16 lawn samples per texel, once at load, and bakes two extra height passes (built pieces, lawns). Per fragment, leaf shade reads two noises for the patch and four for the clusters. The road hint is faint where no lawn patch drifts near.

## 2026-12-17: warm flecks on paving

- Sun flecks between the leaves on paving now come at the paving's hint strength (like its shade), not its square, and in a warm gold (`1 + pool * (1, 0.82, 0.5)`) instead of a neutral brightening.
- The paving's strength is capped at 0.7 of the lawn's, whatever the mood's `pave` knob says, so a real tree pool that reaches a road keeps the road readable.
- Rejected:
  - Long raking shadows from the trees onto the L04 road. With the morning sun, every tree near L04 stands on the road's far side, so none can shade it, and the sun's direction stays.
  - Darker drift on paving. It put drift into the B-11 court's lower edge.
