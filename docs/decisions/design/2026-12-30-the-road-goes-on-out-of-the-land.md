---
status: accepted
date: 2026-12-30
topic: World, map and story
---
# A road that leaves a land goes on between the trees, and you walk out along it

**Decision.** Where a road leaves a wide land the open country narrows down to it. It runs on between closed trees and out of sight. Everything past the crossing counts as leaving: you walk on, the screen goes dark as you go, and you come out of the wood into the next land. You come in along such a road too, and about the way you were heading, if one of the lands the roll chose among is walked into that way (what story comes next is rolled first). A road that used to just stop in a meadow is the first to be led out this way. While the next land loads the screen stays the same dark, with "The road goes on" and a thin bar.

**Why.** The user: "I'd walk to the edge, but then I had to backtrack a little to get to the spot where you traverse. The roads also ended before the edge. Let's try to make this more seamless?" (2026-12-30). On the nine ways out measured, the crossing was a circle 22 u wide in an open meadow. The road went on about 40 u past it and stopped in the grass, and the ground stayed open for 40 to 60 u more. You also arrived in the middle of a meadow, at the end of a road from nowhere.

**How.**

- *The land* (`tools/wilds/region-scene.mjs`, `OUT`, `NECK`): the road is 148 u long, the crossing at 74, walked as far as 108. Closed ground takes over from the meadow on both sides, down to 9 u either way at the crossing. The road the party comes by (`in`) is made the same way. The wood's trees keep off the road's last part (`off` on a scatter, `tools/kit/compile.py`).
- *The rule* (`sim/src/onward.ts`): at the marker or past it, 14 u to either side. A land from before this has no marker `past-onward-<n>`, and there the whole meadow beyond counts, 45 u to either side. An enemy holds you back only if near one of you, no longer if near the marker.
- *The next land* (`client/src/lands.ts`): `lands/index.json` says which way each is walked into (`ways`).

**What it costs.** A land with no room for a road in is thrown away. Of 32 seeds tried, 15 passed the layout step, and 13 before the change, because other rules now fail less often. In co-op, whoever goes ahead and waits can walk to where the trees meet the road and no further.

**Rejected.** Moving the marker to the road's end: the meadow would still go on past it. Taking the party along at any edge of the land: it would cut short a walk round the edge, where there are things to find. Building the next land before you leave this one, so that nothing has to load: two wide lands at once may be more memory than the laptop has. That is the seam that is left.
