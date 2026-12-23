---
status: accepted
date: 2026-12-23
topic: Sound
---
# Vines are chopped, not killed

**Decision.** A blow, plain or with an elemental weapon, on the road's thorns, a well's vine knots or a bramble plays a chop into woody stem, one of three. When it gives way the stem cracks and twigs fall, one of two. A spell that only burns, soaks or freezes it plays that element's landing and no chop.

**Why.** Magne, after a playtest: "Annoying for sounds on thorns". They played the hit for a body, and a goblin's growl and a punch when they fell. Astra made the new sounds by ear.

**Open.** Magne asked for the fix but hasn't heard these yet. By Astra's own ear the twigs land convincingly, but not clearly on stone. To swap one, replace its file in `game/content/audio/sources/made/` and run `npm run audio:bank`.

**How.** `composeVineHit` and `composeVineBreak` in `game/packages/client/src/audio/recipes.ts`; `PLANTS` and `struckBy` in `director.ts`.
