---
status: accepted
date: 2026-12-22
topic: 3D view
---
# Whoever walks along a ramp's wall is drawn beside it, and stands clear of it

**Context.** A cold player twice "fell through the railing" of the infirmary's ramp ([#507](https://github.com/magnevan/wizard-sim/issues/507)). In the sim the railing holds: 660 scripted runs with walks, dashes and shoves never crossed it. The recorded run shows the player had come in beside the ramp's foot and walked along the outside of its wall. The drawing asked the ramp's whole model for the ground's height, and the model is wider than its paving by its side walls and railing. So somebody pressed to the outside of the wall was drawn up on the paving, metres above where they stood, and dropped to the grass where the wall ended.

**Decision.** Two rules, both for every flight.
- *The drawing.* `KitScene.heightAt` asks a flight's model only for points on its paving, the footprint `tools/kit/room.py` gives the sim (`view3d/flight-foot.ts`). Anywhere else the floor there answers. `flight-foot.test.ts` holds it on every kit scene with a room.
- *The sim.* A flight's side walls are drawn 0.6 u thick outside its paving, but the sim's wall stood on the paving's edge, so somebody pressed to it stood inside the masonry. A flight never fades, so once they were drawn at the right height they were out of sight. Where the ground beside a flight is lower and walked, `room.py` (`cheek_walls`) now blocks from the wall's drawn outer face, all the way to the flight's foot. `test_cheek_walls.py` holds it.

**Consequences.** The court, the practice room, the infirmary, the district and the opening each have a 0.6 u strip less ground along the open sides of their flights. The practice room's hash trail moved for it.

**Rejected.** Taking the side walls out of the walkable mesh: they are part of the flight's own piece, and the cursor's ray lands on them. Fading a flight's side wall like any other: the fader would take the paving with it.
