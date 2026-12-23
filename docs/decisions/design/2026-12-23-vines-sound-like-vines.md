---
status: accepted
date: 2026-12-23
topic: Sound
---
# Vines are chopped, not killed

**Decision.** A blow, plain or with an elemental weapon, on the road's thorns, a well's vine knots or a bramble plays a chop. When it gives way there is one lower chop, then a wooden clack and rattle. A spell that only burns, soaks or freezes it plays that element's landing and no chop.

**Why.** Magne, after a playtest: "Annoying for sounds on thorns". They played the hit for a body, and a goblin's growl and a punch when they fell.

**Open.** These are recordings the game already had, because no new sound goes in before Magne has heard it. Astra made a set for this by ear, three chops and two breaks with falling twigs, which waits for his yes.

**How.** `composeVineHit` and `composeVineBreak` in `game/packages/client/src/audio/recipes.ts`; `PLANTS` and `struckBy` in `director.ts`.
