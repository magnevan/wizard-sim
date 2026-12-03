---
status: accepted
date: 2026-12-03
topic: 3D view
---
# The aiming previews are drawn in fine lines by their own kit, and their widths follow the camera

**Context.** The previews that show where a held cast will land (Place's disc and reticle, a turret's aim, a held burst's cone, line or ring, a ring or orbit, a wall to be, a glyph or lens) are stand-ins in `view3d/fx/standins.ts` (`previews()`). The user found them "very ugly and chunky": solid fills, outlines 0.08 to 0.12 u wide, a solid tether bar, and a 0.35 u reticle that `Batch.ring()` drew as a seven-sided polygon, because `ring()` cuts one segment per 0.35 u of arc.

**Decision.**
- `standins-batch.ts` gains a hairline kit: `arc()` (cut every 4 degrees and every 0.15 u, feathered edges), `dashArc()`, `line()` (feathered sides) and `dashLine()`. `ring()` and `circle()` stay as they were, so every effect that uses them looks the same.
- A preview line has three layers: a dark halo in the tint batch, a saturated core, and a pale hairline down the middle. Pale lines alone vanish on the court's bright stone (round 1 of this pass did that).
- The reticle is four arcs turning round a pip in the seat's team colour, breathing a little. The tether is a dashed line marching from caster to reticle. Footprints are a faint fill that gathers toward the rim, the rim, and a ring of dashes turning just outside it. Cones and lines get thin edges and a rim.
- Line widths, and the reticle's size, are screen measures: as drawn at a 12 u view, scaled up by the eye's distance up to 2.2 times (`NEAR_EYE`, from `camera3d.ts`'s `FOV` and `PITCH`). Footprint radii stay in world units, because they show what the spell will hit.

**Why.** A small round mark can't be drawn round by a primitive cut by arc length, and making `ring()` finer would have changed kept effects (and multiplied their triangles). Fixed world widths that are fine at the lab's 10 u view were one to two pixels wide at the game's 30 u view.

**Rejected.** Raising `ring()`'s tessellation for everyone. Pale (light-only) hairlines, which disappeared on the sand floor. A camera-facing (billboard) reticle: the previews lie on the floor and follow it.
