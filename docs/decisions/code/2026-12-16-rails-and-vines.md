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
- *Vines (solved by rule).* `hangVines` runs after the kit is built, on every `vine.*` piece, whether a dressing rule or a hand placed it. It measures how far the wall's top band (the coping, cornice, balustrade or cliff lip) stands out, by raycasting the built meshes. It then moves the vine out by that much. Where lower rock stands out further, it shortens the vine to hang above that ledge. Finally it puts root heaps (bush `grow`) on the top behind the edge, so a vine never starts from nothing.
- *Vines (check).* A vine that would have to stand out more than 1.4 m is removed and reported as `vine-clear`. The editor shows that finding. No shipped room has one.

**Rejected.**
- *Lowering the ramp's coping to land on the wall rail's height:* with a thinner coping the paving showed through under it. The ramp's rail now lands about 0.11 m above the wall rail at the shared pier.
- *Measuring vine clearance over the whole drop:* cliff rock lower down stands out far. This removed 166 vines in the opening. Instead, clearance is measured in the top band only, and the vine is shortened above any lower ledge.
- *Moving the vines in the scenes:* that fixes one map, not the next one.

**Consequences.**
- Vine findings need the full build with models, so they show in the editor and the browser log (`[kit] vine-clear`), not in a node test.
- Root heaps are plain ivy bushes. They stand partly through the balustrade, about 0.2 m onto the walkway.
