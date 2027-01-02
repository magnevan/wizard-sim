---
status: accepted
date: 2027-01-02
topic: Content pipeline
---
# Small animals are sculpted, painted and moved by script

**Decision.** `tools/wildlife` makes the nine small wild animals without Blender or Meshy. Each is a list of soft shapes (eggs and round sticks) laid over a side drawing and a front drawing. The shapes are melted into one skin, cut down to about 2,000 triangles and painted from the two drawings; what belongs to which bone follows from the same shapes. The moves are short functions of time. A model takes seconds to build, is 150 to 200 kB and carries the ground each gait covers, so the game can keep its feet from sliding.

**Why.** The user asked for them to be modelled and animated by hand rather than by Meshy. Shapes that melt together give the round, soft bodies of the paintings, where a model put together from parts looked like a wooden toy.

**What it costs.** The paint is laid on from two sides only, so a pattern on top of a back is smeared from the side drawing. The game's golden light lifts pale paint to white: `ALL` in `animals.py` deepens each animal's paint by eye, and a new one has to be looked at in the game before its colours are right. Fur is painted, not loose as on [the deer](../design/2026-12-28-animals-with-loose-fur.md), which at this size nobody would see.
