---
status: accepted
date: 2026-12-21
topic: Sim and determinism
---
# Arcane's casts: one charge rule, the dispel, the Opening

**Area:** `game/packages/sim/src/cast.ts` (`charges`, `chargeTicks`, `chargingSpec`, `refundUncharged`, the Weapon arm hold), `effects.ts` (`chargeShare`, `selfHit`, the nova and burst), `held.ts` (`opened`, `dispel`), `hit.ts`, `structures.ts` (`putWard`, the aura cast), `config.ts` (`CHARGE`, `DISPEL`, `OPENING`), `view3d/fx/arcane-nova.ts`; step 4a of the casting styles ([thread](../../threads/spell-rules-d.md), #148); builds on [disruption](2026-12-21-disruption.md)

## What

**One charge rule.** A cast charges if it is the Rock or the heal-stone (`spec.charge`, hold Force) or an Arcane nova or burst (hold Weapon with the Arcane runes queued). Full charge takes `CHARGE.fullSec` 0.4 × √n s, n the runes of the cast without its style (0.4 s for one rune, 0.9 s for five). Releasing early spends only the charged share of the runes: `share = minShare + (1 - minShare) × charge`, `minShare` 0.5, so a tap spends half and refunds the rest to the pools (capped at each pool). Strength is the same share: the Rock's `0.5 + 0.5 × charge` already was; the nova's and burst's power is multiplied by it and their radius or reach by `minReach` 0.6 up to 1. The Rock used to charge for a flat 1 s (`RHYTHM.chargeMax`, which now only sets the weapon Heavy).

Numbers: `fullSec` 0.4 and the √n come from the rules text (`CHARGE` in rules-d.js); `minShare` 0.5 is what a tapped Rock always was, so a tap costs what it hits for; `minReach` 0.6 keeps a tapped ring a ring, not a puff.

**Hold state.** The Rock keeps `PHASE.charge` and `chanTicks`. The Arcane arm holds in the existing `weaponArm` (the burst fires on release), which now counts `seats.chargeT` while the button is held and a charging spec is queued; the release stores the fill in `bufCharge`, `startCast` moves it to `castCharge`, which the view reads for the release's size. Both are new state arrays and `attune` is gone, so every state hash moved (golden `198da8d9` to `edf4d006`, mode hashes re-recorded). Walking is halved while charging (`BODY.castWalk`), as for the Rock. The client plays `drawCharge` from `chargeT` (a pseudo-wave whose age is the hold) and the release at `castCharge`; `?archold=` and `?archarge=` still preview.

Not changed: the Ice bow's draw is a weapon blow's (a Strike's startup and stages in hands.ts, paid in uses, not runes), so the rule does not reach it; fixtures (possessed lotus) and turrets never charge.

**Dispel.** Arcane alone (no other element) cast on yourself, or the ally under the cursor (`selfTarget`, as Haste and wards), runs `dispel(target, arcane runes)`: D = `DISPEL.perRune` 30 per rune through `disruptSeat` (ward drain, aura time, weapon uses, imbue; an Arcane coat resists), and a ward or stone armour drops outright when D reaches `STRUCT.wardHp` (60, two runes). 30 a rune is a ward's whole 15-Concentration cushion twice over, 3 s of a 12 s aura, 3 of 6 weapon uses, 60 % of an imbue: one rune takes a layer, two take a ward, and an Opening on the target amplifies it. No damage and no regen; the old sting, Attune regen and vulnerability are gone (`RUNES.attune*`). Mixed Self casts (Arcane with Fire and so on) still hit you with the others, and the dispel lands on you.

**Opening** (its price and its hold on wards are replaced by [Opening a friend](../design/2026-12-23-opening-a-friend.md)). Sigil + Arcane on yourself or an ally stays an aura (a Binding, `STRUCT.auraTime` 12 s) and `opened(w, i)` reads it. While it lasts: `OPENING.regen` 1.5 on the opened wizard's rune regen (a sustained 1.5, not Attune's 2 for 3 s); `OPENING.taken` 1.25 on damage taken; `OPENING.disrupt` 1.5 on D against what they hold; no ward holds: casting it drops the ward they wear, `putWard` fizzles ("Opened") and `stylePays` refuses a ward on them without charging. The glass-cannon aura (×1.3 dealt and taken) is gone with `STRUCT.glassMult`: opening costs and does not pay back extra damage, the regen is the prize.

## Trade-offs and surprises

- **Heal and Life self casts still go on you only**: the rules text says "or an ally" for every Self cast, but the sim only retargets wards, auras and now the dispel. Left for a later pass.
- **A mixed self cast** keeps the old behaviour: the other elements hit the caster, Arcane's dispel lands on them (the target of a mixed cast is always the caster).
- **Refund is fractional** (pools are floats), so a tapped one-rune Rock returns half a rune and the pool shows it. Ghost runes (unpaid at cast time) are not special: the refund is capped by the pool.
- **A tapped Rock costs half a rune and a charged one all of it**, so spamming taps is half-price half-strength and no cheaper per damage; the audit and scaling reports moved a little with the Rock charging in 0.4 s a rune instead of 1 s (`balance-report.json`, `weapon-dps-report.json`: Earth rock +3 %).
- **Dispel's ally target is drawn on the caster** for now; the view draws the dispel at the cast's author.
