---
status: accepted
date: 2026-12-23
topic: Content pipeline
---
# Nothing stands inside a building

**Decision.** `compile.py` refuses a scene where a standing piece (a bush, a crate, a bench) is inside a building's walls (`in-building`). It may lean over the wall's foot by a tenth of its width. Banners, which hang, are left out. A `scatter` (a planted wood) skips any spot inside a building; the skipped tree's random draws are still spent, so the other trees keep their places.

**Why.** Such a piece is hidden while the building is solid, so nobody sees it on a still; then the building fades beside a wizard and it stands on the bare floor. Survive's village had thirteen. The opening's court had ten trees in its buildings (#617).
