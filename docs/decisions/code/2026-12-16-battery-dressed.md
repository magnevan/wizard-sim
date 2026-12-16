---
status: accepted
date: 2026-12-16
topic: Content pipeline
---
# The battery dressed by the court's formal style; one vine per wall section across dressings

**Context.** The battery court (`tools/kit/scenes/battery.scene.json`) had no `dress` object, so no dressing rule reached it: its wall's piers stood bare, and its gates had no planters. The map lead asked for the dressing rule to apply there, and for what the rule lacks to be named rather than hand-placed.

**Decision.** The battery scene has one `dress` object with the court's style (`courtyard-formal`, seed 2). Compose gives it the battery's rect as its area. It lays cap lanterns and urns on the wall's piers, planters at the gates' heads and feet, benches along the parapets over a drop, and ivy and violet vines down the wall's faces: 136 pieces.

That showed a second problem. The opening's own `d-wall-foot` dressing also hangs vines on every long retaining wall, so two dressings hung vines on the same wall sections (36 of the battery's 76, and 20 on main elsewhere: the infirmary, the court, the coast). Compile now treats a section that another dress object already vined as taken: a later dressing's drape and grow rules skip it. Dress objects run in scene order, so the opening's wall foot keeps its vines and a place's style fills only the rest. `tools/kit/test_dress_overlap.py` checks it on a wall dressed three times. Because some sections are now skipped, the random sequence shifts for the dressings after them, so vines move a little at the court and the infirmary as well.

**What the rule lacks.** The battery's floor (`setts`) stays bare. The style's `along: road` lamp rule only follows `road` floors, and no rule dresses the margins of an open paved square: crates, barrels and racks against a wall's foot on the upper side, or planters along an open edge. That would be a new rule (for instance `along: inner-foot`), not a hand placement.

**Rejected.** A new battery style. The court's formal style already holds the rules a walled court needs, and a second copy would drift.

**Consequences.** The opening was recomposed and recompiled. Stills: `/mnt/project-files/old-models/battery-*`.
