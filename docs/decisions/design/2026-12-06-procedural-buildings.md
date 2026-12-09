---
status: accepted
date: 2026-12-06
topic: Maps and content
---
# Buildings are built procedurally in the map editor, from volumes

**Decision.** Buildings are made in the map editor's building mode, hands-on and piece by piece, from overlapping volumes now and swept profiles later (mouldings, courses, cornices). The first target is the library in `tools/kit/buildings/library.concept.jpg`. The rule "buildings and set pieces aren't drawn in code" in [making a place](../../campaign/making-a-place.md) is deleted. Procedural buildings from the building kit are allowed; code-drawn buildings made any other way are still judged against the beauty rubric like any other art.

**Why.** The user, on the old rule: "We can delete this. This was in reference to some really ugly buildings that a previous agent modeled. However, if we have a proper modular building system they can probably build with it." The user's other calls today:
- Volumes, not voxels: "Overlapping volumes seem ok". Overhangs like the pediment are still capturable: a volume's base can sit above the ground, and roofs have eave and verge overhangs.
- A golden bay first (one wall bay, plinth to cornice, one window, taken to finished quality before going wide): "That's probably how I'd end up building it any way, I should be able to experiment as we build though".
- The geometry is generated in the editor, in TypeScript, so it can be tuned live: "I plan to be more hands on, and tuning is preferable".
- Start fresh from main rather than on the earlier agent-driven branch (`worktree-modular-buildings-plan`), which converged slowly and looked flat next to its concept pictures. That branch is superseded by this work; only its concept pictures and its roof idea may be borrowed.

- 2026-12-07: pinnacles stand on the cornice above a pier, not on the pier's own shaft, so the roof's edge runs into them as in the concept picture.

**Rejected.**
- Voxels: they lose which face, corner and eave the later steps need, and a half-octagon bay is awkward on a voxel grid.
- Building on the old branch: see above.

**Record.** [The thread](../../threads/building-kit.md); the code record [code/2026-12-06-building-volumes](../code/2026-12-06-building-volumes.md); how to use the tool: [tools/map-editor/README.md](../../../tools/map-editor/README.md#buildings).
