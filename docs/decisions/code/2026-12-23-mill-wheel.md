---
status: accepted
date: 2026-12-23
topic: 3D view
---
# The mill's wheel is made in code

**Decision.** `setpiece.mill-wheel` has no model: `kit-wheel.ts` builds it from boxes at the size `kit.json` gives (radius, width, axle height, how far the axle runs back to the wall, turns a minute). Its timber is the deck texture by its own texture coordinates.

**Why.** It must fit a given wall and water height, it turns, and it is plain carpentry, so a generated model would need refitting for each mill. The deck material itself is laid by world position, which would swim over a turning part.

**Known gap.** It turns at one speed whatever the water does, and it throws no spray.
