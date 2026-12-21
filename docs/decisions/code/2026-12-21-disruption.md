---
status: accepted
date: 2026-12-21
topic: Sim and determinism
---
# Disruption: Arcane acts on held magic by amounts, and Expose is gone

**Area:** `game/packages/sim/src/held.ts` (`heldMagic`, `disruptSeat`, `disruptDevices`), `walls.ts` (`disruptOf`, `disruptShare`, `wardCoat`, `damageWall`), `hit.ts`, `effects.ts` (`disc`), `missiles.ts`, `config.ts` (`DISRUPT`); step 3 of the casting styles ([thread](../../threads/spell-rules-d.md), #148, [exploration](../../explorations/2026-11-28-spell-ramifications.md) cards c-expose and c-arcane-shield); builds on [step 2](2026-12-21-what-each-thing-costs.md)

## What

A hit's disruption D is Arcane's share of the runes in it (Shield and Sigil are styles, not runes) times its plain damage, so Arcane + Fire disrupts half of pure Arcane. Arcane's damage is untouched: it still ignores wards as before, and D comes on top. All numbers are `DISRUPT`, the lead's first pass:

- **Barrier, coated field, ward** (Concentration): the holder loses `shield` 0.5 x D (1.0 first, halved by the lead so archer bolts don't erase shields) on top of the per-kind drain, because shields are weak to Arcane. An Arcane coat divides it by 1 + 0.67 a rune (40 / 57 / 67 % less, as an elemental ward resists). A mirror ward turning an Arcane shot back pays the same.
- **Turret:** `turretHp` 60, which is new (a device had no HP and nothing harmed it); it loses D. **Glyph, orbital ring:** one charge per `perCharge` 15 D, at least one. Both only from a burst (`disc`: rings, blasts, bursts, a glyph's own explosion) that reaches the device and was not cast by its owner; a beam or a missile passing through does not.
- **A wizard hit by Arcane:** a conjured weapon loses a use per `perUse` 10 D (a 16-damage bolt: one), an aura or Haste `auraSecPerD` 0.1 s a point, an imbue `imbueCut` 2 % a point.
- **Out of reach:** rock and ice walls, stone armour, caltrops, burning, wet. A solid wall takes the damage only.

`heldMagic(seat)` is the registry: everything a seat pays for that Arcane can reach, derived from what stands (nothing stored), for tests and the HUD. Motes are in it; nothing disrupts them yet.

Expose is removed: `bodies.expose`, `STATUS.expose` / `exposeMult`, the 30 % extra damage on blows and structures, and the `exposed` inspect line. A hit with Arcane in it still ignores wards (`hit.ts`), so an Arcane + Fire hit ignores a Fire ward too, as before.

## Choices and surprises

- **Devices are hit by area, not by body.** The sim has no way for a beam or missile to strike a device, and enemies never aim at one; a burst that reaches it is the one honest hit. Step 4's dormant Arcane glyph is the proper device trap.
- **`dv.life` holds the turret's HP** (it was unused). Integer: a hit costs `ceil(D)`.
- **Archers' bolts are Arcane** (one rune, 16 damage): each one now drains a warded or barrier-holding wizard 16 Concentration extra, 20 with the barrier's own 0.25. That is the first thing a player will feel, and it makes Shield weak against the Archer. Tune `DISRUPT.shield` first.
- **A one-rune Arcane beam at a barrier** drains about 16 + 4 + 0.75 = 21 a second against a regen of 10 (about 9 s from full); two runes (27 a second of damage) take it down in under 4 s. Arcane is now the shield-breaker the exploration wanted; it is not yet gentle.
- **Friendly fire:** an ally's ring strips your ward and your devices (not its caster's own). The exploration left this open; it stays.
- The state hash moved for every mode and the golden replay (the `expose` buffer is gone from the state, `golden.json` 6de346d9 to 34889cd9, `mode-hashes.json` re-recorded); the browser check agrees. The balance bot's Survive numbers moved with them (`balance-report.json`); the audit, weapons and scaling reports did not.
- Not changed: `rules-d.js` already read "Expose is gone", so its audit has nothing new. The Atlas page's draft table still shows C's Expose (step 7).

Review notes (PR 372):
- A weapon's lost uses carry a remainder between hits (`seats.useDebt`), so a beam's trickle of disruption costs uses too.
- An Arcane coat on a mirror ward resists the disruption of a shot it turns back, as on other wards.
- Friendly fire stays: an ally's Arcane burst disrupts your devices, as it hurts you.
- On a body D is taken from the damage after resistances; on a barrier or mirror ward from the payload before them (they have no resistances of their own).
