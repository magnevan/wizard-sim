---
status: accepted
date: 2026-12-27
topic: 3D view
---
# Generated land shows where the way ends, and a new land that doesn't is thrown away

**Context.** A player on a wide land reported three things: invisible walls, a dip with a stretched picture on it, and a bridge that looked like a jumble of parts. The same faults were on other lands:

- Strips beside every ramp were closed and nothing marked them. Elsewhere open ground simply ended, on level grass, where the generator closed a cell.
- A step 1.5 m high was covered by the meadow's picture, stretched down it ([grassy banks](2026-12-26-grassy-banks.md)), and so were the sides of the ramps.
- A bridge was a slab of cobbles with field-stone walls standing in from its edges.

**Decision.**

- *Ramps* are open along their low end. The ground beside the high part stays closed, where the ramp's own side shows.
- *Level ends of the open ground* get brush: bushes, boulders and logs in clumps (`tools/wilds/hem.mjs`), on single roads and wide lands. At a ramp's low end one side gets boulders, or two bushes look like gateposts. They are drawn only; the sim still stops bodies at the same line.
- *Behind a bank that rises toward the camera* the first 2 u are closed and get brush, on wide lands (`behindBank`). A wizard right behind one showed no more than a hat, and ground never fades out of the way. Now they stop with their feet in view, and the tops of bushes (stones on the mountain pass) show where the bank begins. Stops, roads and ramps keep their ground.
- *Steps* show lumpy earth in a picture painted for it (`bank-earth`, from turf roots at the top to crumbs at the foot), with tufts along a thin turf brim and at the foot (`kit-meadow-bank.ts`). A step is drawn as one winding line, evened over the corners of the slab it covers. A ramp's open sides are part of the same line: the earth runs on round the corner from the step and down the slope, and near the foot the turf hangs over it to the ground (`flankRuns`). The grassy slope they had at first showed the meadow's picture stretched, and the step beside it ended in a point.
- *Bridges* are single boards across the way (`kit-planks.ts`) with a log rail on their edge.
- *A check*, `game/scripts/land-looks.mjs`, runs on every land as it is dealt: an end of the open ground that nothing shows for `UNSEEN.run`, or a rail further than `RAIL_OFF` from its deck's edge, throws the land away and the next seed is tried.

**Why drawn only.** Brush with its own collision would move the line bodies stop at, and every fight's space was laid out with that line.

What makes a step look grown and slipped is put into the same meshes, so it costs next to no draw calls, and only on steps that face the camera: blades in the meadow's own material that hang over the brim, roots under it, broken stones and clods in heaps at its foot (`loosened`).

On the chalk hills and the mountain pass the steps are bare rock (`scarpMeshes`) and the brush is those lands' own (`hem` in `tools/wilds/lands.mjs`).

**Rejected.** Opening the ground to the next obstacle everywhere: beyond many of these ends there is nothing made, so players would walk into bare land. Rolling slopes in place of steps, for the reasons in the earlier record. Fading the bank instead: it is the floor somebody else may be standing on.

**Since 2027-01-02** the brush leaves no gaps, lies on far shores too, and a second check walks the land: [what stops a wizard is seen](2027-01-02-what-stops-a-wizard-is-seen.md).
