---
status: accepted
date: 2026-12-16
topic: 3D view
---
# The morning's leaf shade and contact shade live in the clouds' shader, fed by a height bake

**Context.** The map lead asked to push the morning mood toward the Codex repaints of our stills and make it the opening's default: a low warm sun, clearly cool shade, exposure down so pale stone isn't white, dappled tree shade across ground and walls alike, darker feet where things meet the ground, and turquoise glittering water. The game has no post-processing pass.

**Decision.**
- `lab/mood.ts`: the morning's sun comes low from the north-west, behind the view, so long shadows fall toward the camera and to the right, as in the repaints. It has a cool blue sky fill and exposure just under day's, and three new fields: `dapple` (leaf shade), `contact` (contact shade) and `water`, the water's shallow, deep and sky colours. A fourth, `lush` (kit-ground.ts `grLush`), makes the lawn greener and more saturated, leaving bare earth alone. The morning's water is turquoise; kit-water.ts shares those three colours between every water surface (`setWaterColours`), and the view sets them with the mood. `SCENE_MOOD` names a scene's own mood when `?mood=` names none: the opening is morning, and every other scene stays day.
- Leaf shade is added to `cloudify` (kit-ground.ts), which already darkens the sunlight of every lit world material for the clouds. The pattern is looked up where the sun's ray through a point meets y = 0, so a wall and the ground in front of it share one continuous shadow, stretched away from the low sun. The leaves fall in soft clusters drawn out a little along the sun, over about a third of the ground. Under them the sun is cut to a cool share (blue on the grass, lavender on stone) rather than taken away, so the shade stays luminous. It falls in patches about 26 u across, sways with the wind's clock, and takes direct light only.
- Contact shade reads a top-down height map of the scene. That map is baked once when the mood is set, by `bakeHeights`, which was split out of the lamps' bake (lab/lamp-bake.ts) and leaves the tree crowns out as before. Upward faces darken by how much of a ring round them (0.9 u and 2.2 u) stands above them. Upright faces darken toward their own foot, measured from the ground 0.7 u in front of them. It takes most of the sky light and some of the sun.
- See-through materials (the water) keep the clouds but take neither shade. Bodies, spells and ground warnings are outside the kit's root and take none.

**Why.** The clouds' hook already reaches every world material and only the world, so neither shade needs per-material work. The height map already existed for the lamps, so contact shade costs one bake and some texture reads. Strength uniforms of 0 skip both in every other mood.

**Rejected.** Screen-space ambient occlusion (SAO or GTAO): it needs a composer and a depth pass over the whole frame, it would darken wizards and spells too, and the machine budget is tight. Baking a gradient into each model's vertices: walls, kit pieces and fitted models are built in different ways, and the ground's existing contact map covers only props on the lawn.

**Consequences.** A height map can't see under an overhang: ground under a bridge deck or an arch reads as occluded, which mostly agrees with its shadow. The opening's map is at most 2048 texels on a side (about 0.37 u a texel), so contact shade is soft and can't draw a crisp line. Pieces that arrive after the bake (the battery's late art) are missing from it until the mood is set again.
