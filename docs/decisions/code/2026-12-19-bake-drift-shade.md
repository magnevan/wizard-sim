---
status: accepted
date: 2026-12-19
topic: 3D view
---
# The shade of trees out of view is worked out once a scene

**Context.** The drift shade (`clDrift`, [record](2026-12-17-raking-drift-shade.md)) was worked out on every lit pixel every frame: up to 18 masses in 9 cells, and two noises for their edges. With it stubbed out, the opening's frame at A-03 took 1.7 ± 0.4 ms less on the GPU (Radeon 780M laptop, 1920x1200). It depends only on the sun's direction and the leaf size, which a scene's mood sets at load, and nothing in it is finer than a few u.

**Decision.** `bakeContact` (lamp-bake.ts) draws it into half as many rows again below the contact map, over the map's box and 64 u more on every side, because it is looked up where the sun's ray meets y = 0. `leafShade` reads it there in one lookup (`clDriftAt`). The two share one picture because the laid stones' shader is at its 16 texture units; a read of either is kept half a row off the other. The leaf clusters, which sway, are still worked out live, and so is the drift where a scene has no contact map.

It is baked along the mood's own sun (`sunAt`). The light itself still points the way it did before the load when the bake runs, and only moves with the first frame.

**Numbers.** Baked and live in turn in one page, 24 pairs, GPU time a frame: A-03 18.3 to 17.4 ms (saves 0.8 ± 0.8), S-06 20.2 to 18.4 ms (1.6 ± 0.9). The pictures differ by at most 6 levels of 255 at A-03 and 15 at S-06, with 0.4% and 0.8% of pixels off by more than 2. The picture takes up to about 11 MB more.

**Rejected.** Skipping the fine leaf layer where it can't show: the same picture, but no time saved.
