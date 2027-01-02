---
status: accepted
date: 2026-12-26
topic: 3D view
---
# A shade is smoke shaped by a hidden goblin's bones

**Decision.** `view3d/bodies.ts` still poses a goblin for every shade and hides it; `view3d/shades.ts` reads seven of its bones and marches one ray through the smoke, which is thickest within a distance field on those bones and has no surface, with the eyes as a glow on it: one instanced box per shade, one draw for all. Walk, blows, knockdowns and freezing so come from the goblin's clips and stay in step with the sim, and a real model can take over by not hiding it.

**Only the blows come from the bones since 2027-01-02.** Between them a shade glides: its head and neck keep the height they have on average and its arms hang, as the goblin's walk looked goofy on it. A follower uses none of them: the same seven points lie along the way it came (`ShadesView.wind`), a wave through them that nearly stands still on the ground. why: design/2027-01-02-hurt-shades-slip-away

**The tail** is three points that lag behind the body, kept from frame to frame in the view only. The noise stands still in the world, so the fog looks left behind instead of carried along.

**The grade's mask.** The colour grade leaves alone what the effects' mask covers. Thin dark fog in the mask showed as a brown speckled ring, so only the thick of the fog and the eyes are written to it.

**What it costs.** One draw for all of them, and a second for the grade's mask, so the march runs twice where the grade is on, as in the town. Nine shades at the game's camera, 1600x900, on the software renderer in a cloud session with the grade on: about 0.7 s on a frame of 1.7 s. On the laptop, 1920x1080, `?shot=shades&hour=6` with nine in view: about 2.5 ms (25.5 ms a frame with the smoke, 23.0 with its mesh hidden, two runs each). They were small on screen there; a shade close to the camera covers more pixels and hasn't been timed.

**Where the tail folds back** on itself, its nearest stretch changes over along a straight line, and the fog was cut there. The stretches are weighed by how near they are instead.

**The noise is turned out of the axes.** Cut at a level, its grid showed as square edges in the fog.

**Rejected.** Fraying the goblin's own body in `litLook`: it adds to the shader of every body in the game and still reads as a goblin. A fluid box per shade, as the sprays have: 2.5 to 4 ms each to simulate on the laptop, too dear for something always on the screen.
