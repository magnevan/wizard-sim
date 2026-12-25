---
status: accepted
date: 2026-12-25
topic: 3D view
---
# The Cold source's storm and star are one draw, moved on the CPU

**Context.** The [agreed look](../design/2026-12-25-five-sources-in-motion.md) of Cold is a snowstorm that winds itself into a star of ice and breaks back into the same snow. On its page the mist, the flakes, the star's bars and its glints were four sorts of thing with a shader each, 3,400 flakes, and it stuttered on the user's laptop. Nearly all of its drawing time was the soft mist and the painted frost behind it, not the star.

**Decision.** `game/packages/client/src/view3d/snow-star.ts`:

- **Everything is a quad of one draw with one shader,** which tells the sorts apart by a number on each quad. They lie in the buffer in the order they are painted: mist, the star's shade, its ice, breath, snow, glints.
- **2,200 flakes, 1,300 of which build a star,** and 44 puffs of mist instead of the page's full-size layers. Moving them all takes about 1 ms a frame in Node, 2 ms at a burst.
- **A flake belongs to the piece it lands on,** and the piece grows only where flakes have landed; worn down, it gives them back. So it reads as one matter condensing and coming apart.
- **It keeps its own state,** unlike the lighthouse's bolts: a storm can't be worked out from the clock. It reads when the store's next gust is due (w.ice) and catches up to it, so after a rollback, or on another screen, the star differs but cracks and bursts with the same gust.
- **It is laid out for the camera, which never turns:** the pieces have a front and a shaded back edge and no solid shape.

**Why.** One shader to compile where the crystal it replaces used the kit's, and one node in the frame. Nothing of it runs while nobody is within reach of the harbor or once the doors have shut.

**Rejected.** Moving the flakes in a vertex shader (they have to find the piece they build, and be worn off it again); the page's mist as full-screen noise; solid six-sided bars (twelve triangles each for something 3 px wide).

**Record.** [The five sources](../design/2026-12-25-five-sources-in-motion.md); [the harbor thaws](../design/2026-12-24-the-harbor-thaws.md).
