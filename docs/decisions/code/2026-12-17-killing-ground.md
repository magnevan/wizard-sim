---
status: accepted
date: 2026-12-17
topic: Content pipeline
---
# The battery's killing ground: a trampled meadow with lanes worn by rule

**Context.** Behind the battery's north parapet, the killing ground (`t-field`) was flat untextured sand, and the treeline gaps (`t-gaps`) were red dirt. The map lead agreed the recipe: a trampled meadow, with lanes worn from the treeline gaps to the wall, and field stones.

**Decision.** In the battery scene, `t-field`, `t-gaps` and the treeline band `t-woods` are all `meadow`. A dress rule, `lanes`, wears the paths. For each marker with the given tag (`gap`: "a gap in the treeline, the enemies come out here"), it lays one `ground.wear` (the worn footpath the renderer paints into the ground, as the infirmary's hand-drawn ones). The path runs from the marker to the nearest point of ground at least 0.5 m higher (the wall), in a slow S (`wander`: one to one and a third bends, zero at the marker), its width wandering inside `w` (1.6 to 2.8 u) and tapering to a quarter over its last 30 %, so it fades out `stop` (1.2 u) short of the wall instead of ending square. The wear carries a width per point (`ws`, with a noise-ragged edge in `kit-ground.ts`) and `apron: [true, false]`, so only the gap end gets the trampled apron. The style `killing-ground` holds it. The field stones come with the worn ground: the meadow's bare patches and the wear show the ground shader's scattered pebbles. No separate piece was added.

**The treeline.** Two parts, both by rule:
- **Forest floor only under the crowns** (`compile.py`, `crown_disc`). A `woods` level compiles as `meadow`, except under the heart of the crowns of the trees standing on it: a ragged patch per tree, 0.45 to 0.8 of the reach `planting.py` `crown()` measures (seeded by the tree's spot), set a little off the trunk. Neighbouring patches are closed into one irregular patch, and one to three small bites of meadow per tree let the grass break in. Identical round discs read as a row of clean brown circles. At the full reach the crowns of a grove joined into one band of leaf litter that read as the old strip; at the heart, the meadow runs in between the trunks. A treeless band of woods can no longer read as a flat strip of leaf litter, on this map or any later one. In the opening, the only woods level is the wilds (`t-wilds`), which had no trees, so it turns meadow apart from the new treeline.
- **Trees by the planting recipe.** Stretch `s-wilds` (district) plants a grove band on the wilds' edge north of the battery, which the field looks up to. The battery's own band (`t-woods`) stays meadow with no trees: at 4 u wide, between the place's edge and the walked field, no trunk fits with the recipe's clearances, and trees on the field's edge would stand on walked ground.

**Barricades.** The lanes keep clear of the stakes (`clear: stakes`, `clear_piece`): each lane bends round a line of stake markers through its nearer end, so it never runs under the barricades the battery's view draws there.

**Dressing seeds.** Each dress object's random stream is split by where a rule works (a wall run, a section, a marker, a piece's own spot, keyed by the object's id and seed and the rule's index). Before, one stream ran through a whole object, so `wall-foot` dressing one more wall foot (the battery's, once its field was meadow) re-rolled 843 pieces across the map. Now that change moves only the 20 plants at the battery wall's foot. Switching to the split streams re-rolled the dressing once, everywhere, against main: court 259 pieces out and 275 in, infirmary 84/62, practice 31/29, district 605/625, opening 940/942 (vines and foot plants in new spots, same rules).

**Fade.** A dry floor's top is one mesh, but its sides stay one mesh per piece, each with its own tight box for the fade's rays. One merged side with a map-wide box doubled the side triangles each fade ray meets. On the opening, measured over 200 sample rays: 72.8k side triangles per ray on main, 72.9k now. Most of that is one large floor's side (46k triangles, a 257k u² box) that main already has.

**Why.** The lanes follow the gameplay's own markers, so a battery on a future map gets its lanes from where its enemies come out, with nothing drawn by hand.

**Rejected.** Hand-drawn `wear` objects in the battery scene (the infirmary's way). Those wouldn't follow the gaps if they moved.

**Consequences.** It adds 3 `ground.wear` instances and 20 trees on the wilds' edge (in pairs, every 10 u). The opening's compile time is unchanged, and the ground is baked as before. Each grown tree is about 13 scene nodes. To pay for them, `kit-render.ts` now draws a dry floor as one mesh and one side, however many pieces it has (water keeps one per piece for its shore bake). Measured on the opening against main e1e5830: 166 fewer scene nodes, 104 fewer meshes, +6 draw calls. The rest of the wilds is open meadow with no trees: the far layer at the lookouts is still to come. `tools/kit/test_lanes.py`.
