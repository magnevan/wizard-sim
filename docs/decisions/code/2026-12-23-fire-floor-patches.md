---
status: accepted
date: 2026-12-23
topic: 3D view
---
# Floor fire is drawn in patches, each on its own ground

**Context.** All the floor fire in view was one ray-marched volume at one height, taken at the middle of everything burning. Fires at two heights, or one down a ramp, had flames that floated or were lost under the ground (issue #667). The shield fight's runners drop fires down a ramp.

**Decision.** The burning cells are gathered in bins of 3 u, bins that touch make a patch (so do patches whose boxes meet, or the flames in both would be drawn twice), and each patch is a volume of its own (up to 10; the last takes in the rest). Its floor is the plane that fits its cells' ground best, so a long fire down a slope leans with it. One that spills over an edge stands on the level most of it lies on. The volumes share one shader program.

A patch no bigger than one of the clusters the flames gather in has flames all over it. Before, a small fire that lay between two clusters burned without a flame and read as a burnt spot.

The small fires that lead the way (from the shield fight to the well, and from the well to the yard) also have standing tongues on them, the same burning gas as the straw in the guards' yard (`TRAIL` in `view3d/flame.ts`): from above, a small floor fire alone read as a hot stone. A player's own floor fire doesn't have them.

**Trade-off.** Up to ten draw calls instead of one, but far fewer pixels are marched when small fires lie far apart. A patch across an edge still has its smaller part at the wrong height.

**Rejected.** A height texture read at each step of the march: one box from the lowest fire to the highest makes the steps too long for the flames to show.
