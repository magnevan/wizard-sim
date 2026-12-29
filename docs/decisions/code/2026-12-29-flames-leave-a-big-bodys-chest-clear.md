---
status: accepted
date: 2026-12-29
topic: 3D view
---
# Flames leave a big body's chest and head clear

**Context.** The gas on a burning body (`game/packages/client/src/view3d/fx/body-burn.ts`) wraps it to over its head. On a goblin that reads as "on fire". On King Sverre, 4.9 u tall and burning for most of the time that he can be hurt, it hid his skull, his chest and his sword, so nobody saw the blow coming.

**Decision.** How big a body is, by its drawn height, decides how the gas lies on it: as before up to 2.9 u, all of the new way from 4.6 u, and in between for a brute. The new way: on the side toward the camera the flames stay round the legs, and at the sides and behind they climb to the shoulders. What burns but is no body (a campfire, a door, a rick) uses the same shader with the rule off (`uBodies`), so it is still one program.

**Rejected.**
- A rule for the king alone: the next boss would have the same trouble.
- Less gas all over: he looked warm rather than on fire.
- Going by the way he faces instead of the camera: his chest would be clear, and still behind flames whenever he looks away from you.
