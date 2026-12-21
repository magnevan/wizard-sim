---
status: accepted
date: 2026-12-21
topic: Sim and determinism
---
# The infirmary's lesson is a wrapper on the opening's mode, woken by position

**Context.** The infirmary's lesson (`infirmary.ts`) ran only in its own room, under its own mode. In the opening's one world its markers are `infirmary--<id>`, its drawn pieces `infirmary.<id>`, and the battery's lesson already shares the mode.

**Decision.** `withInfirmary(mode)` (modes.ts) adds the lesson to a mode whose room has vine markers: the state, the knots, their thorns, the freeing and the checkpoints `infirmary-free` and `infirmary-lit`. The knots are laid once a wizard comes within `INF.arriveReach` of the well. The freeing grants Life to the party (`unlock`) and fills each wizard's Life to whatever the mode's pool then holds. The standalone room stays, hidden from the menu and landing page: the court's east gate, the Sound Lab's Infusion tab and the shot scripts use it.

**Why.** A wrapper keeps the lesson apart from the opening's own rules (its pools, regen and hp). Waking by position keeps the knots out of the world's first tick at the start court, as the battery's lesson waits for its own place.

**Rejected.** Laying the knots at setup: harmless today, but the lesson should not depend on being loaded. Filling Life to `CAMPAIGN.life` outright: it would cut a free-play pool down. Deleting the room: its gates and tools would need new targets.

**Consequences.** The grant raises the party's Life pool, since the opening is on the campaign's route ([route progression](2026-12-21-route-progression.md)). The court's east gate still leads to the standalone room.
