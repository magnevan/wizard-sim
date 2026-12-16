---
status: accepted
date: 2026-12-16
topic: 3D view
---
# Things meet the floor through a contact film, a lawn lap and moss at the foot

**Context.** Magne, 2026-12-16: "transitions between floor and structures (building, planter) look a bit unnatural". A planter, lamp, sundial or cart sat on the paving like a model set down on a table: a hard line, with nothing dark or green where it meets the ground. He also asked that fixes stop the same flaw coming back on future maps.

**Decision (solved by rule; nothing to place by hand).**
- *Film.* `kit-contact.ts` runs once when the kit is built, for every set piece, dressing piece or vignette that stands on its floor: up at most 0.1 m, not grown, not a decal or inlay (`kit-render.ts standsOnFloor`). It finds the thing's foot from the thing itself: the convex hull of everything solid in it (not foliage, not see-through) within 0.12 m of its lowest point. A piece found once is cached per model and scale, so every lamp in a scene costs one search. Round the foot it lays the steps' contact band (`kit-steps.ts contactBand`, now taking reach, darkness and tuck as options). The band reaches 0.22 m round a small thing and up to 0.55 m round a big one, at 0.55 darkness against the foot fading to none. Its colour drifts from brown grime to olive moss along the foot. All feet together are one unlit, see-through mesh, like the steps' film: polygon-offset toward the camera, never faded, never walked.
- *Lawn lap.* The same outline feeds the steps' foot tufts (`footTufts` → `setStepFeet`), so where a thing stands on lawn, the meadow's margin grass laps over its foot.
- *Buildings.* These keep their own contact shade (`building/contact.ts`, the darkened ground round the footprint) and the stone's darker foot (`pFoot`). The building wall and trim stone now also carry a little moss at the foot (`surface.ts wallStone` moss 0.3, `trimStone` 0.2; the masonry walls keep their own 1.0).
- *Cost.* Laid once at build: about 40 ms for 280 feet on the opening, and 38 ms on the court. Nothing runs per frame.

**Rejected.**
- *Running the film round buildings too.* A building's convex hull crosses its courtyards (the cloister garth), and buildings already have a footprint-true contact shade.
- *Baking the contact into the ground's height-map shade.* That shade only sees terrain and building footprints, not dressing, and would need a regen for every moved planter.
- *An editor warning instead.* No map maker choice makes this wrong. Every standing thing needs the same treatment, so the rule does it.
