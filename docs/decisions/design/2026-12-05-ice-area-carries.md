---
status: superseded
date: 2026-12-05
topic: Spell grammar and elements
superseded-by: [design/2026-12-10-ice-rings-no-spread]
---
# An Ice ring or burst carrying an element hits like the Shard stream's shards

**Decision.** An Ice-led ring (Area) or burst (Shift+LMB) carrying an extra element does to each body it strikes what a Shard stream shard carrying that element does:
- **Arcane:** a burst round the struck body (`SHAPES.burstRadius`, 1.4 u, at 0.4 of the hit), so bodies near it are hit too, also just outside the ring.
- **Lightning:** a zap on to the nearest other body within `SHAPES.arcJump` (3.5 u) at 0.4 of the hit, which can reach past the ring's edge.
- **Cold and Water:** nothing past the hit itself (Cold chills, Water soaks and pushes), as before.

The view draws each struck body with the stream's own look for that extra (`stream-arcane.ts`, `stream-lightning.ts`, `stream-cold.ts`, `stream-water.ts`), timed to when the spikes reach the body; one look per extra across all of Ice.

**Why.** The user, 2026-12-05, chose to draw the Ice ring and burst with extras "Like the Shard stream". The sim then did nothing per extra for rings and bursts: the extras only added their damage and status, and the `burst` and `chain` mods were read only by missiles, beams and arcs. Drawing the stream's bursts and hops would have shown hits that never happen. Asked whether to draw them on the struck bodies only (the gameplay unchanged) or make the sim match, the user chose to make the sim match. The rules already say a burst's extras change what the hit does ("Cold shatters, Lightning chains, Arcane bursts, Water pushes", [burst leaders](../code/2026-12-05-burst-leaders.md)).

**Cost.** Ice rings and bursts carrying Arcane get stronger in crowds: every struck body sets off a burst that hits its neighbours, on top of the ring's own hit. The balance reports are re-run with the change; tune `0.4` if crowds melt too fast.

**Rejected.** Picture only (a violet flare or crackle on each struck body, no extra damage). The extra's own ring riding over the whole area, as the quakes draw it.

**Not covered.** Other carried rings and bursts (an Arcane nova carrying Lightning, a Stone burst carrying Arcane) also compile with a `burst` or `chain` mod that their hits ignore; this decision changes only Ice's.
