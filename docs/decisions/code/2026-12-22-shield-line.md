---
status: accepted
date: 2026-12-22
topic: 3D view
---
# The shield's channel and pylons are built from the ground they cross, and moved on the CPU

**Context.** The [pylons and channel](../design/2026-12-22-shield-pylons.md) run 155 u, over four pieces of level ground split by two walls and a gorge. Up to 15 pylons unfold one after another as the glass passes.

**Decision.** `client/src/view3d/shield-line.ts` samples the ground along the shield's own markers and cuts the line wherever it steps (`stretchesOf`), so moving the battery or the jam moves the channel with it. Each stretch is six meshes: stone, metal, the channel's bed, the shade at the stone's foot, and what burns (orbs and beams, glow), plus grass tufts over the edge. The arms and balls are vertices of the metal mesh, rewritten only while a pylon moves. An arm is a middle line whose lean runs along it, and its two poses blend by that lean, so it unfurls instead of shrinking through the middle as blended positions would.

- What is lit follows `glassFront` alone. The view keeps how far each pylon has moved, and snaps it when the clock jumps (a rewind, a checkpoint, a room entered).
- Colours are vertex colours over two small painted canvases (worn metal and enamel, stone grain).
- What burns goes in the effects' scene (`fires`), hidden while it sleeps. In the world's scene the golden grade turned its white to a flat cream.
- The map's own margin tufts are cleared along the line (`clearEdgeGrass`), or they lean through the stone and the glass's foot.

**Why.** The materials are stock ones, so the shadows follow the arms and no shader of its own is built. A sputter at the jam rewrites one stretch and one pylon a frame.

**Rejected.** A piece in the kit scene: the compiler would lay the channel, but its light and arms follow the sim. An instanced arm bent in the vertex shader: a program and a depth program of its own for some 30 arms.
