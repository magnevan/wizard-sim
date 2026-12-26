---
date: 2026-12-26
status: accepted
topic: Spell grammar and elements
---
# A charge held full settles, and stays alive

**Decision.** An Arcane nova or burst held past full no longer stands still. The streaks already on their way fly on into the staff and no new ones come. The runes slow within half a second from their rush to an easy drift round the wizard, a little further out, each on its own part of the circle. Their light and the glow at the staff breathe. The gauge turns white, as it was drawn to but never did, being held just short of full. It goes on for as long as the button is held, also when a rune comes back and the charge has more to fill: only the gauge drops back and fills again.

**Why.** The user, playing: "if you're sitting on a fully wound up arcane burst, the visual looks weird, because the streaks that move when you are charging up just sit there frozen in the air". Settling also says "ready": rushing in means still filling, a calm drift means full. The user asked for the freeze to go; this motion is our answer to it, and theirs to change.

**Trade-off.** Held is quieter than filling, so a partner sees less of it at the moment it's strongest. The full gauge, the flash and the Latch still mark that moment.

**Rejected.** Small motes or shards climbing to the staff meanwhile: they read as fluff or confetti. Letting the streaks run on at full speed: it would look like a charge that never fills.

**How.** `drawCharge` and the particles' `past` in `game/packages/client/src/view3d/fx/arcane-nova.ts`. The sim's `chargeT` stops counting at full, so the look keeps the tick each charge began. Every other charged spell already runs on the game's clock.
