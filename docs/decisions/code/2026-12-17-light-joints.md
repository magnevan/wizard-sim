---
status: accepted
date: 2026-12-17
topic: 3D view
---
# Paving joints are pale lime-sand mortar by rule, with a thin, soft rim shadow

**Context.** The user asked to lighten the gaps on the roads and walks to be more like the Astra repaints (`/mnt/project-files/astra/2026-12-17c/`, A-05, A-07, B-08, Y1-00). There the joints between paving stones read as pale sand or lime mortar, a touch lighter than the stones, with only a thin shadow at each stone's rim; ours were dark grooves (dark `jointc`, or earth and moss in the weathered styles, plus a deep rim shadow) that made the paving busy.

**Decision.** `kit-stones.ts` sets every laid floor's joint colour from its own palette (`mortarOf`): the stones' mean hue leant 65% toward lime sand (sRGB 226, 210, 184) at 1.06 times their lightness, so each floor's mortar sits with its stones. In the shader, those floors' joints are that mortar, a little uneven in soft patches, going over to earth and moss only where the paving is worn toward the lawn, and the rim shadow is thinner and softer (edge darkening 0.89 not 0.84, bevel slope 1.8 not 2.2). `OWN_JOINTS` keeps its floors' authored `jointc`, mortar share and deeper rim: the drill yard's dark `setts` (the Y1-00 repaint keeps their joints dark), the battery's `sandsetts` (styled with the battery court) and the overgrown `ruin` (moss joints).

**Why.** One rule in the client covers every floor (roads, cobble courts, weathered walks, flags, coast) without re-laying a scene's generated layout, and a new style gets it without picking a colour. A first round at 1.15 times and edge 0.93 read washed out, the stones melting together in sun (Astra seam check), so the lift and rim were brought back.

**Rejected.** New `jointc` values in `tess_proof.LAY` and `stone_styles.py`: a hand-picked colour per floor, and every scene's layout regenerated to carry it. Narrower joints: the joint width is in the laid outlines, so it needs a re-lay too, and pale joints at today's width already read calm at the game camera.

**Consequences.** For floors outside `OWN_JOINTS` the layout's `jointc` is no longer drawn by the game (`tess_proof.py`'s offline proof still uses it). Costs a few shader operations a paving pixel; no new texture or uniform.
