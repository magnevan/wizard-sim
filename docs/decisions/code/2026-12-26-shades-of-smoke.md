---
status: accepted
date: 2026-12-26
topic: 3D view
---
# A shade is a distance field on a hidden goblin's bones

**Decision.** `view3d/bodies.ts` still poses a goblin for every shade and hides it; `view3d/shades.ts` reads seven of its bones and draws the figure as a distance field on them, the fog as a ray march up to that figure, and the eyes as a glow, in one instanced box per shade and one draw for all. Walk, blows, knockdowns and freezing so come from the goblin's clips and stay in step with the sim, and a real model can take over by not hiding it.

**The tail** is three points that lag behind the body, kept from frame to frame in the view only. The noise stands still in the world, so the fog looks left behind instead of carried along.

**The grade's mask.** The colour grade leaves alone what the effects' mask covers. Thin dark fog in the mask showed as a brown speckled ring, so only the thick of the fog and the eyes are written to it.

**What it costs.** Nine shades at the game's camera, 1600x900, on the software renderer in a cloud session: about 0.4 s on a frame of 1.6 s, from 0.75 s before the march was shortened (15 steps for the fog, 22 for the figure, no noise worked out away from the figure). Not yet timed on a real graphics card.

**Rejected.** Fraying the goblin's own body in `litLook`: it adds to the shader of every body in the game and still reads as a goblin. A fluid box per shade, as the sprays have: 2.5 to 4 ms each to simulate on the laptop, too dear for something always on the screen.
