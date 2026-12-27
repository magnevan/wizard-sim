---
status: accepted
date: 2026-12-27
topic: 3D view
---
# An enemy's legs change gait only when it means it

**Context.** Which legs a body shows (stand, walk, run, any of them backwards) was read each tick from its eased speed and its way. In a crowd, bodies push each other and go at just the speed between a walk and a run, so the answer changed up to 15 times a second. Walk and run go by the distance walked over strides of their own, so each change put the legs somewhere else: a stutter (report R-tqnwdm-vd0k, a cultist).

A second jump came with each blow. A blow's clip keeps its name while a walk takes over its legs or lets go of them, and the walk that follows it could come in at most of its weight at once, when the body had stood still until then. The blend between poses only noticed a change of clip, so the thighs turned up to 100° in one frame.

**Decision.** Each gait has a threshold up and another down, and an enemy has to want the other one for nine ticks, or four into or out of standing (`GAIT` in `view3d/bodies-track.ts`). Players' wizards keep the bare speed, because they answer to hands. The blend counts it as a cut, too, when the legs' clip changes or the second clip's weight jumps (`blendPose` in `art/model-pose.ts`; wizards as well).

Measured with cultists of one land: over 850 s in nine stops, 1,413 changes of gait before and 582 after. On the drawn bones of eight of them in a 25 s fight (12,000 frames), a thigh turned more than 30° in one frame 232 times before and 5 after, more than 45° 141 times before and never after.

**Rejected.** One distance for both clips' strides, so that a walk goes over into a run on the same foot. The blend covers it, and the clips don't start on the same foot in every model.

**Cost.** An enemy who starts to run, or turns to back away as it walks, shows it 0.15 s late, and one that stops holds its last stride for about seven ticks, most of it the speed easing out, as before.
