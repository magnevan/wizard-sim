---
status: accepted
date: 2026-12-24
topic: 3D view
supersedes: [code/2026-12-24-portal-torn-cloth]
---
# A portal's camp really stands behind it, and its rim is burning air

**Context.** Playing the last fight, Magne found that "the portals in the final fight look a bit too 2D" (2026-12-24). They were one flat sheet: a painting of the camp with a painted rim. The game looks 46 degrees down, so a flat picture standing up reads as a poster.

**Decision.** (`view3d/portal.ts`, `view3d/portal-camp.ts`)
- **The camp is a place.** Ground, tents, stakes, fires and goblins sitting at them stand behind the portal, about 12,000 triangles in one draw, with colours in the corners and no pictures. Up to seven goblins of about 5,000 triangles each come on top. Nothing of a portal that is out of the picture is drawn. The painted camp (`camp.jpg`) closes it off at the far end. Near and far part by themselves as the camera moves.
- **It is turned most of the way to the camera**, which never turns, whichever way the portal faces. The near portal is seen from the side, and a camp straight behind it would show one tent and its edge. Nobody walks round a portal, so nobody sees it turn.
- **The hole is a sum, not a stencil.** Everything behind the portal asks where the look to it crosses the portal's plane, and is dropped if that is past the torn outline. It is drawn at the plane's own depth, so whoever stands before the portal hides it, and the court behind never cuts into it.
- **Its ground falls away** behind the threshold (about 40 degrees). Over level ground the game's steep camera would see only the first few steps; so it looks into the camp from low down, as the painting does, and goblins climb up out of it.
- **The rim is burning air**, set out in the vertex shader from the same outline as the hole: a bright line at the hole's edge, a short glowing wall going back from it, and see-through violet fire that streams outwards, thins to nothing and throws off sparks. The outline is rounded and never still, and it is drawn out towards whoever holds it.
- **The fire has a body**: seven thin sheets fan out round the edge, from nearly straight at whoever looks to nearly straight away, each with its own flames, and a sheet fades where it is seen along its edge. In one sheet it looked right from the front, and "a bit too 2D when portal is at an angle" (Magne, 2026-12-24).
- **Goblins behind it each do something**: one waits at the threshold and, as he leaves, the next runs up from the back; one shoves forward, one hauls a crate across, one warms his hands with his back to us. Four in a row in one pose looked like toys on a shelf. They are baked moments of the raider's own clips. When the sim sends one through, the first of them runs to the threshold and the real body takes over at the plane; until then the real one isn't drawn, since at a portal seen from the side it would stand in the court beside it.

**Rejected.** A rim of cloth with folds, first whole (it read as a velvet curtain), then frayed to rags with scraps that tore loose: Magne on the film, "The edge looks a bit like folded paper" (2026-12-24). Anything opaque with creases and cut edges reads as a thing somebody made, not as air. The painting cut into layers that slide: flat cards still, and the first look down gives them away. A second camera drawn to a picture (a true portal view): a second pass over the scene each frame, for the same picture. A stencil: the effects' target has none. New Meshy tents: at the game's distance a tent is 60 pixels, and corners with colours hold up.
