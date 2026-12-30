---
status: superseded
superseded-by: design/2026-12-30-one-test-for-a-fight
date: 2026-12-29
topic: Runes and economy
fights: [runes]
---
# Concentration comes back three times as fast in the quiet

**Decision.** With nothing going on near anybody in the party, Concentration comes back at 15 a second (`casting.concQuiet`). In a fight it stays at 5. An empty pool is full in about 7 seconds, not 20.

Quiet is what the game already calls quiet for a lost connection ([record](2026-12-28-dropped-in-a-quiet-stretch.md)): no living enemy within 30 u of any wizard, nobody down, burning or hurt in the last seconds, and no fight under way. It goes for the whole party, so nobody steps out of a friend's fight to fill up.

**Why.** The user, 2026-12-28: "concentration regen out of combat should be stronger as a QOL thing", and in a report while playing: "just to lower annoying downtime".

**Trade-offs.** On an empty road you can Blink every three seconds or so instead of every eight. More can be put up before a fight that you see coming; what holds it back there is runes and Bindings, which fill as before.

**Rejected.** Full at once when a fight ends: the pool would stop meaning anything between two fights close together. Runes too: a set comes back in 12 seconds anyway, and going into the next fight short of them is a choice.
