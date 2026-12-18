---
status: accepted
date: 2026-12-18
topic: 3D view
---
# Leaf cards are lit at their corners, not at every pixel

**Context.** At the opening's walk point A-03 the plants took about 24 of the frame's 45 ms. The plant bench said 4.7 ms, because it never had the game's light. `cloudify` (lab/kit-ground.ts) adds clouds, leaf shade, contact shade and a 16-tap soft shadow to every lit material, and on the plants each of those ran for every pixel of every overlapping card. A shader without any of it saved 16 ms.

**Decision.** The cards' light is worked out in the vertex stage (lab/card-light.ts) and passed to the pixels, which only look up the sprite and the palette.
- A card already has one normal and one shadow lookup for its whole face, so its light barely changes across it.
- `cloudify` and `moodLit` put the same GLSL in that stage. The cloud block is one string (`CLOUD_LIGHT`) used by both, so plants and ground can't drift apart.
- It applies to every plant that uses the card material, in every room. The plants, their count and their shadows are as they were.

**Numbers** (Radeon 780M, 1920 x 1200, 4x MSAA).
- In the game, whole frame, median: A-03 from 45 to 30 ms, S-06 from 45 to 31 ms. B-19's best frames went from 41 to 26 ms (its medians are unreliable: the laptop slowed down there under both builds). B-07, where few plants are in view, shows no clear gain: 32 ms before, 33 after.
- On the bench, `--cluster a03`, plants on against off, GPU: 12.0 to 0.9 ms.
- The plants' own share in the game, measured by hiding them, varies too much between runs to judge by. At A-03 it was 23 to 25 ms before and 7 to 15 after; at S-06 21 to 22 before and 10 to 20 after.

**The look.** Night, spell light and wind match the per-pixel version. By day one thing differs close up: a sun fleck smaller than a card no longer cuts across it, so each large blossom, or each clump of leaves on a tree seen from above, is lighter or darker as a whole.

**Rejected.** Baking plants to sprites, the next step planned. It would save the cost of the leaves' pixels, which is now under 1 ms at A-03, and would cost motion, per-card light and memory. The rest of the plants' time is their shadows, the edge grass and submitting the draws.

**Consequences.** The light costs by card corner, so a much denser plant costs more in the vertex stage, and very large cards show their light as a gradient. The bench's `a03` cluster has the opening's light, so it can check this; its other clusters have the lab's plain light unless `?light=game`.
