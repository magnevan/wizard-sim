---
status: accepted
date: 2026-12-17
topic: 3D view
---
# A cliff's bare side wears a painted cliff tile with its height in the alpha, and the rock run's ledges are lit

**Context.** The wall-foot audit (item C) and the lead's review of the cliff backing: where the rock run (Meshy `cliff-run`) leaves a gap between its columns, the floor's side shows as a flat plane of the generic rock tile, toned toward the run (A-12, B-05, L04, A10 on the walked route). It reads as a different, muddier rock.

**Decision.** Following the design call [painted textures for organic surfaces](../design/2026-12-17-painted-organic-surfaces.md):
- *A painted cliff tile* (`content/generated/textures/cliff-rock.png`, `CLIFF_ROCK`). Astra painted a seamless sandstone tile from crops of the rock run at game camera (source in `textures/src/cliff-rock-albedo.png`; three takes, the fractured, irregular one kept). Every floor side (`SIDE_TEX`) draws it triplanar, 12 u a tile (8 u read too finely broken beside the columns, Astra second eye), lifted ×1.14 since a side stands in the run's shade, with no `SIDE_TONE` (it is painted in the run's hue). The lawn's earth top over it is unchanged.
- *Height in the alpha, bent by its screen-space slope* (`cliffBump`). `tools/kit/tile_check.py --height-alpha` writes the painting's own light, softened and held to 0.35 to 1, into the alpha. The shader takes the slope of that value across the screen (`dFdx`/`dFdy`) and bends the normal by three's bump-map step, so ledges catch the sun. It needs no second texture and no extra sample.
- *The run's ledges* (`CLIFF_LEDGE`, `cliffLedges()`). The run's own material, by each facet's world facing: tops warmer, undercuts cooler and darker.
- *A tile check before a texture goes in* (`tools/kit/tile_check.py`): a half-offset seam test, a broad-blotch test at game-camera scale, a sheet to look at, and `--heal` to soften a painted tile's wrap line. Astra's tile met at its wrap in a line 2.3 times its usual pixel step, and `--heal` brings it to 0.46 times.
- `?relief=0` draws the old rock tile and plain ledges, for before/after stills.
- *Cost.* 0 added meshes, nodes or draw calls. One added texture: a 1.6 MB PNG download, and about 5.6 MB of GPU memory at 1024² RGBA with mips. The generic rock tile stays, because field stone uses it. Each side fragment does the same three triplanar samples as before, plus a few derivative operations.

**Rejected.**
- *Procedural strata and joints in the shader* (round 1 of this PR). They read as coursed masonry and staggered bricks beside the painted columns, the lead said, and Magne found the jump between them jarring and not organic. However they are tuned, math-made shapes don't share the model's painted hand.
- *The run's own texture triplanar on the sides.* It is a UV atlas, not a tile, so its islands would show.
- *A separate normal map.* It costs a second texture and sampler for a gain the alpha-height bump already gives at game camera.
- *KTX2/Basis compression.* The project has no KTX2 loader or encoder; adding one is its own task for every texture, not this one (issue #260).
- *A second row of rock copies to cover the gaps.* It adds meshes and triangles on every cliff. (The hard line where a side meets a column is still open: issue #261.)
- *Reshaping the cliff into big stepped blocks* (an Astra repaint of B-05 read it so). Magne called it a sidegrade, a big rework that isn't needed (2026-12-17), so the form stays as it is.
- *Moss patches on the run's ledge tops.* At game camera they read as smears (lead).
