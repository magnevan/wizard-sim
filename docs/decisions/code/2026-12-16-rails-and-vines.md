---
status: accepted
date: 2026-12-16
topic: 3D view
---
# Ramp rails run on from the wall's pier; hanging vines hang clear from a root

**Context.** Magne, 2026-12-16: at L04 the wall-top balustrade and the ramp's balustrade met badly (different heights and angles, a gap, a stray end pier), and vines hanging off walls and cliffs clipped through the coping or lip and started from nothing. He asked that such flaws be fixed so they can't come back on future maps: by rule, or by an editor warning.

**Decision.**
- *Rails (solved by rule).* `kit-render.ts rampRail` runs for every ramp side that drops away. It finds the parapet chamfer that cuts the corner at the ramp's head and leaves it out, together with its newel. The wall's corner pier turns to the wall's bearing, and the ramp's balustrade runs from that pier. At the foot, the balustrade runs on to the wall pier that stands at the ramp's height, if there is one within 1.25 u. On an open side, the wall the chamfer leads to sets the rail's line, and the ramp's fill widens to meet it. The ramp keeps its own pier only at an end where no wall pier stands.
- *Rails (check).* `sceneFindings` reports `rail-end` for any rail end that finishes within 1 u of another rail without sharing its pier. The map editor shows these findings with the compile findings, and `kit-rails.test.ts` fails if any shipped kit scene has one.
- *Vines (solved by rule).* `hangVines` runs after the kit is built, on every `vine.*` piece, whether a dressing rule or a hand placed it. It reads the built walls and cliffs once: their triangles near any vine, binned in plan, each vine reading only its own wall's in its own frame (`vine-hang.ts rasterMax`, what a ray from in front would hit first). A rock model with thousands of small triangles is welded to a 0.15 m grain and binned once per geometry. `vine-hang.ts` then decides, as plain functions:
  - *Its bay along the section* (`hangPlan`). Where a pier, pilaster or buttress stands 0.2 m or more out of the face, the vine is grown again over the longest stretch between them. On a masonry wall this is measured against the wall's own face, and on a cliff against the deepest face along the section. Moved out past the cornice, strands over a pier would hang in front of it as a curtain, where before the pier hid them.
  - *How far the top band stands out* (coping, cornice, balustrade foot, cliff lip). The vine is moved out by that much and lifted to the top's height there, so it spills over the edge's front.
  - *Lower ledges.* Where lower rock stands out as far, the vine is shortened to hang above the ledge.
  - *Its root* (`rootPlan`). One clump of the same plant (flowering if the vine flowers) goes on the top behind the edge, at most 0.7 m wide and 0.25 m tall (the lead's limit is 0.8 x 0.4 m), scaled evenly as the game's batching keeps foliage. It sits in front of whatever stands up on the top, which is found by looking down onto it, so it never reaches into balusters or piers. A few clumps of each plant are grown per build and shared.
- *Vines left out (solved by rule, counted).* A section that is all pier (no bay of 0.25 m or more) gets no vine: before, the pier hid it. A vine that would have to hang more than 1.4 m out to clear the top is left out too: what stands that far out is a ramp or a ledge in front of the wall, not a coping, and a vine floating off its wall reads wrong. Neither is a mistake for the map maker to fix, so neither is a warning: the editor's problems list ends with a quiet count ("Vines left out: n over piers, m too far off their wall's top"), and the browser log has the same line (`[kit-vines]`). In the opening that is 104 over piers (58 on masonry, mostly the corner buttresses at chamfers) and 14 too far out, of 634.
- *Cost.* On the opening in headless Chrome, hangVines takes about 0.8 s (district 0.4 s, court 0.25 s, infirmary 0.2 s). About a third of that is growing the regrown vines and the clumps.

**Rejected.**
- *Lowering the ramp's coping to land on the wall rail's height:* with a thinner coping the paving showed through under it. The ramp's rail now lands about 0.11 m above the wall rail at the shared pier.
- *Measuring vine clearance over the whole drop:* cliff rock lower down stands out far. This removed 166 vines in the opening. Instead, clearance is measured in the top band only, and the vine is shortened above any lower ledge.
- *A heap of bushes per 1.3 m of vine, sized to reach from behind the edge:* at L04 they were a mass bigger than a wizard and poked through the balusters (lead's review, 2026-12-16).
- *Raycasting the built scene per vine:* 77,000 rays against the scene's merged meshes took 101.7 s on the opening, on every build (lead's review of PR 207).
- *Moving a vine over a pier to the nearest bay:* the bay beside it usually has its own vine already, so the two would hang as one curtain.
- *Moving the vines in the scenes:* that fixes one map, not the next one.

**Consequences.**
- `vine-hang.test.ts` checks the bay, offset, reach, ledge and root decisions on made-up walls, without models. Which shipped vines are left out needs the full build, so it is only counted (editor, browser log).
- The vine's own crown of leaves runs the length of its bay, so the root clump reads as part of it more than as a separate plant.
