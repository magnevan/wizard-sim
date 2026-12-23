---
status: accepted
date: 2026-12-23
topic: 3D view
---
# Snow lies in the shader every lit surface already shares

**Context.** [The courtyard turns white](../design/2026-12-23-the-gate-onto-the-snow.md) in about two seconds as the gate opens, over ground, walls, roofs, benches and leaves alike, and has to stop at the wall. The courtyard is about 250 u long and has thousands of pieces.

**Decision.** `world/snow.ts` adds a few lines to the change `cloudify` (kit-ground.ts) makes to every lit material. From a point in the world and the way its surface faces, they work out how much snow lies there, and cool the light. The region, how far the snow has come and how much of it lies are three uniforms that `view3d/snow.ts` sets from the sim's clock. Cards that are lit at their corners (leaves, edge grass) work it out at the corners.

Nothing is swapped, rebuilt or baked, so there is no pause as it starts and a checkpoint or a rollback is right at once. The flakes in the air are one mesh of 2,000 that goes along with the camera, and the wind at the gate is another of 240.

The timber quay is told by its height: the wind sweeps it, so the snow lies in streaks along the planks, thick by the wall and the stair and next to nothing along the outer edges. The planks' colour is what tells the quay from the ice beside it.

**Cost.** Measured in the software renderer at 1080p, the same frame with the snow and without: 2.5% more at the gate, in the courtyard and on the stair, and 4.3% on the quay's foot, where every pixel works the snow out. Before the gate opens, and from 75 u east of it on, it is one branch a pixel.

**Rejected.** White copies of the textures: twice the memory, and a freeze as they load. A snow layer of its own over the ground: it would miss walls, roofs and props, and shows through in bands at some camera heights.
