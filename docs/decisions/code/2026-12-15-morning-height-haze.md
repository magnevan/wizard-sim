---
status: accepted
date: 2026-12-15
topic: 3D view
---
# The morning's haze is height fog below the party, in three.js's fog chunks

**Context.** The lead asked for a "morning" mood over the whole opening: a low warm sun from the east, a cool fill, and haze that thickens with depth below the camera, so gorge floors, cliff feet and the far sea fade toward a pale blue and height reads at our steep camera. Spells, enemies and ground warnings must keep full contrast. Day, dusk and night stay as they are.

**Decision.**
- `lab/mood.ts` replaces three.js's four fog shader chunks (`fog_pars_vertex`, `fog_vertex`, `fog_pars_fragment`, `fog_fragment`) with a height fog, the first time a mood with `haze` is applied (`installHaze`). The fog's amount depends on a fragment's world height below `fog.near` down to `fog.far`, eased, and capped at the mood's `haze.max`. The scene has a `THREE.Fog` only while such a mood is set, so every other mood compiles without fog and is unchanged.
- Each frame in a hazy mood, `hazeAt` sets `near` and `far` from the lowest wizard's ground (all wizards, not only local ones) (`haze.top` and `haze.depth` metres below it), so the haze follows the party down the ramps instead of sitting at a fixed sea level.
- Only the kit's world takes it. Every 15 frames `hazeAt` sweeps what stands outside the kit's root (bodies, spells, HUD and ground marks) and turns `fog` off on materials it hasn't seen (a WeakSet), so nothing the fight reads fades, however far below the party it stands.
- The water's glitter reads the sun's direction from a shared uniform (`MOOD_U.mdSun`; `w` is the mood's `glitter`), so it costs nothing in other moods.

**Why.** Using three.js's own fog path gives every built-in and kit material the haze with no per-material changes, and the `USE_FOG` define keeps the cost at zero when the scene has no fog. Distance fog would fade the far side of the screen evenly. At our steep camera, depth is height, so the fog has to measure height.

**Rejected.** A post-process pass reading depth: it would need a depth target and would haze spells and wizards too, unless they were drawn after it. Per-zone haze heights: the lead asked for one mood across the world first.

**Consequences.** `haze.max` is baked into the chunk when it is installed, so changing it needs a reload. A material created with `fog: true` outside the world can show a little haze for up to 15 frames, and recompiles once when it is turned off (only in this mood). Hooking every add to the scene would catch it at once, but it would touch every module that adds things. Any later mood with `haze` shares the same chunks.
