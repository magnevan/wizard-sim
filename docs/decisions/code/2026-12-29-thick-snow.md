---
status: accepted
date: 2026-12-29
topic: 3D view
---
# The pass's thick snow is worked out in the ground's baked picture, and its tracks are a thin layer over it

**Context.** The [thick snow with tracks](../design/2026-12-29-thick-snow-with-tracks.md) the user picked, at next to no cost a frame.

**Decision.**
- **Thickness** (`snowOn` in `world/land-look.ts`). The camera never turns, so what it sees of the snow's near side is the same every frame. The ground's shader marches down along the camera's look through the snow's height, and the result is baked with the rest of the ground (`world/ground-cache.ts`).
- **One loop, one place that asks for the height.** Written out step by step, the shader compiler gets a copy of the field for every step.
- **The sun is a constant** (the land's afternoon sun): the baked picture can't follow the hours.
- **Tracks** (`world/snow-tracks.ts`). A picture of the pressed snow, 64 u across, wraps round as the camera moves. It is drawn as flat squares of 1 u, only where somebody has walked, and multiplies what lies under it, so the snow keeps its light and shadows. Only changed squares go to the graphics card, every third frame. Bodies further than 30 u from what the camera looks at leave none, since their squares would replace ones in view.
- **On the pass the ground stays baked round walkers** (`cacheRead` in `world/kit-render.ts`). Elsewhere it is drawn in full there, to part the painted grass; the pass's ground shows no parting, so that work was wasted.

**Why.** Per frame, in the software renderer at 1600x900 and two spots, today's snow took 890 to 1085 ms and 1439 to 1508 ms; thick snow with three trails in view 930 to 961 ms and 1549 to 1690 ms. Pressing the snow costs 0.04 ms a frame for 4 walkers and 0.23 ms for 30. Not yet measured on a graphics card.

**Rejected.**
- A raised mesh, lifted in the vertex shader on a 0.1 u grid: 5 to 12 times the frame in software, and saw teeth at its edges.
- The tracks inside the ground's own shader: it has no texture unit to spare, and the ground would have to be baked again under every step.

**Consequences.** Thickness is only right for this camera's angle. Feet don't sink in; the prints are light and shade. Tracks aren't saved, and two friends may see slightly different ones, since nothing in the sim knows of them.
