---
status: accepted
date: 2026-12-30
topic: 3D view
---
# Spells' marks are a picture round the camera that the ground's layer and the plants both read

**Context.** [Spells leave marks on open country](../design/2026-12-30-spells-mark-the-land.md), at little cost a frame and with nothing new in the sim.

**Decision.**
- **One picture** (`world/spell-marks.ts`), 96 u across and wrapping round as the camera moves: burnt, frost, flowers and torn earth in its four channels. It shares its base with the snow's tracks (`world/ground-picture.ts`): squares of 1 u are drawn only where something lies, and only changed squares go to the graphics card.
- **Drawn as a thin lit layer over the ground,** not in the ground's own shader, which has no texture unit to spare and is baked on some lands.
- **The plants read the same picture** in their vertex stage (`world/marks-glsl.ts`), so a bush burns where the ground does, and they bend from the last four blows. Squares further than 46 u away are blanked, or a plant there would read a mark from the picture's other side.
- **Made from the sim's events and sprays after each step** (`view3d/spell-marks.ts`). Laying a mark twice is the same as laying it once, so steps that netcode replays need no undoing.
- **Burnt and frosted colours are pulled to grey and to blue after the light.** In a shadow the sky turns a near-black navy, and the evening sun turns white frost to sand.
- **The soft shade at a plant's foot is drawn before the marks.** It is a flat blue sheet, and over burnt ground it showed as blue paint.

**Why.** Measured with `game/scripts/marks-cost.mjs` in the software renderer at 640x360 on a green land, main against this, two runs each: 253 to 256 ms a frame on main, 249 to 254 with nothing marked, 380 with every pixel of the view marked, 394 with a blast on top. About 50 ms of that worst case is the trees' leaf shade on the marks; without it, flattened grass glowed in the shade. The marks' shader first doubled the frame: the ground's own earth and noise, worked out again on every pixel, were most of it, so the marks lay the earth's tile once and look their noise up. On a laptop's Radeon 780M at 1920x1080 the whole view marked takes about 4 ms more on a green land (20.1 to 24.6) and 2 ms more on a mountain pass (17.1 to 19.6); the readings with nothing marked move by up to 3 ms. The grass's vertex stage stands at 233 of the 256 uniform vectors that WebGL promises.

**Rejected.** Marks in the sim's floor cells: they would have to be sent and hashed for something that changes no fight. Decals, one a spell: they can't undo each other, and the plants can't read them.

**Consequences.** The clock dropping back further than the netcode ever rewinds means the same land begun again, and wipes the marks; a restart within the first seconds keeps them. Who joins late sees only marks made since. A spell that the netcode guessed wrong leaves its mark. Two friends far apart keep different marks.
