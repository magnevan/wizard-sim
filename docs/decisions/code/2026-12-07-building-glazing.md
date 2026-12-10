---
status: accepted
date: 2026-12-07
topic: 3D view
---
# A window pane is an opaque shader that paints a room behind it and looks at it through the glass's waves

**Context.** Windows in building mode showed a plain pane over a modelled lit room, and read as a clear box. The concept's windows are old uneven glass with a warm library behind ([surfaces](2026-12-07-building-surfaces.md), [thread](../../threads/building-kit.md)).

**Decision.**
- `glazing()` in `game/packages/client/src/lab/building/surface.ts` is a `MeshStandardMaterial` with a patched shader. It is opaque: nothing behind the pane is drawn.
- The shader paints a room of bookshelves and lamps a set depth behind the pane and looks at it along the view, bent by the glass's waves, so straight lines come out bent and slide as the view moves.
- The pane is leaded into small panes. Each tilts a little, mirrors the sky differently (more at a glancing view) and catches the sun in turn.
- One generated wave texture (`waves()`, 128 px, wraps), one read a pixel. Its red and green are the slope of the glass.
- With glazing, the modelled room and shelves behind a window are not built: `volumeGroup` builds them only when `mats.room` and `mats.shelf` are given. Clay and the untextured view keep the old pane and room.

**Why.** Glass reads when something recognisable is bent and the surface mirrors. The first version bent a blotch pattern and read as a noise texture. Shelves and lamps give the eye straight lines to see bent, and the mirror gives the surface its own presence.

**Rejected.**
- Real refraction by a copy of the screen: an extra pass.
- The modelled room behind a see-through pane: transparency and geometry per window, and it reads as a clear box.
- A bent noise pattern: reads as noise.

**Consequences.** One texture read and a few hashes a pixel, no extra geometry or pass. Every window shows the same library; per-window variation and other interiors are open. Editor-only like the other building surfaces.

**Record.** [The thread](../../threads/building-kit.md).
