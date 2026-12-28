---
status: accepted
date: 2026-12-28
topic: 3D view
---
# Indoor walls are only as tall as the camera allows

**Decision.** `view3d/barrow.ts` gives each cell of the room's rock a height from how far it lies south of the nearest floor: 1 u right behind a floor, 0.95 u more for each u, up to 3.6 u. So the wall between the camera and a room is a low edge, the far one stands, and the wall between two rooms grows from one to the other. Nothing fades and nothing moves.

**Why.** The camera looks down at 46 degrees from the south. A full wall on the near side would hide 3 u of floor, which is where wizards stand with their back to it. The game's way of fading a building in front of a wizard works for a house you pass, but in a room some wall is always in the way.

**Also.** The rock is read from the room's own cells, so the picture can't differ from what blocks a spell. Rooms nobody has entered are covered in black and their stone is black too: a cover alone would leave the walls lit round a dark hole.

**Cost.** The walls' tops are ragged where a room's corner is cut, since they follow half-unit cells. A finished place would have its walls from the building system.
