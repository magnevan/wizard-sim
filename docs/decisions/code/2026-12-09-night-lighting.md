---
status: accepted
date: 2026-12-09
topic: 3D view
---
# A scene's hour is a preset applied at load; at night the lamps are one baked map and day's shaders are untouched

**Context.** The user chose an hour per visit and a properly dark night lit by lamps, a carried light and the spells ([design record](../design/2026-12-09-time-of-day-per-visit.md)), built first in the infirmary, with frame time the constraint. A real point light costs every lit pixel (the spells share eight, `view3d/fx/lights.ts`), the laid stones' shader is at Direct3D's 16 texture units ([ground cache](2026-12-03-ground-cache.md)), and the plants ignored the light's level altogether (the foliage cards paint their own colour).

**Decision.**
- `lab/mood.ts`: `MOODS` (day, dusk, night) hold the sun or moon, the sky fill, exposure, clouds, the shadow map's cap, the lamps' strength and the carried light. `applyMood` sets the stage at a scene's load (`View3D.setMood`, from `?mood=`); the sun's direction comes from the mood each frame (`sunAt`).
- `lab/lamp-bake.ts`: at load the scene's height is drawn from straight above, then each texel's light from every lamp in reach is worked out by marching over those heights, into one half-float map (4 texels a u). Lit materials read it once (`moodLit`, added by `cloudify` and to the bodies' `litLook`): an upright face reads the ground 0.4 u in front of it. The lamps are the kit's lamp pieces (`KitScene.lamps`), lit from just over each piece so its own post never blocks it; trees are left out of the heights (`KitScene.canopies`, taken out of their batches for the pass), since a height map would shut out all light under a crown.
- The lamp map's sampler and code are compiled in only while a mood with lamps is set (`MOOD.local`, in each patched material's program key), and such a mood takes the environment map off the scene, which frees the sampler it uses. Day's programs are as they were, but for the plants.
- The foliage cards multiply their painted colour by the mood's light (`mdPlant`: sun and sky against day's) and add the lamp map and every point light, so spells now light plants by day as well.
- The carried light is one real point light a seat, in the scene only while the mood has one. Each lamp's head gets an additive glow sprite.
- The height pass projects in its own vertex shader, not through a camera, so the map can't come out mirrored against the lamps' positions.
- Knobs for judging, all live: `?mood=`, `?nightlevel=`, `?lamps=`, `?carry=`, `?moonshadow=0`.

**Why.** A fixed hour makes the lamps static, so their light and its shadows can be paid for once: 5 lamps or 60 cost the same per frame. Keeping day's shaders unchanged means the feature can't slow the game where it isn't used. Not measured on a graphics card (the container renders in software); nothing adds a pass, night drops the environment lookup and uses a 1024 shadow map, and adds up to four point lights.

**Rejected.** A real light per lamp (frame cost grows with every lamp, and no shadows without six more scene passes each); glows painted on the ground only (they light nothing standing on it, and don't stop at walls); baking in `tools/kit/bake.py` like the floors' heights (it would need the models' geometry in Python; the GPU pass at load is two draws); a shadow-casting torch (six scene passes a frame each); a soft disc in the shaders for the carried light instead of real lights (cheaper, kept as the fallback if four more lights show in the frame time).

**Consequences.** Bodies cast no shadow from lamp light, and a lamp can't be switched during a visit without a second map. A wall face has no facing of its own toward a lamp: it takes the ground's light before it. Anything under an overhang other than a tree (a tent, an arcade) is dark to lamps outside it. Changing between a mood with lamps and one without recompiles the lit materials, so it belongs at a load. New lamp pieces must match `LAMP` in `view3d/kit-scene.ts`. The scene's own glowing things (the well's crystal, the glyph lines) aren't light sources yet.

**Record.** [Exploration](../../explorations/2026-12-09-time-of-day.md) · [thread and checklist](../../threads/time-of-day.md).
