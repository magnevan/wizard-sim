---
status: accepted
date: 2026-12-26
topic: 3D view
---
# The guard's barrel at the main gate stands in the world

**Context.** On the laptop's walk from the ramp to the guards' yard one long freeze was left after [one light pool](2026-12-26-one-light-pool.md): 1.6 to 2.9 s at sim (82, 0), in every run, for a barrel's shader. It is the barrel the guard at the main gate sits on (`view3d/gate-fight.ts`). It was added to the scene beside the world, and everything there is kept out of the haze (`world/mood.ts` `sweepHaze`). Haze is part of a shader, so this one kit piece needed one nothing else uses, 107 KB, and it was built as the player came near.

**Decision.** The barrel goes into the world (the kit's root), where every other kit piece stands. It takes the haze as they do, and the shader the loading screen already made for them. Clones of a kit model share their material, so the sweep had also taken the haze off the opening's other barrels; they keep it now.

**Rejected.**
- Building its shader behind the loading screen: a second or more of loading for one barrel.
