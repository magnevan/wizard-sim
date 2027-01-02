---
status: proposed
date: 2027-01-02
topic: World, map and story
---
# Villages on the generated lands are named after what lies there

**Decision.** Every village has a name of its own, made the way real places got theirs: from a bridge or a lake at its door, the old stones, a river, the chalk, the pass, the woods, the bees or the bean field. Goosebridge, Stonehallow, Thistledown, Wintergarth. The signposts, the map and the people all use it. A post at the way into a village says first where you are: "Goosebridge. South, Whitefold."

- **Nothing promised that isn't there.** No -ford or -bridge without a bridge, no -mere without a lake, no -fold without sheep. What is at the door goes first; the rest have an equal chance, a name each.
- **Two on one land never begin with the same letter or end alike**, and aren't named after the same thing if they can help it.
- **The map keeps what it said besides:** "Chalkcombe (quiet)", "Ottershore and the dead".
- **The names are English and plain**, two or three syllables, with a dry one here and there (Dampford, Slowbeck). None has a "well" or a "spring" in it: a well here is a power source.

**Why.** The user on signs that said "the west village": "sounds a little silly".

**Trade-offs.** The same name can turn up on two lands: there are about seventy, and lands without end. The map no longer writes the word "village"; the houses drawn there say it. A name added to the lists, or a land dealt again, can rename a village people know, so add names seldom.

**Left alone.** The town of shades, and the village on the floor of the lake: stories have them as the town and the village.

**Rejected.**
- *Any beginning with any ending:* half of them sound wrong. Each ending has its own few beginnings, weighed one by one.
- *Coldgate*, first offered as an example: it reads as a toothpaste. *Winterfell, Ravenscar, Flintcombe* and the like are taken.
- *Names dealt with the land:* the lands that are out now wouldn't have them, and the sim has no use for them.

**Record.** `game/packages/client/src/village-names.ts` has the lists. The sim leaves a gap in a line (`placesIn`, `folk.ts`) and the client fills it in, because what stands about a village is only in the scene.
