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
- **The bake's second picture skips it** (`landNoColour`): it holds no colour, and was working the whole ground out a second time.
- **The sun is a constant** (the land's afternoon sun): the baked picture can't follow the hours.
- **Tracks** (`world/snow-tracks.ts`). A picture of the pressed snow, 64 u across, wraps round as the camera moves. It is drawn as flat squares of 1 u, only where somebody has walked, and multiplies what lies under it, so the snow keeps its light and shadows. Only changed squares go to the graphics card, every third frame. Bodies further than 30 u from what the camera looks at leave none, since their squares would replace ones in view.
- **On the pass the ground stays baked round walkers** (`cacheRead` in `world/kit-render.ts`). Elsewhere it is drawn in full there, to part the painted grass; the pass's ground shows no parting, so that work was wasted.

- **What isn't seen isn't worked out:** well inside the snow its slope isn't asked for, and the bare ground is painted only where it shows.

**Why.** Measured on a Radeon 780M at 1920x1080 (`game/scripts/snow-cost.mjs`), against main, two runs each at two spots, before the last two savings above:
- a frame with nobody walking: 21.0 to 22.7 ms and 18.7 to 20.8 ms, against 20.5 to 21.4 and 18.1 to 18.2;
- twelve trails across the view, or thirty bodies walking: about 1 ms more, at most 1.9;
- baking new ground: about 1.4 ms a tile against 0.8.

The two savings then brought the baking down to main's in the software renderer (8.8 s against 8.6, and 10.6 against 10.6, for all tiles in view; it was 10.0 and 12.0), with the same picture. On the Radeon, on battery and so slower all round, a tile then took 1.0 to 1.3 ms against main's 0.9 to 1.0: 4 to 25% more, where it had been about 70%. At six tiles a frame at most, that is under 2 ms on the frames that bring new ground in. Pressing the snow takes the processor about 0.25 ms a frame for 30 walkers.

**Rejected.**
- A raised mesh, lifted in the vertex shader on a 0.1 u grid: 5 to 12 times the frame in software, and saw teeth at its edges.
- The tracks inside the ground's own shader: it has no texture unit to spare, and the ground would have to be baked again under every step.

**Consequences.** Thickness is only right for this camera's angle, and is worked out as if the ground were level: a narrow ledge with snow on it can come out all in the snow's shade, and a low step's dark lip is mostly covered. Feet don't sink in; the prints are light and shade. Tracks aren't saved, and two friends may see slightly different ones, since nothing in the sim knows of them.
