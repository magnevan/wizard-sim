---
status: accepted
date: 2026-12-31
topic: 3D view
---
# Two lookups that took a quarter of a wide land's build

**Context.** Building a wide land for the screen took 31.5 s of processor time in a cloud profile. Two lookups stood out. Asking whether a point lies in a floor (`inRing`) held it against every edge of the river's bank, thousands of them, at each blade of edge grass: 3.2 s. Cutting the floors up to bend them (`cutUpSteps` in `world/relief.ts`) goes over all triangles again until nothing is left to cut, and found each edge by a number in a map, up to six lookups a triangle: 4.8 s.

**Decision.** A ring keeps its edges in rows 2 u deep, so a point is held against those in its own row. The floor's edges are numbered once, and what is known of each lies in arrays. The build took 23.3 s after. Both give what they gave before: a throwaway test compared the cut floor's corners and triangles with the old code's, byte for byte, on a bumpy ground of its own, and `in-ring.test.ts` holds the rows against a look at every edge.

**Left.** The rest is spread thin: noise for the ground map and the edge grass (`hash` in `kit-ground.ts`) 2.8 s, the settled ground's water flow 1.1 s.
