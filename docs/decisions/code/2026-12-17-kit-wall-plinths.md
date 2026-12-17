---
status: accepted
date: 2026-12-17
topic: 3D view
---
# Kit-drawn walls stand on a plinth course in the walls' stone, ringed by contact; a flight's cheek is a coursed wall

**Context.** The wall-foot audit of 2026-12-17 (`/mnt/project-files/walls/foot-audit/`, items 1 and 5) found two flaws where walls drawn by the kit (not by masonry runs or the building system) meet the ground. A ramp's open side stood on a plinth a unit wide and 0.35 m tall, set on the lawn as a sharp box with no contact. It was laid in the dressed stone's main stone, one 0.6 m course over a 0.35 m face, so each block showed a fine grain along its length and read as timber. A flight's plain cheek was an `ExtrudeGeometry` in `wallFace()`, re-laid triangle by triangle (`inBuildingStone`), so it showed as a flat dark plane with its triangle seam as one diagonal joint and no courses. Its foot met the cobbles in a hard line.

**Decision.**
- *One plinth rule for kit-drawn walls (solved by rule).* `wallPlinth` draws a plinth course along a wall's outer face: `WALL_PLINTH` (0.22 m out, 0.42 m tall, its top falling 0.05 m outward with a 0.05 m bevel on its outer edge). Under a sloped wall top (a ramp's coping, a cheek's top) the course stays level and ends where the slope comes down to 0.12 m over it; the slope runs on to the ground past its end, so no face passes through another. It is drawn into the wall's own mesh, in the masonry runs' wall stone (`masonMats().wall`: long blocks with dark joints, a darker mossy foot). A ramp's open side and a flight's cheek both use it.
- *Contact at those feet (solved by rule).* `wallPlinth` adds its outline to `WALL_FEET` with `lap: false`. `buildKit` passes them to `contactFilm` with the set pieces' feet, so the same film rings them, without lawn-lap tufts.
- *A flight's cheek is a wall face (solved by rule).* `cheekWall` draws the plain cheek as plane faces in `masonMats().wall`, the stone masonry runs wear: coursed blocks, a darker mossy foot measured from the lower floor, all set out in the scene's frame as a ramp's sides are. The coping box and balustrade on top are unchanged. The made-module cheek (`retain-top`/`retain-course` art, used only without an ashlar texture) is unchanged.
- *Findings read bridge tails.* `sceneFindings` fills `BRIDGE_TAILS` itself (`noteBridgeTails`), so the editor's `coping-end` no longer depends on the last built kit.
- *Cost.* A cheek is still one mesh, now in the masonry wall material, which the game's batching already merges. The ramp plinth draws into the ramp side's existing wall mesh. The feet add a few rings to the one contact-film mesh.

**Rejected.**
- *A plinth whose top follows the slope down:* at the foot its weathered top and bevel folded into slivers under the coping.
- *The dressed stone's `alt` (the buildings' plinth stone):* on a long, low course its paint showed a fine grain along each block, and it still read as planks at 2x zoom.
- *Lawn-lap tufts along a wall's foot:* along a long straight foot they read as flat green and pink slivers, not grass.
- *Keeping the unit-wide plinth in the new stone:* at a unit out it read as a bench or step rather than a course; a building's plinth stands about 0.2 m proud.
- *Re-laying the extruded cheek in more triangles:* the flat look came from per-triangle mapping and the missing foot attribute, not the triangle count.

**Consequences.**
- `kit-wall-plinth.test.ts` checks that a plinth is in the wall stone with a bevel, that its foot outline lies within 0.1 m of the plinth's foot and has no lap, that a cheek is one mesh with the foot attribute whose upright faces have v equal to height (level courses), that a plinth under a slope never comes within 0.12 m of it and ends where it should, with the wall's foot past it still ringed, that a turned, mirrored cheek lands on its flight's line with its plinth under its top, and that a bridge's tail on a ramp's paving raises no `coping-end` without a built kit.
