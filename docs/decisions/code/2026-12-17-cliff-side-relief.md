---
status: accepted
date: 2026-12-17
topic: 3D view
---
# A cliff's bare side carries strata and joints, and the rock run's ledges are lit and mossed, in the shader

**Context.** The wall-foot audit (item C) and the lead's review of the cliff backing: where the rock run (Meshy `cliff-run`) leaves a gap between its columns, the floor's side shows as one flat plane of rock tile (A-12, B-05, L04, A10 on the walked route). A look target from Astra (B-05 repainted) reads the cliff as big sandstone blocks stepping back in ledges, warm lit tops, moss on the ledges.

**Decision (solved by rule; nothing to place).**
- *Side relief* (`kit-render.ts` `SIDE_RELIEF`, `sideRelief()`). Every floor side's material (`SIDE_TEX`) gets, on upright faces and under the lawn's earth top: beds about 1.15 u thick, warped and dipping along the face (mapped by distance along the face and height, like `LIP_EARTH`), each bed its own tone with a dark bedding seam at its foot, an undercut above the seam and a lit ledge on its top; upright joints that lean a little either way, staggered bed to bed like the run's columns, some part-way up the bed; some blocks set back darker and cooler, plus a broad soft recess. The seams and joints bend the shading normal, so the scene's sun lights the ledges and shades the undercuts.
- *The run's ledges* (`CLIFF_LEDGE`, `cliffLedges()`). The run's own material, by each facet's world facing: tops warmer, with moss in broad world-mapped patches (copies agree where they meet), undercuts cooler and darker.
- Both are one program change each on materials that already exist: 0 added meshes, nodes or draw calls. `?relief=0` turns both off for before/after stills.

**Rejected.**
- *A second row of rock copies, or bigger copies, to cover the gaps.* Meshes and triangles on every cliff; the gaps are small enough that relief on the side reads as more rock.
- *Normal-mapped side texture.* Needs a new texture and sampler, and a tiled map would not follow the face's own run as the procedural beds do.

**Not reached by shader.** The target's big faceted blocks stepping back in ledges are the run model's shape; that needs geometry (a new stepped-ledge cliff model, or a second, wider-scaled family), proposed to the lead separately.
