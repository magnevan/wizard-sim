---
status: accepted
date: 2026-12-22
topic: Content pipeline
---
# The shut yard's wall, lawn and edges are made by one function over the traced scene

**Context.** The yard's scene was traced once from a plan; its outer woods were one non-walk terrace, so the walk grid's edge was invisible. Its lane met the district's road as a second floor with its own stone layout (a straight seam). A wall end by the east range came out see-through where the pit's circle met a straight run of the same wall.

**Decision.** `tidy()` in `tools/kit/yard_buildings.py` adds the walkable `t-lawn` outside `ENCLOSURE` and lays the `ringwall` fence on that same line, so what blocks is what is drawn. The lane takes the district's road terrace (`as` in `opening.world.json`). The circle `r5` stops short of the east stretch, which is straight runs only.

The planting recipe (`planting.py`, `s-yrim`) takes the new lawn as ground too. The wall is marked `overhung`: a tree's crown may hang over it, its trunk and every shrub keep off it, so the groves stay where they were.

**Rejected.**
- A hand edit in the map editor: `yard_buildings.py` re-places these objects.
- Mending the masonry where a curve meets a straight run: the frame is not one joint piece (removing the pier there did not remove it), and no other wall on the map showed it in these pins. It can come back anywhere a `round` ends mid-wall.

**Consequences.** Moving the wall is one list of points. The yard itself stays unreachable.
