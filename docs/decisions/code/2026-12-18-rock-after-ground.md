---
status: accepted
date: 2026-12-18
topic: 3D view
---
# The cliffs' rock is drawn after the ground, and the effects skip a depth copy

**Context.** Timer queries round each material's draws put the cliff run among the dearest things at the opening's slow spots: 18 ms of a 76 ms colour pass at A-20, 15 of 57 at A-24, 9 of 43 at B-13 (the laptop, 1920x1200, running at about half its usual speed). The batches all stand at the origin, so three orders them by material, and the rock came before the lawns and roads that then covered much of it. Separately, three copies the multisampled depth into its texture after the world and again after the effects, though most effects never write depth.

**Decision.**
- The rock's material is marked `userData.drawLate`, and `batchKit` gives its batches a draw order just after the rest of the solid scene. The depth buffer decides what shows either way, so the picture is the same.
- `FxStage` leaves out the depth copy after the effects when nothing shown among them writes depth (`writesDepth`). When something does (ice spikes, frost missiles), the haze and the grade's mask still get its depth.

Switched on and off in turn in one page on the slowed laptop, drawing the rock late took about 11 ms off the GPU's frame at A-20 (the runs spread from 6 to 15), 4 at A-24 and 2 at B-13; at S-02 and B-21 there was no clear change. At most 0.01% of pixels differ by more than 2 levels in 255.

**Rejected.**
- Simpler rock. At a quarter of its triangles the facets visibly change at the game camera, which is always about as far away, so there is no distance at which to swap it. Held to an error that doesn't show (0.03 u, with the normals and texture coordinates counted), and simpler still in the shadow map, it saved about 1 to 3 ms more, for work at load and a second index per batch.
- Ground drawn last, so buildings hide it: 6 to 10 ms slower, since the ground itself hides a lot.
- A depth-only pass of the floors, buildings, walls and rock first: from 1 ms saved to 8 ms lost.
