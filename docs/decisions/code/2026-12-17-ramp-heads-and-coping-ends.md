---
status: accepted
date: 2026-12-17
topic: 3D view
---
# Ramp heads: walls end on the head's line, the slab meets the landing; a bridge's tail is drawn as the bridge

**Context.** The wall-foot audit of 2026-12-17 (`/mnt/project-files/walls/foot-audit/`, items 3 and 4) found two flaws. First, a coping's end hung out past its support. At the A-12 and B-06 ramp landings a slab of masonry stood out onto the paving, and at the A-10 bridge's east end a slab hung out over the lawn and rock. Second, a thin dark seam ran across the paving where each ramp's top met its landing. Magne's standing rule is that a flaw like this is fixed so it can't come back on later maps: by a rule, or by an editor warning.

**Decision.**
- *A wall ending at a ramp's head is cut on the head's line (solved by rule).* At a ramp's head the traced floor has a short parapet chamfer. Where the ramp hugs a wall, rampRail leaves the chamfer out. Where the ramp runs down the wall's face (a `rise` side), the chamfer is masonry, and its run's end used to be mitred square to the chamfer. That put its face corner and cornice about 0.5 u out over the ramp's paving. `findRampHugs` now records each head corner that a wall ends on (`HEAD_ENDS`, from `headCut`). `kit-masonry.ts runVolume` cuts that end along the ramp's way, after pulling it back `MASON.endClear` (0.3 m) so the courses' wrap round the end stays off the paving too. Where the cut leaves the wall's top short of the head, the ramp's `rise` side gets a strip top drawn into its existing wall mesh.
- *The ramp's slab meets its landing (solved by rule).* The slab is a tilted box. The ends of its top lie `thick/2 · sin(tilt)` further down the ramp than its middle line, so with the box centred on the ramp's middle, a gap of about 0.04 u opened at the head and at the foot. Through that gap the landing floor's rock-toned side showed as a dark line. `rampSlab(L, drop, thick)` places the box so that its top's ends sit exactly on the head (at the landing's height) and on the foot.
- *A bridge's tail is drawn as the bridge (solved by rule).* At the opening bridge's east end, the bridge parapet turns onto the bank through a 1.4 u chamfer that ends at a newel. The chamfer is plain (not `bridge`), so it was built as a lone masonry run 11 u tall, standing `MASON.front` proud of the bridge's face, and its cap and cornice hung out past the bridge over the lawn. `bridgeTails` finds every plain stretch that carries a bridge's face on to its run's open end, at most `TAIL_MAX` (2.5 u) long. These stretches are drawn as the bridge is: the coping alone, flush with the bridge's. A wall that runs on from a bridge along its bank is longer than that, and stays masonry.
- *Check.* `sceneFindings` reports `coping-end` for any masonry run's open end that lies on a ramp's paving and isn't cut by the head rule. The map editor lists it with the other findings, and `kit-rails.test.ts` fails if any shipped kit scene has one. Stubbing the head rule makes the test fail: the opening, the district and patch-ramp each get two findings.
- *Cost.* No added meshes, nodes or draw calls: the cut changes the run's outline, the strip top is drawn in the ramp's wall mesh, and the bridge tail draws one coping box in place of a masonry run's faces.

**Rejected.**
- *A cap laid flush over the coping past the head:* it covered the wrong piece. The slab was the chamfer run's end, not the ramp's coping.
- *Leaving the chamfer out of the masonry at a `rise` side:* it opened a hole into the void beside the ramp's head.
- *Cutting the end along the ramp's way without pulling it back:* the cornice's wrap still reached about 0.4 u onto the paving.
- *A weld strip over the ramp's head:* the seam was the slab's placement, not a missing piece. The strip drew over the paving and left the foot's gap open.
- *Moving the walls or chamfers in the scenes:* that would fix one map, not the next one.

**Consequences.**
- `kit-masonry.test.ts` checks that a cut end stays `MASON.endClear` behind its line, where a square end crosses it. `kit-rails.test.ts` checks `rampSlab`'s two ends, `bridgeTails` on made-up walls, and the `coping-end` finding.
- `coping-end` only knows ramps. A coping hanging out past other supports, such as a wall ending on a cliff with no newel, is not checked yet.
