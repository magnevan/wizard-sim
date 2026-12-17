---
status: accepted
date: 2026-12-17
topic: Visuals and deaths
---
# Procedural for shape and placement, painted textures for organic surfaces

**Decision (Magne, 2026-12-17).** Procedural code decides shape and placement: where pieces go, how they fit, how big they are. The look of organic material surfaces (rock, bark, moss, earth, grime) comes from painted textures, made by Astra to match the art already in the game, not from patterns computed in shaders.

**Why.** The first case was the cliff sides ([code record](../code/2026-12-17-cliff-side-relief.md)). Procedural strata and cracks on the flat faces between the painted rock columns read as masonry. Magne found the jump between them jarring and not organic, and asked whether an Astra-made texture and height map would do better. A shader pattern has no painter's hand, so beside painted models it looks like a different material however it is tuned. A painted tile, made from crops of the model, shares that hand.

**How it applies.**
- Give Astra the existing art as its style reference and ask openly for a material, as you would ask an artist. Ask for flat light (no baked shadows) and a seamless tile.
- Run `tools/kit/tile_check.py` on a tile before it goes in: it tests the seam, tests the repeat at game camera, and writes a sheet to look at.
- Relief comes from the painting's own height (in the texture's alpha, or a derived normal), not from procedural shapes.
- Procedural blending (tone drift, wear masks, where earth or moss sits) stays: it says *where*, and the painted texture says *what it looks like*.

**Trade-off.** Each material costs a texture's download and GPU memory, and its repeat can show over large areas. Shaders cost no memory and never repeat, but they don't look painted.
