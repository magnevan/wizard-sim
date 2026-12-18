---
status: accepted
date: 2026-12-18
topic: 3D view
---
# Hard-shore foam breaks into patches; streams read deep between their banks

**Context.** Where water meets a wall, a pier or a rock bank, the shore foam drew a solid white strip (#273): the noise was cut against 0.08 at the edge, so nearly all of it showed for the first half unit, and the rolling rings added more. The gorge seen from above (`gaps.md` #9) read pale, marbled with the cell lines, because a narrow stream is all "shore" to the depth proxy (the distance to the shore).

**Decision.** At a hard shore the cutoff starts at 0.42 and climbs over 0.7 u, so the foam is a thin band broken into patches from the edge, at 0.8 strength. The rings need more of the noise and show at 0.6. A darker contact line (22%) runs along the stone in the first 0.2 u. Sandy shores are unchanged. A stream between hard banks deepens three times as fast off its edge, its caustic web fades out sooner, and its cell lines are 60% fainter.

**Why.** It fixes the rule in the one shared water shader, so every basin, canal and river takes it, with no scene edits. A stream's banks in this map are cut stone or cliff, so steep is the right default for it.

**Rejected.** Dropping the hard-shore foam altogether: the edge then reads as water clipped by a wall, with no contact.
