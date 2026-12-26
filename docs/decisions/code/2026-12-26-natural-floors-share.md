---
status: accepted
date: 2026-12-26
topic: 3D view
---
# Six natural floors share one ground shader

**Context.** Sand, earth, arena, quarry, bench and basin floors each compiled a program of their own, over 3,000 lines that differed by one to four. The ground is the costliest thing the opening compiles ([load-time thread](../../threads/load-time.md)).

**Decision.** `triplanar()` in `world/kit-render.ts` picks a natural floor's recipe by a uniform, `tpNature` (its place in `NATURES`, plus 1), not by different code. All six share one program that draws and bakes, and one short program that reads the ground cache.

**Why.** On the laptop, first loads of the opening with an empty shader cache, dev server: 110 and 104 s before (387 programs when ready), 89 and 97 s after (380). The loads vary by several seconds from one to the next, so read the seven programs as the sure gain and the seconds as rough. The baked ground is the same to the byte at 30 spots, five on each floor; giving a floor the wrong nature changed every one of those spots, so the comparison does see them.

**Rejected.** The meadow and the laid stones in the same program: their code differs in far more than a recipe.

**Consequences.** A new natural floor is a name in `NATURES` and a branch in `NATURE_GLSL`, not a program. Only sand reads the ground cache's wetness (`tpNature == 1`): the meadow writes 1 in that channel, and a tile's edge would blend it into the floor beside it as gloss.
