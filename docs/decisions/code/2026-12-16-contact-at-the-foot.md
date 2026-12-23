---
status: accepted
date: 2026-12-16
topic: 3D view
---
# Things meet the floor through a contact film, a lawn lap and moss at the foot

**Context.** Magne, 2026-12-16: "transitions between floor and structures (building, planter) look a bit unnatural". A planter, lamp, sundial or cart sat on the paving like a model set down on a table: a hard line, with nothing dark or green where it meets the ground. He also asked that fixes stop the same flaw coming back on future maps.

**Decision (solved by rule; nothing to place by hand).**
- *Film.* `kit-contact.ts` runs once when the kit is built, for every set piece, dressing piece or vignette that stands on its floor: up at most 0.1 m, not a decal or inlay, not a tree (grown or a model), and not a plant grown in the ground (`kit-render.ts standsOnFloor`). A plant grown in a box (bed, trough, a topiary's tub) does count: its foot is the box's.
  - *Where it meets the floor* (`contactOutlines`). Every triangle of its solid meshes (not foliage, its shadow proxies or see-through parts) is cut to its part below 0.12 m over the floor. The floor is the piece's origin, or its lowest point if that is higher: a piece sunk into the ground is cut at the floor, not at its buried base. The parts are marked on a 0.1 m grid, and each run of touching cells is outlined. So legs and posts are feet of their own: a cot stands on four, the infirmary tent shell on its posts and wall feet. A run that fills under 60% of its outline and is wider than 0.8 m (the line of a tent's or a pen's wall) is cut into 0.8 m squares first, so no outline closes across an opening. The first version took one convex hull per piece, which laid dark bands across the tents' open sides and dark rectangles under cots and stools (code review on PR 213).
  - *Points.* An outline drops the points that lie within 1 cm of the line past them before its sides are cut (2026-12-22): a round foot had more than the film shows. Whether a foot follows the model's own sides or the grid goes by the width of the parts that reach the floor, not of the whole thing, so spread arms over a small base leave its foot exact. Together they cost the opening about 4,100 fewer ground triangles at the start court.
  - *Cache.* Found once per model and scale, so every lamp in a scene costs one search.
  - *The film.* Laid at the floor's height, not the found foot. Round each foot go rings:
    - a dark core, tucked 0.03 m under the foot and 0.05 m out, never broken;
    - then out to about 0.17 m round a leg, up to 0.8 m round a big foot, at 0.85 darkness against the foot.
  - *Its edge.* The outer reach wanders by plan noise (0.35 m blots) between about half and one and a half times, so the edge comes and goes rather than running as an even halo. Outline sides are cut every 0.15 m so straight sides wander too.
  - *Colour.* Grime, with olive moss in patches in the core ring (the joint at the foot).
  - *The mesh.* All feet together are one unlit, see-through mesh: polygon-offset toward the camera, never faded, never walked. It draws before the glyph lines (renderOrder 0.5 against their 1), so their glow is never dimmed. Round-1 numbers (0.55 dark, 0.22 to 0.55 m) did not read at game camera (the lead's review), so these are judged on game-camera walk-film stills, not lab shots.
- *Lawn lap.* The same outline feeds the steps' foot tufts (`footTufts` → `setStepFeet`). Round a thing's foot they are 1.35 times the steps' size, every 0.1 m, rooted closer in, with fewer gaps, so the straight base line of a planter breaks. Building walls get the same lap along their ground plan (`buildingTufts`, from the plan the shade's seam rings), with none rooted inside another piece of the building.
- *Buildings.* `building/contact.ts` keeps one shade picture per building:
  - an outer shade round the whole footprint, roofed walks and passages included, out to 0.8 m at 0.4 of full darkness (a ramp of four blurred rings), its edge broken by the same kind of noise. Each ring is the whole plan's union, so where two walls' bands meet in a narrow court they never add up. At 1.6 m and full strength (round 2), the shade swallowed the small start garth's sunlit middle (the lead's review).
  - a tight dark seam (0.12 m plus a blurred 0.25 m core) round only the parts whose walls stand on the ground (`groundSolids`: arcade piers and walls, a pierced volume less its passages' ways), and only outside the footprint. So no seam runs across an open arch or along a gate passage, and an arcade's piers leave no dark blots on the roofed walk behind them.
  - darkness at most 0.8 (at the seam), up from 0.62.
  The building wall and trim stone also carry moss at the foot (`surface.ts wallStone` moss 0.55, `trimStone` 0.4; the masonry walls keep their own 1.0).
- *Walked surfaces.* The film lies only round standing things, at their own floor, and the seam only along walls. Step treads, doorways and gate passages get none.
- *Cost.* Laid once at build. In the game on the opening (headless Chrome, software GL): the film about 200 ms for 742 feet on 236 standing things (about 110 distinct models outlined), and the buildings' shade pictures about 170 ms for all buildings. Nothing runs per frame.

**Rejected.**
- *Running the props' hull film round buildings too.* A building's convex hull crosses its courtyards (the cloister garth); buildings get the seam in their own footprint-true shade instead.
- *Seam and shade both from walkSolids.* The first try left dark blots round each arcade pier across the cloister walk; a roofed walk reads right evenly shaded.
- *Baking the contact into the ground's height-map shade.* That shade only sees terrain and building footprints, not dressing, and would need a regen for every moved planter.
- *An editor warning instead.* No map maker choice makes this wrong. Every standing thing needs the same treatment, so the rule does it.
