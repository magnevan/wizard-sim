---
status: accepted
date: 2026-12-16
topic: 3D view
---
# Leaf shade follows a baked canopy, and upright faces in shade lose sky

**Context.** A rendering review of the opening against Codex repaints of our stills picked two changes for the morning mood. The first was leaf dapple in long diagonal streaks with a deep cool core and hot sun pools. The second was upright faces (walls, cliffs) that read darker when turned from the sun. The lead's look check then found that streaks inside the walled start court (S00) read as a lie, since no tree stands near. Streaks on paving were also too strong: they competed with the wizards' shadows and the ground warnings. Magne chose "lawns and near trees, a hint on roads". The physical material already uses all 16 texture units, so nothing could add a sampler. This builds on [the morning's leaf and contact shade](2026-12-16-morning-leaf-and-contact-shade.md).

**Decision.**

*The leaf shade's shape is mood data.* `Mood.dapple` gains six fields, packed into one vec4 uniform, `mdDapple`, plus a vec2, `mdDapPave`. A mood without them shades exactly as before:
- `streak`: how long the leaf clusters are drawn out along the sun.
- `width`: the clusters' size across.
- `cover`: how much more ground lies in patches.
- `pools`: how much brighter the sun is in the gaps between leaves inside a patch.
- `pave`: how deep the shade lies off the lawn (1 without: as deep as on the lawn, with the lawn's edge).
- `canopy`: whether the baked canopy below limits where it falls (everywhere without).

`core` deepens and cools the middle of the shade, and also takes some sky. Morning uses streak 3.5, width 1.8, cover 0.05, pools 1.8, core 1, pave 0.65 and canopy on. It also raises the shade's darkness, `k`, from 0.8 to 0.9. There are no new noise octaves.

*Sun pools.* A pool lights only the gaps between leaf clusters inside a patch: the patch amount times the share of the cluster pattern that is gap. An earlier form, patch × (1 − patch × leaf), also lifted the sun under full leaf at a patch's rim. A pool is held under 1.6 times the sun, so the brightest grass doesn't clip: at L04, 0.05% of the lawn patch reaches 250.

*The canopy bake.* `bakeContact` (lab/lamp-bake.ts) now writes a canopy amount into the height map's free b channel:
- It is high within about 7 u of a tree crown. That comes from a second, trees-only height pass: `bakeHeights` with `only`, given the kit's `setpiece.tree-*` pieces (`kit.canopies`; the planted groves are those).
- It is also high on open ground.
- It falls to zero where built height (2 to 4 u above the point) closes in. The test looks in eight directions at 3, 7, 12 and 18 u: a court is shut on most sides, and a point within 3 u of a wall is "under the wall".
- The dapple's patch is multiplied by the canopy, read about 4 u up the sun's ray, where the shading crown would stand.
- With no height map (a mood without contact shade), or without `canopy`, it sets no limit.
- The rings are coarse: a wall thinner than the gap between them could be missed. A street between buildings (the north road) shows no lobes or leaks: the road stays clear, and lawn streaks fade toward the walls.

*Lawns versus everything else.* The lawn's shader is the one that carries `GR_SHADOW`, and it is tagged `CL_LAWN`. Everything else takes:
- the shade at `pave` depth, with a cluster edge that softens as pave falls (fully soft at 0.67 and below);
- sun pools at pave².

Scaling the shade and the pools together cancelled out: at 0.5 the road showed no pattern at all.

*Upright faces.* Leaf cards (alpha-to-coverage materials, foliage.ts) are left out: their normals are rounded lobes, not faces, and the factor would dull the plants. A new field, `Mood.uprightShade` (uniform `mdUpright`, morning 0.42), applies to faces whose normal is far from up. Such a face loses that share of its sky light when it lies in cast shadow or faces away from the sun. A face the sun only grazes also loses that share of its sunlight. At L04 the bridge's south wall catches the low sun at a graze, so a shade-only factor barely moved its median (166 to 157 at 0.65). The pilasters and other faces turned to the sun keep their full light.

**Numbers.** L04 patches, P10/P50/P90, from the review's measure script:

| Patch | Main | After | Target |
|---|---|---|---|
| Lawn | 120/145/173 | 95/129/195 | ≤95, about 125, ≥195 |
| Wall | 116/161/193 | 91/135/177 | median 135–145 |
| Cliff | 91/136/171 | 70/121/172 | median 115–125 |

Measured at S00:
- The court's floor and its sunlit east wall are unchanged or brighter.
- The facade facing the camera drops from a median of 158 to 127 and stays warm, so the court gains contrast rather than going flat.

The frame cost against main's morning shading (canopy and upright factor off, main's dapple), by paired differences on mains power with nothing else running, three runs a spot, median: A10 +0.8 ms, L04 +0.6, L03 +0.0, S00 +0.1 (single runs from −2.6 to +2.1; the base frame drifted from 26 to 85 ms with the laptop's heat). The canopy costs one more bake pass at load and one texture read per fragment inside a patch.

**Rejected.**
- A separate canopy texture: no sampler is free.
- Tree positions as a uniform array: the opening has about a hundred crowns.
- Scaling the whole leaf term on paving: the shade and the pools cancelled.
- Darkening every upright face: walls facing the sun would lose the warm morning light.

**Consequences.**
- Leaf shade on open ground away from buildings stands for trees out of view. Groves planted along the walks get the full pattern near them whatever stands around.
- The canopy is as coarse as the height map (about 0.37 u a texel) and does not follow the sun's height: it is a mask, not a shadow.
