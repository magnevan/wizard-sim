---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# Shots fly over low water

**Decision.** A kit scene's water level can say `"shots": "over"`. The room file then marks its cells `~` and lists which of the room's rock segments are its banks (`low`, `tools/kit/room.py`). Those banks stop bodies, and every ray and missile ignores them (`walls.ts` `clipRay`, `wallAt`; a body's own way asks with `feet`). A bank of 2 m or more, or with a parapet, still stops shots, and so does whatever blocked ground lies past the water. Surfaces (fire, ice, puddles) don't take on `~` cells.

**Why.** Every height edge was a wall both ways, so a spell burst in the air at the edge of Survive's river, with the foe in plain view on the other bank.

**Asked for, not automatic.** The same rule applied to every low pool would change the court, the infirmary, the district and the opening, whose fights are tuned with their pools as walls. Those rooms are unchanged to the byte.

**Nobody stands on it.** The banks no longer seal the water, so a blink asks the cell too: without that a wizard could blink onto the river and fight from where nobody reaches.

**Since 2026-12-28** the generated lands' banks stop nobody and their water takes ice ([record](2026-12-28-water-depth-from-the-room.md)); Survive's river is as it was.

**Known gap.** Enemies find their way as before and don't pick a spot to shoot over the water on purpose.
