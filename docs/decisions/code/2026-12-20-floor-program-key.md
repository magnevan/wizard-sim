---
status: accepted
date: 2026-12-20
topic: 3D view
---
# A triplanar floor's program key leaves out its texture size

**Context.** The shader audit (`npm run audit:shaders`) of the court found 267 programs and 7.2 MB of fragment source. 37 are `MeshStandardMaterial` variants of about 107 KB each, and 27 distinct `customProgramCacheKey`s account for them. Ten floors with identical source (the plain triplanar floor, 102 KB) differed only by `tp<tile>` in the key, and `tile` is read as the `tpScale` uniform, never in the code.

**Decision.** `triplanar()` in `lab/kit-render.ts` keys its program by what changes the code (macro, stone, vary, earth top, natural, bake mode), not by `tile`. Floors of different texture sizes share one program and keep their own `tpScale`.

**Why.** The court has 7 fewer programs and 700 KB less fragment source (267 to 260; 7210 to 6512 KB). Each is a big program, compiled on every cold load. The floors, steps and cobbles still draw with their own textures (`shot:3d`, plaza). What is left, from the same audit: 30 standard-material variants at about 109 KB, 182 effect `ShaderMaterial` programs at about 8 KB (156 distinct sources, so mostly one per effect), and 24 programs no live material uses.
