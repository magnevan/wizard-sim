---
status: accepted
date: 2026-12-04
topic: Spell grammar and elements
---
# Caltrops with extra Water or Cold also place real Rain or Freezing fog over the field

**Decision.** When Caltrops (Ice's Place) carry extra Water, the sim also places a **Rain** zone over the field; with extra Cold, a **Freezing fog** zone; with both, both. Each is the Place of that element cast alone with the extra's runes: the same radius as the field, the same life (Rain 7 s + 1 s a Water rune past the first; fog `patchLife` with `lingerPerRune`), and it does what it always does (Rain soaks, douses and finishes a freeze; the fog chills every half second and freezes standing water under it, so Rain and fog together leave ice). Their payload is the extra alone, so the fog's chill and the Rain carry neither Ice nor the other extras. The caltrops themselves are unchanged: they keep their full payload and stab as before (`effects.ts`, the patch case).

**Why.** The user, on the draft where Rain and fog were drawn over the field as looks only (2026-12-04): "Rain and fog should not just be looks, they should make normal rain and fog above the caltrops". The direction was "stack caltrops and the rain / frost fog", so the stack is real: a trap you see is a trap that works.

**Rejected.** Rain and fog drawn over the field without zones (the first draft): what you see would not do what it shows. Taking Water and Cold out of the caltrops' own stabs: the user asked for the stack, not a split.
