---
status: accepted
date: 2026-12-21
topic: 3D view
---
# Dressed stone hashes a quantised face origin, never a raw varying

**Context.** Close up, dressed-stone trim (plinth steps, copings, buttresses; `blocks.each`) showed fine horizontal streaks on lit faces (#285). Debugging a render of walk B showed the tone and paint shift of each block, `pHash(pId)`, changed on every pixel row. The block id was `floor(tx) + vLay.x * 3.7, row + vLay.z * 5.3`, and `vLay` is a varying carrying the face's start in metres (hundreds of metres into the world). A varying is interpolated, so it is a hair different at each pixel (about 3e-5 at that size); the hash multiplies that by 127 and 43758, so the hair becomes a different random tone per pixel row.

**Decision.** `pJoint` in `game/packages/client/src/world/building/surface.ts` quantises the face start to 1/16 m steps (offset 0.37, so no grid coordinate sits on a step edge) and wraps it small before it joins the id. The id is then the same exact number on every pixel of a block.

**Why.** It keeps what the offset was for (neighbouring faces get unlike tones) and fixes every building's trim by rule. Checked on a close-up and on the game camera at walk B (331, 21), before and after.

**Rejected.** Dropping `vLay.z` from the id: cleans a coping's strips but not the steps. Turning off parallax, the arris rounding, per-block shift or the mottle lookups: none was the cause. Fixed LOD on the mottle and moss lookups: not the cause either.

**Consequences.** Never hash a raw varying or a large coordinate; quantise it first. Program cache key bumped to `building-surface-19`.

**Record.** Issue #285.
