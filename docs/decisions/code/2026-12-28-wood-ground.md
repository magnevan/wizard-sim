---
status: accepted
date: 2026-12-28
topic: 3D view
supersedes: [code/2026-12-28-mapsynth-trial]
---
# The old wood's leaves and stones are laid by their height

**Context.** The user chose the grown ground over the old one for the wood ([design record](../design/2026-12-28-leaves-on-the-wood-floor.md)). The ground's shaders have no texture unit to spare.

**Decision.** `game/packages/client/src/world/wood-ground.ts` lays forest floor and stones over the lawn round the wood's giant trees, on any map that has them (`oldWood`). It thins out 24 to 44 u from the nearest giant. Their picture, `land-wood.png`, is one sheet with the country's earth as its third tile, so it takes the earth's place, as a land's own painting does. Each tile keeps its height in alpha, and whichever stands higher shows: turf or leaf, stone or mud.

**Why.**
- Over the whole map, autumn litter lay under green field trees and patches of cobbles on country roads far from the wood.
- Faded in plainly, the same tiles looked pasted on.
- The ground is painted into the cache once as it comes into view. On the laptop's Radeon 780M at 1080p a whole view took about 6% longer (147 against 138 ms), under 0.4 ms a frame while walking, and the frame rate stayed at about 55 fps.
- Compressed as the other ground paintings are, the picture is 0.3 MB, and only maps with the wood load it.

**Rejected.** Mapsynth's rock on the cliffs: beside the painted rock it looked like crumpled foil in three tries.

**Consequences.** Every ground program compiles the wood's code, as it does the chalk's and the pass's; what that adds to the first load on Windows wasn't measured. The tiles were grown with [Mapsynth](https://github.com/xirtus/Mapsynth) from recipes of our own. Neither the tool nor the recipes are in the repo, so a new version of a tile means growing it again. The shared shader code (`landAt` in `land-look.ts`) lets another country have a sheet of the same layout.
