---
status: accepted
date: 2026-12-21
topic: Sim and determinism
---
# The Shield rework: general and specific wards, coats as ammunition, the charged wall, the hedge

**Area:** `game/packages/sim/src/hit.ts` (the ward's share of a hit), `guards.ts` (`wardGeneral`), `missiles.ts`, `walls.ts` (`damageWall`, `chargeCap`, `chargeOf`, `magicOf`, `spendCoat`), `wallblow.ts` (`batterWall`, `coatBite`), `structures.ts` (`putWard`, `chargeBurst`, the wall tick), `survive.ts` (Charm), `config.ts` (`STRUCT`), the ward view (`view3d/fx/ward.ts`, `standins.ts`); step 5 of the casting styles ([thread](../../threads/spell-rules-d.md), #148); builds on [what each thing costs](2026-12-21-what-each-thing-costs.md) and [disruption](2026-12-21-disruption.md)

## What

**Wards.** `WARD.mirror` is gone (`WARD` is none / ward / stone). Shield alone on a body is a ward with no elements: a general ward. Every element of a hit on it is cut by `STRUCT.wardSoftens` (0.25) and what it turned away costs `CASTING.wardGeneral` (1) a point of Concentration. A ward with elements resists only those, by rune on the old scale (`wardPerRune` 0.67: 40 / 57 / 67 %), for `wardSpecific` (0.33) a point. A hit that carries a blow (`physical`, `o.blow`, or the melee hit kind) skips a ward entirely; only stone armour meets it. Arcane still meets no ward (its disruption drains the holder: `disruptSeat`). A ward nobody holds (Charm's, `wardBy` -1) wears out on its own `wardHp` cushion instead of draining anyone.

**No turn-back.** The mirror ward and the barrier's reflection are removed from `missiles.ts`; the barrier takes the shot's full damage, not half. Guards' parry is untouched.

**Coats as ammunition.** A coated field segment's `walls.hp` is its coat budget: `coatPerRune` (30) per rune of coat. A bite (`coatBite`) is the coat's elements (not Life, Arcane, Shield) at `fieldBite` scale on an enemy, and spends `coatBite` (3) of the budget: ten bites a rune. Bites happen on the old half-second pulse for anyone touching a segment, and when an enemy shot, beam or blow batters it (`batterWall`, at most one a half second a segment, tracked in the new `walls.bit`). At 0 the segment becomes a plain barrier (`spendCoat`): its elements go, so resistance and the coat lent to team shots go with it. Arcane in a coat adds nothing to the budget's bites and resists disruption while the coat lasts.

**Charged wall.** A rock segment with Arcane in it stores the magic of what hits it (`magicOf`: the payload's plain damage at its scale; nothing if it has Earth in it: a rock is matter, and enemy blows reach `damageWall` with none), up to `chargePerArcane` (40) a rune, in `walls.charge`. `chargeOf` is the fraction for the view (a glow on the stand-in). The killing blow counts. When a segment breaks or is dismissed, `structures.ts` bursts it on the next tick: Arcane damage equal to the charge, full at the wall and half at `chargeRadius` (2.2), with the Arcane disruption, on every body in reach, allies too. Timing out, crumbling away or being pushed out by a newer wall bursts it too (the lead: magic that silently vanishes reads as a bug). A slot with charge waiting is not reused by a new wall.

**Hedge.** A rock segment with Life regrows `hedgeRegen` (3) HP a second a Life rune (never past its crumbling), takes `hedgeBurn` (3) times the damage when Fire is in the hit, and the Life in a rock wall's coat no longer pulses, so no one is healed sheltering. The Arcane in a rock wall's coat no longer pulses either: it is the charge.

## Numbers and why

Each has its one-line why in `config.ts`: 25 % is a cushion, not cover, so Shield alone is the costly general answer and elements the efficient one; 30 a rune and 3 a bite make a coat last about five seconds of one enemy a rune; 40 a rune is about two bolts, so a full one-rune segment is an Arcane bolt volley's worth of burst; 3 HP/s a Life rune mends a rock wall in about 20 s; 3x Fire makes Fire the hedge's answer without a separate status.

## Trade-offs and surprises

- **Segments, not casts.** Coat and charge live per segment, so a ring wears and charges unevenly where it is pressed. It reads as wear, but a ring's burst is eight small ones, and a body beside two segments is hit by both.
- **New state** (`walls.charge`, `walls.bit`) and the ward numbering moved every hash: golden `edf4d006` to `bf8b1806`, mode hashes re-recorded. The audit lists four new inert additions (Life and Arcane on a stone wall): their effects, regrowth and charge, take longer than the audit's probe.
- **The view** only changed where the sim removed something: the mirror ward's reflection flash is gone, and a charged wall glows. The charge burst and the coat running out reuse the generic burst note (`EV.chargeBurst`, `EV.coatSpent`); a dedicated look is for the effects pass.
- **Not done:** enemies still carry no magic to store or bite, a hedge is not harmed by a burning surface, and Survive's Charm ward has no look of its own.
