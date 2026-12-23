---
status: accepted
date: 2026-12-23
topic: 3D view
---
# A narrow gully's rock goes dark with depth

**Context.** From the game's camera only a gully's far face shows. Lit all the way down to where the near edge cuts it off, the shield fight's gully read as a low stone wall, or a step up, and not as something you could fall into.

**Decision.** A terrace with `"banks": "gully"` in the scene marks its cliff faces (`compile.py`), and the renderer multiplies their rock, the lawn's side behind it and the gully's floor toward near black over the first third of the drop (`GULLY` in `kit-render.ts`). That is about as much of the face as the camera ever shows. The gully is 8 u wide or more: at 6 u the rocks of its two sides meet at every bend and hide the floor. Its near wall is drawn too: the wall itself faces away, but its ledge is the rocky edge the player sees.

**Rejected.** Digging it deeper (the near edge hides everything below the first few metres, so nothing changes on screen); a fog plane (its level shows as a waterline on the rock); the ravine's leaning rock (`kit-ravine.ts`, shaped for 15 m drops).
