# An enemy's legs change gait only when it means it

**Decided:** 2026-12-27, code. **Where:** `game/packages/client/src/view3d/bodies-track.ts` (`GAIT`), `bodies.ts`.

Which legs a body shows (stand, walk, run, any of them backwards) was read each tick from its eased speed and its way. In a crowd, bodies push each other and go at just the speed between a walk and a run, so the answer changed up to 15 times a second. Walk and run go by the distance walked over strides of their own, so each change put the legs somewhere else: a stutter (report R-tqnwdm-vd0k, a cultist).

Now each gait has a threshold up and another down, and an enemy has to want the other one for nine ticks (three to set off). The clips blend in a fight too, as they did for those who stroll; a blow still cuts in at once. Players' wizards keep the bare speed, because they answer to hands.

Counted over 850 s of cultists in nine stops of one land: 1,413 changes before, 546 after.

**Not done:** one distance for both clips' strides, so that a walk goes over into a run on the same foot. The blend covers it, and the clips don't start on the same foot in every model.

**Cost:** an enemy who stops, or who turns to back away as it walks, shows it 0.15 s late.
