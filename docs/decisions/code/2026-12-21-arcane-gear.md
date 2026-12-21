---
status: accepted
date: 2026-12-21
topic: Sim and determinism
---
# Arcane in devices and gear: the dormant glyph, Siphon, the Prism, Arcane weapons and guards

**Area:** `game/packages/sim/src/held.ts` (`holdsMagic`, `strippable`, `siphonTarget`, `siphon`, `disruptSeat`), `structures.ts` (the glyph tick), `hands.ts` (`specialTick`), `guards.ts` (`prismRaised`, `walkMult`, `RES_TABLE`), `hit.ts`, `blows.ts`, `config.ts` (`SIPHON`, `DISRUPT.blow`, `ARMS.prismBlock`, `ARMS.siphonMult`); step 4b of the casting styles ([thread](../../threads/spell-rules-d.md), #148); builds on [disruption](2026-12-21-disruption.md) and [Arcane's casts](2026-12-21-arcane-casts.md). The rules are in [elements](../../world/elements.md) (Arcane, "In devices and gear"; the Prism).

## What

- **Dormant glyph.** A glyph or line glyph whose lead element is Arcane skips any body for which `holdsMagic` is false. `holdsMagic(w, i)`: a seat that wears a ward, aura or Haste, an imbue or a conjured weapon (`strippable`), or pays for something in `heldMagic` other than turrets and glyphs (motes, an orbital ring, a held field, a ward on another). Then it goes off as the Place spell as before, so its blast damages and disrupts as an Arcane hit. Charges are unchanged.
- **Siphon.** `specialTick` for the wand: `siphonTarget` is the nearest other wizard to the cursor within `SIPHON.range` 7 u of you that `strippable` holds something. On a target, every `SIPHON.every` 0.1 s it disrupts the target by `SIPHON.perSec` 20 D a second (a 2 D chunk, so an aura's rounding to ticks still loses time) through `disruptSeat`, which now returns the D that met something to strip; that times `SIPHON.runePerD` 0.05 is shared among your keyed pools that are not full. You walk at `auraWalk` 0.5 while it holds a target. On nothing, you are rooted and regen is +50 % (`ARMS.siphonMult` 1.5, half the old Attune's x2; the old x4 and the wand-element focus (`siphonFocus`) are gone). Uses still cost 1 a second.
- **Prism.** `RES_TABLE` loses its -0.25 physical weakness. While raised (`prismRaised`: its Defend is held) `hit.ts` multiplies the Arcane part of a hit by `1 - ARMS.prismBlock` (0.8 blocked) before resistances, so the damage and the disruption taken from it both fall (D is taken from the damage after resistances). Carried, it still resists Arcane by 1 (50 %). The Capacitor and the Lance are untouched.
- **Arcane on weapons.** `weaponBlow` adds `DISRUPT.blow` 0.5 x the blow's physical damage x Arcane's share of the weapon's runes as D on a wizard, on top of the payload's own (which a blow lands at `ARMS.blowPayload`).
- **Arcane on guards.** The existing mix (half the Prism row a rune, all at 2) already gave Arcane resistance, and with the Prism's physical weakness gone it brings nothing else. Because D comes from damage after resistance, it resists disruption too. No raised block, and Arcane has no bite.

Numbers: `SIPHON` 20 D a second takes a ward's 60 HP in about 5 s at `DISRUPT.shield`, an aura's 12 s in 6 s and a weapon's 30 uses in 15 s; 0.05 runes a D makes about 1 rune a second while stripping, above the +0.4 a second of +50 % regen so the target is the better use and the idle mode the weaker, as the rules text wants. Prism 0.8 is the lead's "blocks 80 %". Blows 0.5 is "a little": a 6-damage staff blow adds 3 D.

## Trade-offs and surprises

- **No enemy holds magic yet**, so today Siphon on a target and the dormant glyph only meet wizards: in co-op Siphon strips an ally's ward (friendly fire stays, as for disruption), and an Arcane glyph is inert in Survive until enemy casters exist. `holdsMagic` and `strippable` are the one place to teach them.
- **A held field alone wakes a glyph but is not siphoned**: `strippable` covers what `disruptSeat` strips, and fields are hit through walls.
- **The Prism's block has no facing**: raised from any side. The beam stop (`guardBeam`) is still front-only.
- **Guards are not in `heldMagic`**, so a Prism wearer alone does not wake a glyph.
- No state array moved: the golden and mode hashes are unchanged. `audit-report.json` reorders its tied additions; the balance, weapon and scaling reports did not move.
- Needs VFX or SFX: a dormant glyph waking, the Siphon beam to a target and the gain into the pools, a raised Prism turning Arcane away, an Arcane blow's disruption.
