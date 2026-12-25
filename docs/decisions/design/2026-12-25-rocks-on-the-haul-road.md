---
status: accepted
date: 2026-12-25
topic: The opening and the battery
---
# Snowy rocks shut the haul road, and nothing steams that can't melt

**Context.** A heap of ice shut the haul road by the harbor's icehouse. A cold player with Fire took it for something to melt and burned it for nine seconds: "The steam says yes, the ice says no" ([#853](https://github.com/magnevan/wizard-sim/issues/853), [second cold playtest of the whole opening](../../explorations/2026-12-25-cold-playtest-second-whole-opening.md)). The choices are the opening lead's and the builder's; the user can turn them round.

**Decision.** Rocks that came down the cliff lie there under their snow, the same rock as the shore round them. Whatever is cast at them does nothing, and nothing says otherwise: no steam under Fire, no drips once the store is calm. As the last goblin on the quay falls they stir, shake their snow off and roll into the sea one after another, in the same time as the ice took, and the thaw starts from there as before.

**Why.** Ice answers Fire everywhere else in the harbor, so ice that doesn't is a broken promise, and steam doubled it. Rock never made one.

**Trade-offs.** The user had asked for "a normal walking path" there and no lamp on a rockslide ([the fight comes back to the quay](2026-12-24-the-fight-comes-back-to-the-quay.md)). It still is one once the rocks are gone; for a while it looks shut by a rockfall.

**Rejected.** Ice that Fire does melt: the road would open before the lighthouse is mended. Only taking the steam away: it would still look like the bay's own ice.

**Record.** `ROCKS` in `client/src/view3d/harbor-rock.ts`, `BAY.road` in `sim/src/harbor.ts`. Changes one line each in [the lighthouse rock](2026-12-23-the-lighthouse-rock.md) and [the fight comes back to the quay](2026-12-24-the-fight-comes-back-to-the-quay.md).
