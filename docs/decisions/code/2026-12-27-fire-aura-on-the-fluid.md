---
status: accepted
date: 2026-12-27
topic: 3D view
---
# The Fire aura burns in a box of its own that follows its wearer

**Context.** The Sigil and Fire aura was still painted ribbons beside [fluid sprays and novas](2026-12-26-fluid-by-default.md).

**Decision.**
- `view3d/fx/fire-aura.ts` gives the fluid a floor that burns along the aura's edge, three jets that travel round it and one at the wearer's feet. The flames show how far the aura reaches, so Fire has no drawn circle any more.
- Each wearer has a box for the aura beside the one for their Fire spray, so casting doesn't put the aura out. These come on top of the two boxes a seat that casts share, because they last: counted among them, four wearers would keep a goblin's fire from being drawn.
- The box glides after a wearer who walks and jumps with one who blinks (`JUMP` in `fluid.ts`).
- An aura doesn't count when smoke is thinned where several fires burn close together. It makes next to none, and counting it halved the smoke of its wearer's own spray.
- At most two auras move their air in one frame (`TURNS` in `fluid-casts.ts`). With three or four they take turns, and each then moves the time it missed, up to 0.06 s: a longer step makes the air jump in bursts. Under some 33 frames a second their flames so run a little slow. With all four moving every frame, four wearers took 39.6 ms a frame on the laptop (Radeon 780M, 1080p) against 33.0 with the painted ribbons, three runs each, nearly all of it moving the air. In turns it's 35.3 against 33.2 (two clean runs each).

**Known limits.** A box costs the same whatever burns in it, and an aura burns for its whole `STRUCT.auraTime`, where a spray or nova is over soon.
