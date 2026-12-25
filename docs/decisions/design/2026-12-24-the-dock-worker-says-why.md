---
status: accepted
date: 2026-12-24
topic: The opening and the battery
---
# The dock worker comes back and says why

**Context.** After "The sea's frozen!" nobody spoke at the harbor, through five things done and a road opened. In [the cold playtest](../../explorations/2026-12-24-cold-playtest-harbor.md) both players found the way and missed the why ([#779](https://github.com/magnevan/wizard-sim/issues/779)).

**Decision.** The dock worker from the stair comes back down once the quay is won. They have three lines, which the user approved word for word on 2026-12-24:

1. **The quay is won:** "You stopped the cold! Now the lighthouse has gone wild!" They run to the nearest wizard by the quay (a friend further off only if nobody is there), say it to their face, then turn and point at the lighthouse.
2. **The goblins come on the floes:** "They're on the ice! Get back here!" They stand on the causeway's near end and wave both arms from the moment the floes set out. They call once a wizard on the way back has them and the first floe in the picture.
3. **The rocks on the haul road are gone:** "The road's clear! The quarry hammer won't stop!" They run to the nearest wizard again and point at the road.

- **You always see who is talking.** A line begins only while a wizard has the dock worker on their screen. The first waits 30 s from the quay's being won, the second until the first floe comes in, the third 18 s from the ice's breaking up. After that it is dropped for good. A friend whose screen doesn't show the dock worker doesn't get the line either, and two wizards who share one screen are judged by that screen's middle.
- **They are in nobody's fight.** Nothing hits, chills or pushes them, and no goblin goes for them. While goblins land they stand on the stair's foot.
- They come on to the stair where no screen shows it, and leave the same way once the last line is over.

**Why.** The user's standing rule is that you must see who is talking, and a hurt or speaking person has to read from the game's camera before a word is read. Pointing says which way even to somebody who doesn't read the box.

**Rejected.** A fixed place to speak from: the quay is 45 u long, and a wizard at its other end wouldn't see it. The first plan for the second line, called from the landing in the middle of the quay: a wizard on the way back over the gap sees no further than about 19 u to a side, so the call came only as they were nearly home. A view that pulls out to them for the second line: the goblins' floes already pass the lighthouse's rock in full view.

**Trade-offs.** From the lighthouse's rock itself nobody can see the quay, so a wizard who stays there gets no call. The first line takes 4 to 10 s to arrive, because they have to run down the stair.

**Record.** `DOCK_WORKER` in `game/packages/sim/src/dock-worker.ts`; [the people on the way there](2026-12-23-the-gate-onto-the-snow.md), [the fight on the quay](2026-12-24-the-fight-comes-back-to-the-quay.md).
