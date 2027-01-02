---
status: accepted
date: 2027-01-02
topic: 3D view
---
# A shade's arm and the dark footprints are drawn over the ground, from its depth

**Decision.** The tall shade's arm, the part of the ground it will sweep, and the footprints a follower walks in (`view3d/shade-ground.ts`) are one mesh each in the effects' scene. The darkening finds the ground from the scene's depth, and the arm is ray marched as the shades' bodies are.

**Why.** A flat mesh would sink into slopes and into thick grass, and a decal in each ground material would touch every material and compile them again. Read from the depth, the same quad lies on any ground.

**What the wizard sees comes from the sim alone.** The arm is where `armOf` says and the prints are where `footsteps` says, so nothing that can strike is drawn somewhere else. Only how an arm draws back in after its sweep is kept in the view.

**Per-instance values.** The three kinds of body are one instanced mesh. WebGL 2 promises 16 attributes and the mesh used them all, so size, how low it lies and the hat ride in the unused fourth parts of the bone attributes.

**Limits.** At most 6 arms and 160 prints are drawn at once. Nothing is drawn, and nothing costs, where there is no shade of these kinds.
