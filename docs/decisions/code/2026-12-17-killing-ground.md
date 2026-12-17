---
status: accepted
date: 2026-12-17
topic: Content pipeline
---
# The battery's killing ground: a trampled meadow with lanes worn by rule

**Context.** Behind the battery's north parapet, the killing ground (`t-field`) was flat untextured sand, and the treeline gaps (`t-gaps`) were red dirt. The map lead agreed the recipe: a trampled meadow, with lanes worn from the treeline gaps to the wall, and field stones.

**Decision.** In the battery scene, `t-field` is `meadow` and `t-gaps` is `woods` (forest floor). A dress rule, `lanes`, wears the paths. For each marker with the given tag (`gap`: "a gap in the treeline, the enemies come out here"), it lays one `ground.wear` (the worn footpath the renderer paints into the ground, as the infirmary's hand-drawn ones). The path runs from the marker to the nearest point of ground at least 0.5 m higher (the wall), wandering a little from side to side (`wander`, damped). The style `killing-ground` holds it, 2.2 u wide. The field stones come with the worn ground: the meadow's bare patches and the wear show the ground shader's scattered pebbles. No separate piece was added.

**Why.** The lanes follow the gameplay's own markers, so a battery on a future map gets its lanes from where its enemies come out, with nothing drawn by hand.

**Rejected.** Hand-drawn `wear` objects in the battery scene (the infirmary's way). Those wouldn't follow the gaps if they moved.

**Consequences.** It adds 3 `ground.wear` instances. The opening's compile time is unchanged, and the ground is baked as before. The treeline strip round the field (`t-woods`, h 0) is still bare orange forest floor with no trees: a gap for its own recipe. `tools/kit/test_lanes.py`.
