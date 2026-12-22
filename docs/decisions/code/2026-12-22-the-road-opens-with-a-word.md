---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# The road up opens in the sim, as one of the hurt says where next

**Context.** After freeing the well a cold player waited a minute and wandered for five ([#504](https://github.com/magnevan/wizard-sim/issues/504)). The road's lamps came on out of view, the moment the well was free, and nobody said why to go there.

**Decision.** `sim/src/way-on.ts` opens the road at one moment, kept in `w.inf.state` (`IS.road`):
- as the first of the hurt is mended after the well is free (whoever an old save brings back mended doesn't count), or `WAY_ON.wait` s after it if nobody heals anyone, but not while one is sinking with a wizard near (`WAY_ON.latest` s at most), and at once for whoever is already on it;
- one of the hurt then says there are more of them up the road who can't walk this far, and to follow the lamps. It is somebody from the bunch who sat down between the well and the road (`pickGuide`), looking up it, so the words, the one saying them and the first lamps are in one view. The lamps come on one after another. Three new ones (`road-lamp-a`, `-b`, `-c`) lead from the well to the four on the road; the first two stand either side of the way out, in view of the well;
- if nobody has set off `WAY_ON.hint` s later, with nobody coming in, sinking or being healed, the arrow on the ground shows each wizard the way. Once somebody goes, it is gone for good.

This replaces part of [the lamps' own record](2026-12-22-road-lamps.md): the client no longer times them itself. The moment now matters to a line and an arrow, so it is no longer state for a cosmetic, and late joiners, checkpoints and rollbacks need no special case.

**Rejected.** Saying it as the well comes free: that moment is the nurse's line about the tents, and the hurt are still on their way in. The nurse by the tents saying it: she stands at the far side of the well from the road, with "up there" pointing at nothing. Opening it 20 s after the well at the latest (the first try): the prompt still says to heal the old soldier then. Saying it over someone sinking: it would send you away from the one choice the place is about.
