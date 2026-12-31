---
status: accepted
date: 2026-12-31
topic: 3D view
---
# With no effect to draw, the effects' pass and the grade's mask are left out

**Context.** Edge smoothing is the dearest single part of a frame on the large lands (2.6 to 4.3 ms of 11.5 to 16.6 on the laptop's Radeon 780M). Part of its price is paid each time the multisampled target is resolved, and the effects' pass resolves it again after the world's, also when no spell is in sight. The grade's mask then fills a second target the size of the screen with black.

**Decision.** `draws` walks the effects' scene for anything shown with something in it (idle batches keep a count of 0). Where there is nothing, `FxStage` skips the pass and the mask, and the grade reads a mask of one empty pixel.

**Consequences.** An effect that is idle has to say so, by `visible`, its instance count or its draw range; one left in the scene and drawing nothing visible brings both passes back. An effect that shows itself from its own `onBeforeRender` would never be drawn.
