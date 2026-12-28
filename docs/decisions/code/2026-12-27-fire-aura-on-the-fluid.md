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

**Known limits.** A box costs the same whatever burns in it, and an aura burns for its whole `STRUCT.auraTime`, where a spray or nova is over soon.
