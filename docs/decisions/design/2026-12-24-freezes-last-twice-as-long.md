---
status: accepted
date: 2026-12-24
topic: Spell grammar and elements
---
# Freezes last twice as long on enemies, as long as before on wizards

**Later the same day** enemies' freezes [got longer again](2026-12-24-a-one-rune-freeze-pays-off.md); wizards' and allies' kept the lengths below.

**Decision.** A soaked body freezes for 3 s at the least chill that freezes and 8 s at full chill (`STATUS.freezeShort`, `STATUS.freeze`); it was 1.5 and 4 s. A barely wet one still gets half of that. The Rime kite's parry freezes for 3 s instead of 1.5. Wizards, and the guards and others on their side, thaw after half of all these (`STATUS.freezeWizard`), so for them nothing changed.

**Why.** The user, after playing: "I think we should increase freeze duration, its way too fast, don't have time to capitalize on it. 2x at least". A freeze takes two casts, and what makes it pay is the third: Earth or Ice that shatters it, Lightning, the blade. The numbers are the smallest that meet "2x at least". Leaving wizards out is Claude's reading: the ask is about using a freeze, and a frozen wizard can only wait. It isn't the same as chill, where the user wanted no special treatment because wizards have tools: frozen, they can't use them.

**Measured** with test wizards (one, two and four, seeds 5, 6, 7 and 9), before and after:

| Fight | What changed |
|---|---|
| The harbor's quay | nothing: its goblins stay frozen until the ice breaks anyway |
| The floes | with Cold before Lightning (eight seeds): one and two wizards lose a little less health (129 each, from 144; 95, from 116), three and four more (109, from 75; 95, from 61), much of it to each other, as they strike the frozen goblins up close while a friend's Lightning lands there. Three take 49 s instead of 40; the rest are within 4 s |
| The quarry | one wizard who leads the brutes over the slab is up to 13 s quicker (41 to 47 s, from 41 to 57), nobody else is. Away from the hammer Water and Cold takes one wizard 70 to 96 s and four mostly over 100, so one freeze doesn't settle the fight |
| The bend | the same when the brute falls to the first freeze, which is most runs; the others vary both ways, and one of four wizards' four runs didn't end in 120 s. (That brute has [more health since](2026-12-24-the-wagons-and-the-bend.md).) |
| The court's last fight | Water and Cold takes 42 to 56 s, Fire and Lightning 44 to 55 s, so Cold isn't the one answer. Its portals were shut at fixed times for this |

**Trade-offs.** Two placed runes now hold a brute for 6.8 s, so a party that keeps soaking and chilling can hold one for much of a fight. In Rain a fully chilled body freezes for 8 s, then about 4 s more. The test wizards don't plan round a freeze, so they show that no fight falls apart, not how much a person gains.

**Rejected.** More than twice: play this first; both numbers are on the Tune panel (F2). Twice as long on wizards too: the harbor's gusts would hold a soaked wizard among goblins for up to 8 s.

**Record.** `freezeBody` in `game/packages/sim/src/hit.ts`; tests in `game/packages/sim/test/status.test.ts`.
