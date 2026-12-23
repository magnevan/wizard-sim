---
status: accepted
date: 2026-12-23
topic: The opening and the battery
---
# The shield fight stands just past the bridge, between a dry gully and a raised strip

**Context.** The [shield fight](2026-12-22-shield-fight.md) was played in its grey room. Its place in the opening was a flat lawn 67 u deep with a sand fight ground, a stand-in pylon and three more far to the west, so anybody could have walked round the archers.

**Decision.** The user picked it from three painted game frames and a map ("Yes, build it here", 2026-12-23).

- The dark pylon is the next one past the battery's last lit pylon. The wall runs on from it and stops 30 u short of a log cart, on a log road that comes out of the trees.
- Along the wall's outer side runs a dry gully, a side arm of the ravine. Its rock [goes dark with depth](../code/2026-12-23-gully-goes-dark.md), so it reads as a drop. The log road crosses it at its only neck, so that is why the goblins need the road and why the cart plugs it. A belt of trees closes the view behind, with a shelf in it for the archers.
- The ground on the academy's side is a raised strip 32 u deep, all of it under the arrows. The only ways off it are the bridge and the log road's ramp south to the gorge road; felled timber closes the west end. `tools/kit/test_ward_strip.py` checks that.
- From the ward line the way on is that ramp, not the back gate and the courtyard.

**Why.** The place explains the fight: a wall built along a gully's lip, one road through, one cart in it. Nothing forbids another way; there is none on foot, and a Blink over the gully stays allowed.

**Rejected.** An even ditch (reads as a trench dug for the fight); keeping the deep lawn (a free way round the arrows).
