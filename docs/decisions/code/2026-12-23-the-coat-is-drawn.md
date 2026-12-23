---
status: accepted
date: 2026-12-23
topic: 3D view
---
# The old soldier's coat is drawn along a line, not simulated

**Context.** In [the burning yard](../design/2026-12-23-the-yard-on-fire.md) Bram beats at the fire with his coat, held in both fists. It has to read from the game's camera as a coat swung over his head and slapped down on the straw.

**Decision.** `view3d/coat.ts` hangs a sheet of 21 by 15 points from his two hand bones. The way the cloth leaves his fists is keyed to his `beat` clip (`WAY`), the hem follows 0.13 s behind, and the points stay above the straw and the ground. Out of the fight he carries it doubled in his left hand. His moves `beat` and `point` come from `tools/sprites-3d/coat_moves.py`. If the keys of the blow change there, `WAY` has to change with them.

It costs about 0.2 ms a frame, only while the yard is in play, and it is drawn from the clock and his hands, so a rollback needs nothing undone. Only the change between one hand and both runs on from frame to frame.

**Rejected.** A simulated cloth, tried first: it hung in front of him and hid his face, and the blow is too quick for it to swing out over the fire. A stiff coat modelled as a prop: no crack, and one hand's grip would slide.
