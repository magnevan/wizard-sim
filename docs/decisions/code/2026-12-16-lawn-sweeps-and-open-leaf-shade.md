---
status: accepted
date: 2026-12-16
topic: 3D view
---
# Calmer lawn sweeps, and leaf shade only where trees could cast it

**Context.** The map lead's look check of the opening's re-film found two kinds of stripe. At B-11 long dark shapes lay across the battery's walled court with no tree near. At A-08, A-09 and B-07 the open lawn carried strong parallel bars at one angle. The repaints of the same stills show soft round dapples with bright gaps near trees, and an evenly varied lawn elsewhere. This follows [the canopy bake](2026-12-16-leaf-shade-canopy-and-upright-faces.md).

**Decision.**
- *The court.* `bakeContact` (lab/lamp-bake.ts) looks for built height in eight directions out to 36 u (it stopped at 18 u, so the middle of a big court counted as open ground). A point shut on most sides gets no leaf shade.
- *Open ground gets a third.* The canopy is full within about 7 u of a tree crown, fading out to about 15 u, and 0.33 on open ground with no crown near. Under a wall it is zero, tree or not.
- *Away from trees the clusters vary.* Where the canopy is the open-ground third, each leaf cluster's length and width vary with a noise, so far crowns never print even bars.
- *Round dapples.* Morning's `dapple.streak` drops from 3.5 to 1.4 and `width` from 1.8 to 0.75: small round clusters rather than long diagonal bars.
- *The lawn's own sweeps were most of the bars.* With leaf shade off, B-07's stripes stayed. They were the lawn's painted sweeps (kit-ground.ts), 8 u by 1.6 u strokes along the wind at a 0.65 to 1.18 range. They are now about 5 u by 3 u, warped twice as hard, with a third noise, at a 0.76 to 1.12 range.

**Rejected.** Lowering leaf shade everywhere: near real trees the repaints want it full.

**Consequences.** The bake reads 32 more heights and 16 more crown samples per texel once at load. The leaf shade adds two noise reads in open-ground patches only.
