---
status: accepted
date: 2026-12-22
topic: 3D view
---
# The walk behind the young guard: buildings fade for him, his route is worn into the lawn, and he says who the sergeant is

**Context.** The opening played from the first second to the sergeant's first blow showed three things in a new player's way. At the bend of the paved walk the great hall covered up to half the view with the guard behind it. Past the paving he ran some 90 u over open lawn, with nothing to follow for whoever lost sight of him. And nobody said what the woman with the hammer was doing.

**Decision.**
- **Fade.** `View3D.leader` hands the fader (`view3d/fade.ts`) whoever leads as one more target, while they lead or come back for you and are within a view's height of the camera's target. It is the test the person speaking already had, now shared as `inView`; when they are the same person they count once.
- **Path.** `lead-paths` in `opening.world.json` names a stretch of a lead route. `compose.py` `lead_paths` rounds its corners and lays a kit `wear` along it. It is taken from the route itself, so the two can't part.
- **Route.** He now goes along the railing and down the east side of the domed tower, not close behind it: the tower hid him, you and the path from the game's camera. The route also misses the lamp by the cart, which it ran through.
- **Lines.** "That's the sergeant. She'll teach you to defend yourself." comes once the hindmost wizard is within `LEAD.sees` of her while she and the old soldier show the exercise, and always before he calls to her. It waits in the yard's queue, so it can't overlap hers (a "Gate's gone, Bram." that falls due while he speaks is dropped; the show brings the next). If somebody steps in front of her line first, his lines still waiting are dropped: she has seen them.
- "You mend machines, don't you?" moved from the main gate to the lawn (`LEAD.chat`), a stretch that had no words. At the gate it was still up as the sergeant came into view.

- **Since the [four steps](2026-12-22-four-steps-in-the-yard.md)** there is no show or line to wait for: he says who she is once the hindmost wizard is within `LEAD.sees` of her.

**Rejected.**
- "She's being the goblin", the script's first wording: nothing before it says that it is an exercise. Magne (2026-12-22) gave the line it has now, about what she does for you and not about goblins.
- A path drawn by hand as its own `wear` object: it would stay behind when the route moves.
- Fading any wall that fills much of the view: along the route the ones left hide nobody.
- Counting how near a wizard is to the chalk line: she walks up to 14 u from it, and he spoke with her still off the screen.

**Consequences.** The orderly's route gets the same fade. A route over grass needs a `lead-paths` entry to be worn; the orderly keeps to roads and has none.
