---
status: accepted
date: 2026-12-28
topic: 3D view
---
# Loose stones are one more tile of a land's painting, with their height

**Context.** The pass and the chalk hills got loose stones ([design record](../design/2026-12-28-loose-stones-on-the-pass-and-chalk.md)). The ground's shaders have no texture unit to spare.

**Decision.** `land-pass.png` and `land-chalk.png` each have one more tile at the bottom, stones with their height in alpha. `strewn` in `game/packages/client/src/world/land-look.ts` lays them on the painted ground: `much` says how high the ground stands among them, so where there are few only the tops of the largest look out. The other tiles' alpha is unused.

**Why.** The painted tiles stay as they are, and one number moves a patch from bare to strewn without a fade. The two pictures grow by about 0.09 MB each.

**Rejected.** A sheet of its own, for want of a texture unit. Stones as models: thousands of them for what is mostly smaller than a boot.

**Consequences.** The stones were grown with [Mapsynth](https://github.com/xirtus/Mapsynth) at three sizes and mixed from recipes that aren't in the repo, as the [wood's ground](2026-12-28-wood-ground.md) was. The cost on a graphics card wasn't measured apart from the wood's: a stone layer reads the sheet up to four times more for ground as it is painted into the cache, and then never again.
