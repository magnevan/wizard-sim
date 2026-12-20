---
status: accepted
date: 2026-12-20
topic: 3D view
---
# Program keys leave out what is only a uniform (a floor's texture size, a stone's rim)

**Context.** The shader audit (`npm run audit:shaders`) of the court found 267 programs and 7.2 MB of fragment source. 37 are `MeshStandardMaterial` variants of about 107 KB each, and 27 distinct `customProgramCacheKey`s account for them. Ten floors with identical source (the plain triplanar floor, 102 KB) differed only by `tp<tile>` in the key, and `tile` is read as the `tpScale` uniform, never in the code.

**Decision.** `triplanar()` in `lab/kit-render.ts` keys its program by what changes the code (macro, stone, vary, earth top, natural, bake mode), not by `tile`. Floors of different texture sizes share one program and keep their own `tpScale`. `stoneMaterial()` in `view3d/fx/rock-mesh.ts` does the same with `rim` (the `uRim` uniform): four identical 46 KB toon programs became one, and each stone keeps its own rim (0.5, 0.55, 0.6 read back per material).

**Why.** The court has 9 fewer programs and 790 KB less fragment source (267 to 258; 7210 to 6421 KB). Each is a big program, compiled on every cold load. The floors, steps and cobbles still draw with their own textures (`shot:3d`, plaza). The opening has 320 programs and 11.5 MB (64 standard-material variants at about 115 KB; 21 of them the triplanar floors, which differ by real code: stone style, bake mode, lawn variation, so merging them means turning the stone style into a uniform). What is left, from the same audit: 30 standard-material variants at about 109 KB, 182 effect `ShaderMaterial` programs at about 8 KB (156 distinct sources, so mostly one per effect), and 24 programs no live material uses.
