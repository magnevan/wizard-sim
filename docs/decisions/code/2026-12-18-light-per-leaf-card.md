---
status: accepted
date: 2026-12-18
topic: 3D view
---
# Leaf cards are lit at their corners, not at every pixel

**Context.** At the opening's walk point A-03 the plants took about 19 of the graphics card's 33 ms. The plant bench said 4.7 ms, because it never had the game's light. `cloudify` (lab/kit-ground.ts) adds clouds, leaf shade, contact shade and a 16-tap soft shadow to every lit material, and on the plants each of those ran for every pixel of every overlapping card. A shader without any of it saved most of that.

**Decision.** The cards' light is worked out in the vertex stage (lab/card-light.ts) and passed to the pixels, which only look up the sprite and the palette.
- A card already has one normal and one shadow lookup for its whole face, so its light barely changes across it.
- `cloudify` and `moodLit` put the same GLSL in that stage. The cloud block is one string (`CLOUD_LIGHT`) used by both, so plants and ground can't drift apart.
- It applies to every plant that uses the card material, in every room. The plants, their count and their shadows are as they were.

**Numbers** (Radeon 780M, 1920 x 1200, 4x MSAA, the graphics card's own timer, one frame a browser frame).

| | Whole frame before | after | Plants before | after |
|---|---|---|---|---|
| A-03 | 33 ms | 20.5 ms | 19 ms | 6 ms |
| S-06 | 33.5 ms | 21.5 ms | 18 ms | 6.5 ms |
| B-07 (few plants in view) | 16.3 ms | 15.3 ms | 3.9 ms | 3.5 ms |
| Bench, `--cluster a03` | | | 12.0 ms | 0.9 ms |

- "Plants" is the frame with them less the frame with them hidden. Runs where the laptop slowed down are left out.
- Of the 6 ms left at A-03, the edge grass is about 3.5. Giving every leaf one constant light saves nothing measurable more (0.4 ± 2.7 ms).
- Script time is unchanged: the plants take roughly 6 to 10 ms of it in both builds.
- Don't time a frame after reading the canvas back (`toDataURL`): here the frames after a still ran about 10 ms faster than in play.

**The look.** Night, spell light and wind match the per-pixel version. By day one thing differs close up: a sun fleck smaller than a card no longer cuts across it, so each large blossom, or each clump of leaves on a tree seen from above, is lighter or darker as a whole.

**Rejected.** Baking plants to sprites, the next step planned. It would save the cost of the leaves' pixels, which is now under 1 ms at A-03, and would cost motion, per-card light and memory. The rest of the plants' time is their shadows, the edge grass and submitting the draws.

**Consequences.** The light costs by card corner, so a much denser plant costs more in the vertex stage, and very large cards show their light as a gradient. The bench's `a03` cluster has the opening's light, so it can check this; its other clusters have the lab's plain light unless `?light=game`.
