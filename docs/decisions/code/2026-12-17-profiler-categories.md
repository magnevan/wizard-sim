---
status: accepted
date: 2026-12-17
topic: 3D view
---
# The profiler counts by category, and the kit batches keep categories apart

**Context.** Step 2 of the in-game profiler rework (design approved by the user on 2026-12-17): to judge whether a pass of dressing is worth its cost, the F7 panel has to say what is in the frame by kind of thing, not only map totals.

**Decision.**

- Every drawn thing has a category (`packages/client/src/census.ts`: foliage, buildings, walls & masonry, ground & paths, water & puddles, props & dressing, lamps & lights, glyphs & HUD, bodies, spell effects, other), set with `tag()` on the root group where it is built, and inherited by its children. The kit scene's pieces are tagged in one place by piece name (`pieceCategory`, `tagKit`), since kit-render builds about 6,000 of them through one loop; the kit's own meshes that aren't pieces (floor sides, masonry runs, water, kerbs, glyph paths, films) are tagged where `buildKit` adds them.
- `censusOf` (nodes walked, matrices updated) is the same code for the F7 Census tab and `scripts/frame-cost.mjs`, which reaches it through `View3D.census()`, so the game and CI agree. frame-cost `--check` fails when over 2% of the walked nodes are 'other', so an untagged builder is caught.
- Draws by category come from wrapping `renderer.renderBufferDirect`, which every pass draws through (the shadow map's too, with no scene: that is how 'in view' counts the colour pass only), and reading `renderer.info` round each call. The sums equal `renderer.info` exactly. The wrapper is installed only when the Census tab first asks, and counts one frame in each second; otherwise it passes the call on.
- **The kit batches no longer merge across categories** (the category joins the batch key in `view3d/kit-batch.ts`). Otherwise one merged mesh of stone could hold walls and paths, and neither the census nor step 3's hide switches could tell them apart. Cost, measured with frame-cost `--soft` before and after on every station: 0 to 17 more draw calls a spot (at most +4%), 26 to 71 more walked nodes (+0.4%), triangles unchanged. All within the budgets.

**Rejected.** Splitting a mixed batch's calls and triangles in proportion to its sources: approximate, and no use to hiding. Counting draws by a second render outside the frame: it would double one frame a second, a spike in the graph the panel draws.
