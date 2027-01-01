---
status: accepted
date: 2027-01-01
topic: 3D view
---
# The leaf shade and the clouds read their noise from a table

**Context.** On the laptop's Radeon 780M the leaf shade took 1.2 to 1.6 ms of a 15 ms frame by the slow waterfall, and about as much at the other spots timed. Each lit pixel works out six value noises for the leaf clusters and three for the clouds, of four hashes each, in whole-number products that this kind of card does slowly.

**Decision.** `clNt` (drift-shade.ts) reads a cell's four corners from one texel of a 256 x 256 table, as the [falls](2026-12-31-falls-read-their-noise.md) do. The table holds the same hash, so the pattern has the same character. It lies in the last rows of the contact map's picture, below the [drift shade](2026-12-19-bake-drift-shade.md), because the laid stones' shader has no sampler left. A scene without a contact map gets the table alone in its place. The river's see-through middle (`CL_CLEAR`) works the same corners out, so a cloud's edge runs on over the water.

**Measured** on the same laptop, in two runs of four loads each: 0.8 and 1.2 ms saved of 12 at a wood's edge, 0.8 and 0.3 of 16 by the slow waterfall. One version timed against itself gave 0.0 and -0.2, and -0.2 and -0.7, so about 1 ms at the wood is sound and the size by the waterfall isn't known.

**Consequences.** The pattern repeats after 256 cells of each noise, so leaf clusters far from the map's corner fall in other places than before. The layers repeat at different distances, so together they don't show it. The picture takes up to 4 MB more.
