---
status: accepted
date: 2026-12-06
topic: 3D view
---
# A building's walls can wear panels cut from a generated building

Context: on [the modular buildings thread](../../threads/modular-buildings.md) the user put the card-built buildings at "maybe a 4" against the concept paintings ("its not lighting, its the details", texture glitches, flatness), and a whole building generated as one model came out far closer to its painting. Cutting that model into whole cross-sections gave pieces that only join in their original order and fix the building's depth and height. The user asked for the problem to be solved properly: a presentable kit.

Decided (`tools/kit/cut_set.py`, `tools/kit/wk_pieces.py`, `skinStorey` in `game/packages/client/src/lab/kit-render.ts`):

- The unit is a facade panel: one storey of one bay, a slab of the generated building's own wall about 1.5 u thick with its real mouldings, reveals, doors and lamps. `wk_pieces.py` lists each as a rectangle read off a 40 px/u elevation of one side of the fitted model. `cut_set.py` turns that side to the front, clips the rectangle, finds the wall's plane (where most outward-facing area lies) and clips a set distance in front of and behind it, so every panel comes out with its wall plane at depth 0 and its own width and height in glTF extras.
- All panels stay in one GLB (`wk-set.glb`) and share the model's one texture. The renderer registers each child of a `*-set.glb` by name.
- A scene names a skin (`skin: 'wk'`). The building tool is unchanged: parts, storeys, bays and roofs are worked out as before, and `madeStorey` hands each storey of each bay to `skinStorey`, which picks panels by the storey's kind and the bay's ground choice. An opening's panel keeps within 15% of its own width and plain panels fill the rest; window panels repeat across a wide bay; a storey taller than 5.6 m gets a second row of plain wall.
- The half cells at corners use a one-cell strip of the same cut wall, so corners match the panels beside them.
- What stays procedural: roofs and the skylight, a thin stone course under each storey's top (it covers the panels' cut top edges), a stone core behind the slabs, the arcade's walk and painted back wall, and the painted room behind gallery glass.
- The gable end, chimney and bell cote are cut the same way and replace the kit's own on a skinned building. The gable piece loses its own slates in the cut: two roofs in the same place fought.

Rejected:

- Whole cross-section pieces (the first cut): they join only in order and cannot make another depth, a corner or another storey count.
- A tiling stone texture baked from the model for the procedural parts: it came out blurred. The cut pieces are tinted warm instead to sit beside the kit's honey stone.
- A separate cut lamp: the bracket did not come away cleanly from the pier. The workshop-doors panel keeps its two lamps.
- Stretching an opening's panel to its bay (up to 30% at first): doors visibly smeared.

What it costs: the set is 17.8 MB and about 65,000 triangles for one building's worth of panels; the stone course and core are the kit's stone, not the model's; panels repeat exactly (every gallery bay has the same medallion); the generated model's soft glazing and wobbling edges come along; each new source building needs its rectangles read off by hand.
