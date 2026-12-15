---
status: accepted
date: 2026-12-15
topic: World, map and story
---
# The opening is one seamless world, built a slice at a time

**Decision.** The opening's places are built up together, a slice at a time: first the start court, the drill yard, the courtyard, the infirmary and the battery, with walks S, A and B, each one tier up before any goes further. The world is seamless: places stream in and out by position in one world space, with no room change at a gate. The infirmary's polish waits until the slice reaches it.

**Why.** After walking the grey walk to the battery, the user found the size right and asked for more detail. On the [build-out plan](../../explorations/2026-12-14-building-out-the-map.md)'s three questions (chat, 2026-12-15): "1 yes. For 2 I'd really like to have it be seamless. Can we try to do streaming? Maybe we can build the technical piece in a different thread. 3 agreed".

**What this changes.** The plan's step 2 (rooms joined at gates, a seam check) gives way to streaming, built in its own thread. Each place is still its own scene, placed at its district coordinates; the grey walk stays the master layout. Arriving by gate (`sim/src/arrive.ts`) stays until streaming replaces it.

**Rejected.** Rooms joined at gates as the finished shape: the user wants no seams. It may still serve as a stopgap while streaming is built.

**Record.** [The opening thread](../../threads/opening.md), [the grey walk as one room](../code/2026-12-11-grey-walk-one-room.md).
