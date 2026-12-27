---
status: accepted
date: 2026-12-27
topic: Sigil, devices, the Double
---
# Sigil can be queued while its Binding is coming back

**Decision.** With no Binding free but one cooling down, pressing Sigil queues it. It stays grey in the queue, as an unpaid rune does, and pops into colour when the Binding is back. A cast before then is refused and the queue stays. With every Binding held and none cooling, the press is dry as before: nothing is on its way.

**Why.** The user: "I see you can't queue a sigil rune while you don't have any available. But if it's just waiting to come back, I think you should be able to". Every other element could already be queued before its rune was there.

**Claude's call at the edge.** Sigil pressed twice quickly still dismisses what is under the cursor, or your oldest creation, also while a Binding cools.

**Record.** `sigilWaits` in `game/packages/sim/src/cast.ts`.
