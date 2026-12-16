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
- *Vines (solved by rule).* `hangVines` runs after the kit is built, on every `vine.*` piece, whether a dressing rule or a hand placed it. It raycasts the built meshes to find:
  - *Its bay along the section.* Where a pier, pilaster or buttress stands out of the face (on a masonry wall, measured against the wall's own face), the vine is grown again over the longest stretch between them. A section that is all pier gets no vine. Before, such strands hid behind the pier; moved out past the cornice they would hang in front of it as a curtain.
  - *How far the top band stands out* (coping, cornice, balustrade foot, cliff lip). The vine is moved out by that much and lifted to the top's height there, so it spills over the edge's front.
  - *Lower ledges.* Where lower rock stands out further, the vine is shortened to hang above the ledge.
  - *Its root.* One clump of the same plant (flowering if the vine flowers) goes on the top behind the edge, 0.7 m wide and 0.25 m tall (the lead's limit is 0.8 x 0.4 m). It sits in front of whatever stands up on the top, which is found by looking down onto it (`rootRoom`), so it never reaches into balusters or piers.
- *Vines (check).* A vine that would have to stand out more than 1.4 m is removed and reported as `vine-clear`. The editor shows that finding. No shipped room has one.

**Rejected.**
- *Lowering the ramp's coping to land on the wall rail's height:* with a thinner coping the paving showed through under it. The ramp's rail now lands about 0.11 m above the wall rail at the shared pier.
- *Measuring vine clearance over the whole drop:* cliff rock lower down stands out far. This removed 166 vines in the opening. Instead, clearance is measured in the top band only, and the vine is shortened above any lower ledge.
- *A heap of bushes per 1.3 m of vine, sized to reach from behind the edge:* at L04 they were a mass bigger than a wizard and poked through the balusters (lead's review, 2026-12-16).
- *Moving the vines in the scenes:* that fixes one map, not the next one.

**Consequences.**
- Vine findings need the full build with models, so they show in the editor and the browser log (`[kit] vine-clear`), not in a node test.
- The vine's own crown of leaves runs the length of its bay, so the root clump reads as part of it more than as a separate plant.
