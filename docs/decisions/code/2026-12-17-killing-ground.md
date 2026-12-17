---
status: accepted
date: 2026-12-17
topic: Content pipeline
---
# The battery's killing ground: a trampled meadow with lanes worn by rule

**Context.** Behind the battery's north parapet, the killing ground (`t-field`) was flat untextured sand, and the treeline gaps (`t-gaps`) were red dirt. The map lead agreed the recipe: a trampled meadow, with lanes worn from the treeline gaps to the wall, and field stones.

**Decision.** In the battery scene, `t-field`, `t-gaps` and the treeline band `t-woods` are all `meadow`. A dress rule, `lanes`, wears the paths. For each marker with the given tag (`gap`: "a gap in the treeline, the enemies come out here"), it lays one `ground.wear` (the worn footpath the renderer paints into the ground, as the infirmary's hand-drawn ones). The path runs from the marker to the nearest point of ground at least 0.5 m higher (the wall), in a slow S (`wander`: one to one and a third bends, zero at the marker), its width wandering inside `w` (1.6 to 2.8 u) and tapering to a quarter over its last 30 %, so it fades out `stop` (1.2 u) short of the wall instead of ending square. The wear carries a width per point (`ws`, with a noise-ragged edge in `kit-ground.ts`) and `apron: [true, false]`, so only the gap end gets the trampled apron. The style `killing-ground` holds it. The field stones come with the worn ground: the meadow's bare patches and the wear show the ground shader's scattered pebbles. No separate piece was added.

**The treeline.** Two parts, both by rule:
- **Forest floor only under the crowns** (`compile.py`, `crown_disc`). A `woods` level compiles as `meadow`, except under the heart of the crowns of the trees standing on it (a ragged disc per tree, 0.55 of the reach `planting.py` `crown()` measures). At the full reach the crowns of a grove joined into one band of leaf litter that read as the old strip; at the heart, the meadow runs in between the trunks. A treeless band of woods can no longer read as a flat strip of leaf litter, on this map or any later one. In the opening, the only woods level is the wilds (`t-wilds`), which had no trees, so it turns meadow apart from the new treeline.
- **Trees by the planting recipe.** Stretch `s-btree` (battery sheet) plants birches and cherries along the field's band. Stretch `s-wilds` (district) plants a grove band on the wilds' edge north of the battery, which the field looks up to.

**Why.** The lanes follow the gameplay's own markers, so a battery on a future map gets its lanes from where its enemies come out, with nothing drawn by hand.

**Rejected.** Hand-drawn `wear` objects in the battery scene (the infirmary's way). Those wouldn't follow the gaps if they moved.

**Consequences.** It adds 3 `ground.wear` instances, 13 trees on the battery and 20 on the wilds' edge (in pairs, every 10 u). The opening's compile time is unchanged, and the ground is baked as before. Each grown tree is about 13 scene nodes. To pay for them, `kit-render.ts` now draws a dry floor as one mesh and one side, however many pieces it has (water keeps one per piece for its shore bake). Measured on the opening against main e1e5830: +9 scene nodes, 35 fewer meshes, +2 draw calls, +19k triangles. The rest of the wilds is open meadow with no trees: the far layer at the lookouts is still to come. `tools/kit/test_lanes.py`.
