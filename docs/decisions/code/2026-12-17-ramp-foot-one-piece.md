---
status: accepted
date: 2026-12-17
topic: 3D view
---
# A ramp's open side ends in a pier: the plinth ends into it, a slender coping rides the slope down past it into a foot pier

**Context.** PR 250 round 3 ended a ramp's plinth where the sloped coping came down to it (`2026-12-17-kit-wall-plinths`). Past that end the coping and the side wall ran on down to the lawn, so at A-13 the angled coping looked as if it cut into the plinth, a dark void showed under the first sloped coping stones, the plinth ended in a sawn-off square end, and grass cards rooted under the plinth poked up through the stone (Magne, 2026-12-17). The A-13 repaint (`astra/2026-12-17b/A-13-paintover.jpg`) shows one continuous plinth with the balustrade ending on it.

**Decision.**
- *An end pier at the foot (solved by rule, `rampFoot` in `kit-render.ts`).* On a ramp's open side with its own end at the foot, the sloped coping stops where its underside comes down to `WALL_PLINTH.under` over the plinth's top. It ends inside a square end pier that stands on the ground. The pier's base is the plinth course wrapped round it, and its shaft is the dressed stone. The balustrade's last pier sits on top. The level plinth runs from the head and ends into the pier. Past the pier the side wall stands on the lawn with no plinth, its face the walls' masonry all the way down (one wall stone, no lighter band), under a slender coping (`RAMP_FOOT.copeW`, `copeH`, a 3 cm `lip`) that rides the slope on into a low foot pier on the lawn at the toe: a stepped base course of the walls' stone, a dressed shaft and cap (`footBlock`, `footH`, `cap`). Round 7, from the Astra target Magne picked (`walls/walls-b/r7/astra-foot-1.jpg`). This is how a builder ends a ramp, so nothing level runs on beside falling paving and nothing sloped runs through the plinth (Magne, 2026-12-17; Astra repaints `walls/walls-b/r5/astra-pier-*`).
- *Where the rail meets a wall's pier at the foot,* or the slope never comes down to the plinth, the coping runs the full length and the plinth ends under it, as before.
- *Grass keeps out of masonry the ground map doesn't know (solved by rule).* `buildKit` hands `WALL_FEET` to the ground (`setMasonryFeet`). `marginGrass` drops every card rooted in a plinth's foot or within `MASONRY_CLEAR` (0.2 u) of it.

**Trade-off.** The balustrade ends where the paving stands about 0.55 m over the lawn. At the default 1 in 10 grade, that leaves the last ~9 u of a ramp with only the low kerb and no rail. Magne agreed that ending the rail earlier makes sense.

**Rejected.**
- *A narrow kerb past the pier whose light outer face ran 0.3 m down the wall (round 6):* it read as a second, lighter stone on the wall near the base (Magne).
- *A stepped-down last stretch of plinth:* it read as a leftover stub (Astra's seam check).
- *A level plinth along the whole side, acting as the ramp's kerb past a dressed block (round 4):* a level course running on while the paving falls beside it is not how a builder would finish it (Magne).
- *A coping that rides level on the plinth's top past the block:* the rail on it would stand level while the paving falls away.

**Consequences.** `kit-wall-plinth.test.ts` checks the following. The coping is never within `under` of the plinth's top, which is the overlap check. No plinth or pier runs on past the pier. The pier stands on the ground, reaches over the coping's end and stands out past the plinth. The coping past the pier rides `copeH` over the paving into a foot pier that stands on the ground, and no dressed stone stands on the wall's face below it. A rail ending on a wall's pier keeps the old rule. A grass card in a masonry foot, or within `MASONRY_CLEAR` and half its width of one, is dropped.
