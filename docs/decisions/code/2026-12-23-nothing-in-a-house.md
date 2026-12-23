---
status: accepted
date: 2026-12-23
topic: Content pipeline
---
# Nothing stands inside a building

**Decision.** `compile.py` refuses a scene where a standing piece (a bush, a crate, a bench) is inside a building's walls (`in-building`). It may lean over the wall's foot by a fifth of its width. Banners, which hang, are left out. Trees a `scatter` planted there only warn until #617.

**Why.** Such a piece is hidden while the building is solid, so nobody sees it on a still; then the building fades beside a wizard and it stands on the bare floor. Survive's village had thirteen.
