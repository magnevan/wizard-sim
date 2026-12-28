---
status: accepted
date: 2026-12-28
topic: Content pipeline
supersedes: code/2026-12-28-no-bridge-over-half-a-river
---
# Roads and footpaths on wide lands look for their own line

**Context.** The second round of map critics looked along the ways of three fresh wide lands. Three flaws came from lines drawn without looking at the ground: bridges laid along a stream instead of across it, footpaths to the clearings that were always 20 u long and so stopped in the grass, and cart roads that ended in a meadow because the place they led to isn't laid on this land.

**Decision.** `tools/wilds/ways.mjs` finds the cheapest way over a grid, and `region-scene.mjs` uses it twice.
- **Water:** each stretch of road that meets water may move its 20 points before and after. A u over water costs five on land and each bridge 24 more, banks a little and nearness to other roads a lot. The new line is kept only if a quarter of the wet length goes. A bridge then lies across the water by the water's own shape, not by the road's.
- **Footpaths:** each clearing gets the cheapest walk to a road or track, round trees, rock, water and places. The strip is kept free of whatever is planted later, and the last stretch goes in among the find's things. Where the walk is longer than 80 u there is no path, and a clearing with no way within about 170 u is left out.
- **Side roads** of up to 80 u to a place that isn't laid here are left out. A longer one stays, since something may happen on it.

A signpost at a fork now turns its two arms along the road that goes on, and stands only where one does. The stone ring's track comes in between two pairs of tall stones; its doorway is narrower than a wizard, so it stands where the track doesn't come in.

When the land settles (`settle.mjs`), a clearing's people come by the footpath that leads there, so no second one is trodden beside it.

**Why.** The lines come from the land's own roads, which know nothing of how the room bends streams round a village, so where they meet water is chance. One search that weighs both replaces a rule for each shape of the flaw.

**Rejected.**
- Swinging a road off water that lies on one side only (the record this replaces): it mended half bridges and not roads that run along a river.
- Longer straight footpaths: they ran through trees and rock.
- Moving the river: it changes its fall and every bridge below.
- A wider doorway or a gap in its collision: the model's opening is 1 u wide.

**Consequences.** A land's id gives other roads than before. Two or three bridges close together, where a crossing lies in the water itself, are still there (issue #1107). Dealt single roads (`trip-scene.mjs`) keep their short paths.
