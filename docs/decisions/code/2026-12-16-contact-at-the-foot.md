---
status: accepted
date: 2026-12-16
topic: 3D view
---
# Things meet the floor through a contact film, a lawn lap and moss at the foot

**Context.** Magne, 2026-12-16: "transitions between floor and structures (building, planter) look a bit unnatural". A planter, lamp, sundial or cart sat on the paving like a model set down on a table: a hard line, with nothing dark or green where it meets the ground. He also asked that fixes stop the same flaw coming back on future maps.

**Decision (solved by rule; nothing to place by hand).**
- *Film.* `kit-contact.ts` runs once when the kit is built, for every set piece, dressing piece or vignette that stands on its floor: up at most 0.1 m, not a decal or inlay, and not a plant grown in the ground (`kit-render.ts standsOnFloor`). A plant grown in a box (bed, trough, a topiary's tub) does count: its foot is the box's. The foot is found from the thing itself: the convex hull of everything solid in it (not foliage, its shadow proxies or see-through parts) within 0.12 m of its lowest point. A piece found once is cached per model and scale, so every lamp in a scene costs one search. Round the foot go rings of film:
  - a dark core, tucked 0.03 m under the foot and 0.05 m out, never broken;
  - then out to 0.35 to 0.8 m by the thing's size, at 0.85 darkness against the foot.
  The outer reach wanders by plan noise (0.35 m blots) between about half and one and a half times, so the edge comes and goes rather than running as an even halo. It is grime, with olive moss in patches in the core ring (the joint at the foot). All feet together are one unlit, see-through mesh, like the steps' film: polygon-offset toward the camera, never faded, never walked. Round-1 numbers (0.55 dark, 0.22 to 0.55 m) did not read at game camera (the lead's review), so these are judged on game-camera walk-film stills, not lab shots.
- *Lawn lap.* The same outline feeds the steps' foot tufts (`footTufts` → `setStepFeet`). Round a thing's foot they are 1.35 times the steps' size, every 0.1 m, rooted closer in, with fewer gaps, so the straight base line of a planter breaks. Building walls get the same lap along their ground plan (`buildingTufts`, from the plan the shade's seam rings), with none rooted inside another piece of the building.
- *Buildings.* `building/contact.ts` keeps one shade picture per building:
  - an outer shade round the whole footprint, roofed walks and passages included, out to 0.8 m at 0.4 of full darkness, its edge broken by the same kind of noise. Each ring is the whole plan's union, so where two walls' bands meet in a narrow court they never add up. At 1.6 m and full strength (round 2), the shade swallowed the small start garth's sunlit middle (the lead's review).
  - a tight dark seam (0.12 m plus a blurred 0.25 m core) round only the parts whose walls stand on the ground (`groundSolids`: arcade piers and walls, a pierced volume less its passages' ways), and only outside the footprint. So no seam runs across an open arch or along a gate passage, and an arcade's piers leave no dark blots on the roofed walk behind them.
  - darkness at most 0.8 (at the seam), up from 0.62.
  The building wall and trim stone also carry moss at the foot (`surface.ts wallStone` moss 0.55, `trimStone` 0.4; the masonry walls keep their own 1.0).
- *Walked surfaces.* The film lies only round standing things, at their own floor, and the seam only along walls. Step treads, doorways and gate passages get none.
- *Cost.* Laid once at build: in the game, 56 ms on the opening for 290 feet and 11 buildings' walls. Nothing runs per frame.

**Rejected.**
- *Running the props' hull film round buildings too.* A building's convex hull crosses its courtyards (the cloister garth); buildings get the seam in their own footprint-true shade instead.
- *Seam and shade both from walkSolids.* The first try left dark blots round each arcade pier across the cloister walk; a roofed walk reads right evenly shaded.
- *Baking the contact into the ground's height-map shade.* That shade only sees terrain and building footprints, not dressing, and would need a regen for every moved planter.
- *An editor warning instead.* No map maker choice makes this wrong. Every standing thing needs the same treatment, so the rule does it.
