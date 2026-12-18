---
status: accepted
date: 2026-12-18
topic: 3D view
---
# Compare plant drawing methods on a shared stage

**Context.** Dense flower banks can spend time drawing hidden cards, sampling textures and evaluating light. A moving game scene changes too many of those costs at once.

**Decision.** Serve plants.html separately so experiments can change shared card materials without touching a running game. Share the foliage lab's stone court, wizard and camera to keep scale and lighting comparable. Each mode applies to the same seeded plants and restores them on exit. The registry gives the keyboard, split view and capture script the same choices while new representations are under development.

**Measurement.** Freeze time and draw a full frame into a four-sample half-float target. Compare plants against a hidden root, modes against each other, and cheaper shaders against full lighting. F7's alternating paired runs drop warm-up frames and report A minus B with two standard errors. CPU measures submission, GPU queries measure elapsed work when supported. A separate additive pass counts leaf layers: every card pixel that survives the cut-out adds one, with depth testing off, so the mean over covered pixels is the overdraw the cards could cost before early depth rejection.

**Nearest first.** The bench reorders whole foliage meshes front to back (renderOrder) and the cards inside each mesh (index buffer, sorted once since the camera never turns). Cards of two neighbouring meshes are not interleaved. The game now draws leaf cards nearest first per batch (kit-batch.ts, code/2026-12-18-leaves-near-first); the bench's plants are not batched, so its `cards` mode is the old order and `nearest` is a stand-in for the game's, not the same pass.

**Layout.** `cluster=all` lays the four clusters out in two rows from their measured extents, starting just in front of the stage's wall, so recipe changes never make them overlap.
