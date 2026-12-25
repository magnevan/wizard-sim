---
status: accepted
date: 2026-12-25
topic: 3D view
---
# The Water source's stream is melted into a small picture before the frame

**Context.** The [agreed look](../design/2026-12-25-five-sources-in-motion.md) of Water draws 2,800 round lumps into two pictures of 832 x 752, blurs them six times with six shaders, and bends a painted background through the result. In the game the source is about a fifth of the screen high, it stands in a lit 3D place, and every new shader adds to the loading screen.

**Decision.** `game/packages/client/src/view3d/water-stream.ts`:

- **1,500 bits, moved on the CPU,** in one picture of 400 x 450. Colour is blended by maximum (the nearest surface, foam, grain) and alpha by sum (how much water), so one draw gives what took two.
- **One blur shader, run four times,** which melts the surface without running strands together that lie at different depths, and softens the rest.
- **One card in the effects' scene** facing the camera, which never turns. It is hidden by what stands before it, and bends the world's own picture (`FX_U.uScene`). Its colours are mixed as the screen shows them and taken back through the tone map, so they stay close to the page's.
- **`FxStage.before`** draws such pictures before the frame. Drawing them from inside the frame would leave the multisampled target half way, which tiled graphics cards don't keep ([why](2026-12-17-grade-mask-after-the-frame.md)).
- The two small-picture materials also sit, hidden, in the effects' scene, so they compile behind the loading screen.

**Why.** Four shaders of its own, one fewer than the ring of vessels and its three glows had. Nothing runs while no wizard is within 70 u of the basin or the card is out of the picture.

**Accepted.** The shaft to the chain house is drawn only: it lies low enough to step over, and wizards walk through its two bearing blocks.

**Rejected.** Marching rays through the lumps (one heavy shader, slow to compile on Windows); a mesh rebuilt each frame (its edges show, and it is slower to move).

**Record.** [The five sources](../design/2026-12-25-five-sources-in-motion.md); [the basin's look](../design/2026-12-23-the-basins-look.md).
