---
status: accepted
date: 2026-12-17
topic: 3D view
---
# A ramp's open side meets its foot as one piece of masonry: a full-length plinth, the coping ending on a dressed block

**Context.** PR 250 round 3 ended a ramp's plinth where the sloped coping came down to it (`2026-12-17-kit-wall-plinths`). Past that end the coping and the side wall ran on down to the lawn, so at A-13 the angled coping looked as if it cut into the plinth, a dark void showed under the first sloped coping stones, the plinth ended in a sawn-off square end, and grass cards rooted under the plinth poked up through the stone (Magne, 2026-12-17). The A-13 repaint (`astra/2026-12-17b/A-13-paintover.jpg`) shows one continuous plinth with the balustrade ending on it.

**Decision.**
- *One masonry piece at the foot (solved by rule, `rampFoot` in `kit-render.ts`).* On a ramp's open side with its own end at the foot, the plinth runs level the side's whole length, and its toe end is chamfered (`RAMP_FOOT.chamfer`). The coping stops where its underside comes down to `WALL_PLINTH.under` over the plinth's top. It ends inside a dressed end block (`RAMP_FOOT`) that stands on the plinth, with the balustrade's last pier on the block. Past the block, the strip beside the paving is topped flush with the paving. Where the paving falls below the plinth's top, the plinth's inner face rises from it, so the plinth is the kerb of the ramp's last stretch.
- *Where the rail meets a wall's pier at the foot,* or the slope never comes down to the plinth, the coping runs the full length and the plinth ends under it, as before.
- *Grass keeps out of masonry the ground map doesn't know (solved by rule).* `buildKit` hands `WALL_FEET` to the ground (`setMasonryFeet`). `marginGrass` drops every card rooted in a plinth's foot or within `MASONRY_CLEAR` (0.2 u) of it.

**Trade-off.** With the coping 0.12 m clear of a 0.42 m plinth, the balustrade ends where the paving stands about 0.55 m over the lawn. At the default 1 in 10 grade, that leaves the last ~9 u of a ramp with the plinth as a kerb and no rail. A rail riding lower would have to pass through the plinth.

**Rejected.**
- *A stepped-down last stretch of plinth:* it read as a leftover stub (Astra's seam check).
- *A coping that rides level on the plinth's top past the block:* the rail on it would stand level while the paving falls away.

**Consequences.** `kit-wall-plinth.test.ts` now also checks the following. The plinth runs the full length. The coping is never within `under` of the plinth's top, which is the overlap check. The block reaches the plinth and stands inside its outer edge. The kerb face covers every stretch where the paving is below the plinth's top. The toe is chamfered. A rail ending on a wall's pier keeps the old rule. A grass card in or near a masonry foot is dropped.
