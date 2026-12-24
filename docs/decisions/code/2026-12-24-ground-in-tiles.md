---
status: accepted
date: 2026-12-24
topic: 3D view
---
# A mesh that spans the map is drawn a tile at a time

**Context.** Every new stretch of ground made frames dearer everywhere ([#759](https://github.com/magnevan/wizard-sim/issues/759)), and the crop check's allowed gap was raised for five places in a row. The ground of a kit scene is a handful of meshes over the whole map, so any view crosses their bounds and draws them whole. Counted by mesh at the opening's start court (1.54M triangles a frame, 749k of them ground), the floors' tops were the small part: the kerbs were 422k (one mesh of 211k, drawn again for the shadow), the film under what stands on the ground 172k, the floors' tops about 40k and their sides about 35k.

**Decision.** `batchKit` cuts any mesh it draws that is wider than 128 u and has 512 triangles or more into tiles (`view3d/kit-tiles.ts`), floors included, which it used to leave alone. It is a rule on size, not a list of meshes, so the next map-wide mesh is covered too, if `batchKit` takes it: a see-through one not marked `anyOrder` (the glyph paths' one mesh, 176 triangles) is still drawn whole.
- A tile is an index of its own over the source's points, standing where the source stood, with the source's material: the same triangles at the same places, no seams, and no second copy of the points.
- Tiles are squares of 64 u, 128 u and so on. A triangle goes in the smallest no narrower than it, so a lawn's few long triangles don't widen the tiles of its many short ones. A tile with under 512 triangles joins the next size up.
- They go under the map squares `cull` leaves out (`code/2026-12-19-cull-map-squares`), in squares of their own size.
- A floor too small to cut is one tile, not merged with the small pieces: baked into world space, its shader's joints shift by a hair (up to 24 of 255 on a few pixels by the road).
- The floor itself is parked like any batched piece: hidden, and still what the cursor and the height rays meet. The lawn-only bake (`bakeContact`) shows it again with `cut`, as it does the walls.
- One tile of each source is drawn once wherever it is, behind the loading screen (`world/seen-once.ts`): that sends the shared points to the graphics card, tens of MB for the kerbs, which would stop the game at first sight.
- The film blends, so it is marked `anyOrder`: its overlaps are nearly one dark tone.

**Numbers** (`frame-cost.mjs --soft`, triangles a frame).

| Opening | Before | After |
|---|---|---|
| start court | 1,544,779 | 942,320 |
| main gate | 2,124,131 | 1,587,270 |
| guards' yard | 1,926,383 | 1,342,010 |
| road | 1,731,758 | 1,073,932 |
| battery | 1,446,193 | 1,039,133 |
| drill yard | 1,324,846 | 756,209 |
| gorge bridge | 1,625,943 | 996,697 |

The district's spots lose 4 to 59%. The crop check's triangle gap, what the start court pays for kerbs, film and pieces more than 200 u away, was 125k allowed in the opening and 25k in the district and now measures 308 and none. `--write` leaves 2,000 allowed, for the few wide triangles that far ground adds to the largest tiles. The crop keeps every floor whole on both sides, so it can't see a floor's own growth: each spot's ground budget holds that.

**Cost.** Up to 29 more draw calls a frame (13 on average in the opening) and about 100 more ground nodes to walk, so those budgets went up a little.

**The picture.** In one page with the clock held, the tiles and the pieces drawn whole give the same picture to the pixel at the ten spots tried (four in the opening, six in the district).

**Rejected.**
- *Tiles of 32 u*: about 4% fewer triangles, for up to 45 more draw calls.
- *Cutting the floors where they are built* (`kit-render.ts`), as the water is: the kerbs and the film, most of the cost, would each have needed the same again, and so would the next one.
- *Merging the tiles into world space*, as the small pieces are: a second copy of every point, and rounding that could move a floor against what lies on it.
