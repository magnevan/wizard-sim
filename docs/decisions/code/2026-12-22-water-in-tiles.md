---
status: accepted
date: 2026-12-22
topic: 3D view
---
# Water is drawn a tile at a time, and falls only in view

**Context.** The opening drew about 314,000 triangles of water a frame wherever the party stood, in walled yards too ([#417](https://github.com/magnevan/wizard-sim/issues/417)). Two causes, about half each:
- The sea and the gorge's lower water are one floor the size of the map, so one mesh of 131,072 triangles whose bounds every view crosses.
- The two waterfalls' foam puffs, spray and mist move in their shaders, so they were marked never to be culled (some 170,000 triangles).

**Decision.**
- `kit-water.ts` cuts each body's grid into tiles of 32 x 32 cells, each a mesh with its own index over the grid's shared points. The points, the shader and the material are the same, so the picture is too, with no seams. three sorts see-through things by the centre of their bounding sphere, so every tile has the whole grid's centre (else a lamp's glow over water could be cut along a tile's edge), and is culled by its own box instead (`WaterTile`).
- Triangles wholly past the shore, which the shader always drops, are left out.
- A tile's bounds allow for the waves (`SWELL`, from the wave set's own heights). `kit-fall.ts` bounds its puffs, spray and mist by the box round everywhere the shader takes them. Change a shader's motion and its bounds change with it; `test/kit-fall.test.ts` holds the falls' to a copy of the motion.
- Each of these is drawn once wherever it is, in the first frames behind the loading screen, and culled from then on (`seen-once.ts`). Some shaders are only finished when drawn ([the warm-up stall](2026-12-20-warm-stall.md)), and the sea's points are uploaded then: left to first sight, that would stop the game on the way to the water.

**Cost.** Some 50 more scene nodes in the opening, of about 7,200. 32 cells is the compromise: at 16 the sea alone would be up to 256 nodes to walk each frame.

**Numbers** (opening, 11 spots, `frame-cost.mjs --soft`). Water triangles a frame: 314,000 to 336,000 before, 3,400 to 9,400 after. The whole frame: 7 to 20% fewer triangles. With the clock held, 26 views round both falls, the gorge and the coast (water in 22) are the same to the pixel drawn as tiles in view, as every tile, and as the old whole grid.
