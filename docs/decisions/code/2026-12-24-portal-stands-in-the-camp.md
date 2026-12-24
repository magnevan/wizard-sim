---
status: accepted
date: 2026-12-24
topic: 3D view
supersedes: [code/2026-12-24-portal-torn-cloth]
---
# A portal's camp really stands behind it, and its rim is a strip of cloth

**Context.** Playing the last fight, Magne found that "the portals in the final fight look a bit too 2D" (2026-12-24). They were one flat sheet: a painting of the camp with a painted rim. The game looks 46 degrees down, so a flat picture standing up reads as a poster.

**Decision.** (`view3d/portal.ts`, `view3d/portal-camp.ts`)
- **The camp is a place.** Ground, tents, stakes, fires and goblins sitting at them stand behind the portal, about 12,000 triangles in one draw, with colours in the corners and no pictures. The painted camp (`camp.jpg`) closes it off at the far end. Near and far part by themselves as the camera moves.
- **It is turned most of the way to the camera**, which never turns, whichever way the portal faces. The near portal is seen from the side, and a camp straight behind it would show one tent and its edge. Nobody walks round a portal, so nobody sees it turn.
- **The hole is a sum, not a stencil.** Everything behind the portal asks where the look to it crosses the portal's plane, and is dropped if that is past the torn outline. It is drawn at the plane's own depth, so whoever stands before the portal hides it, and the court behind never cuts into it.
- **Its ground falls away** behind the threshold (about 40 degrees). Over level ground the game's steep camera would see only the first few steps; so it looks into the camp from low down, as the painting does, and goblins climb up out of it.
- **The rim is one strip of cloth**, set out in the vertex shader from the same outline as the hole: teeth folded out or back, a lip that rolls inwards, creases. Every width has its own shape, with no bones and no simulation. Survived from the record before: the snags, the pull at a holder's fist, the violet edge.
- **Goblins wait in line** behind it, dark, with the fires at their backs, from six baked moments of the walk. When the sim sends one through, the first in line walks to the threshold and the real body takes over at the plane.

**Rejected.** The painting cut into layers that slide: flat cards still, and the first look down gives them away. A second camera drawn to a picture (a true portal view): a second pass over the scene each frame, for the same picture. A stencil: the effects' target has none. New Meshy tents: at the game's distance a tent is 60 pixels, and corners with colours hold up.
