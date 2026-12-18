---
status: accepted
date: 2026-12-18
topic: 3D view
---
# Baked ground is drawn by a short shader, and the rest by the floor's own after it

**Context.** Timer queries put the paved and lawn floors at 5 to 19 ms of the opening's GPU frame (the laptop, 1920x1200, at about half its usual speed), though all of them read the ground cache ([ground cache](2026-12-03-ground-cache.md)). Stubbing one part of the shader at a time in one page showed why:
- The cache missed whole rows of tiles: 17% of the screen at S-02, 11% at B-07. `mod(tl, grBkN)` of an exact multiple can come out as the divisor itself (Direct3D multiplies by a rounded 1/13), a slot past the table.
- Ramps were never baked: a third of the screen at B-13.
- With no pixel missing the cache, the full shader standing behind the branch still cost a quarter to nearly half of the floor's time (S-02, B-07, A-20).
- The shade of trees out of view (`clDrift`) worked out 18 masses a pixel, about a quarter of the floor's time, on everything lit.

**Decision.**
- `grBkUv` works its slot out by hand, rounded from half a tile in. (S-02's main road went from 15.6 to 7.7 ms with this alone, in separate runs.)
- `splitBaked` (ground-cache.ts) draws a costly floor twice: the mesh in a short material that reads the cache and discards what it doesn't hold, then a child in the floor's own material. Its depth test is strictly less, so the ground already drawn is dropped before it is shaded. The short material is made first, because three sorts by material id. Only the child is on the bake's layer.
- Ramp slabs are split and baked too; `batchKit` keeps meshes on different layers apart. The aux picture's B says a laid stone lies there, so a flat stone on a ramp is lit as before.
- `clDrift` passes over cells and masses too far across the sun to reach the point. The masses it keeps are worked out as before.

Main against this change in separate runs on the slowed laptop, the ground's GPU time: S-02 19.7 to 8.5 ms, A-20 5.1 to 3.3, B-02 6.4 to 4.9, B-13 8.2 to 5.4. The whole frame went from 64 to 48 ms at S-02 and 2 to 4 ms down at A-20 and B-02; B-13's showed no change over the runs' noise. The picture changes only where ground that was drawn live is now baked (slightly softer fine lines, and grass cards there take their root colour from the bake, as elsewhere).

**Consequences.** Each costly floor is one more draw call. A floor mesh's `material` is the short one; its own is on the child `ground-unbaked`.
