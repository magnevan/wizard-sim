---
status: accepted
date: 2026-12-21
topic: Sim and determinism
---
# Concentration and Bindings are derived from what stands, not stored as pools

**Area:** `game/packages/sim/src/config.ts` (`CASTING`), `world.ts` (`concMax`, `bindMax`, `seats.conc`, `seats.bindCool`, `seats.bindHeld`), `structures.ts` (`tickBindings`, `freeBindings`, `needsBinding`, `bindingSlots`), `cast.ts` (`stylePays`); step 1 of the casting styles ([thread](../../threads/spell-rules-d.md), #148, [idea](../../ideas/casting-styles.md))

## What

Shield and Sigil are no rune pools (`RUNES.max` 0 for both; `runeMax` answers 0 for them). Shield pays in Concentration, one float per seat (`seats.conc`, regen `CASTING.concRegen`, max `concMax`). Sigil pays in Bindings, whose count is `bindMax` and whose state is not stored per slot: what is held is counted from the things that stand (`heldBindings`: devices, the orbital ring as one, an aura, the motes, a weapon or wand), and only the cooldowns are state (`seats.bindCool`, ticks left per slot, 0 none). Each tick `tickBindings` compares the held count with last tick's (`seats.bindHeld`), and every one fewer starts a cooldown of `CASTING.bindCooldown`.

A mode's `runeMax` still answers for the Shield and Sigil ids, in the old units (Shield in runes, converted at `concPerRune`; Sigil as Bindings), so Survive's start and power-ups, the party's campaign pools and the yard's focus keep working through the same hook. Survive's start is `surviveStart` runes of Shield (50 Concentration) and `surviveBindings` Bindings.

## Why

Things end in many places (a glyph's last charge, a turret shot to bits, the weapon's last use, an aura timing out, a dismiss, a death). Releasing a Binding at each would miss one; counting what stands and watching the count fall catches them all and cannot drift from the world. A Binding vacated this tick counts as held until `tickBindings` starts its cooldown (`freeBindings` takes the larger of the two counts), so it cannot be spent again in the gap.

The rates: one old Shield rune is 25 Concentration, so `idleDrain`, `absorbPerHp`, `wardAbsorb` and the `reserve` floor were multiplied by 25 and keep their feel. Everything else is a placeholder from the lead's first pass.

## Trade-offs

- A Binding comes back only after its cooldown, so the old "press Sigil with nothing free: your oldest goes and its rune is at hand" is now a double-tap that frees a Binding 4 s later, not a swap. A new device no longer replaces the oldest.
- A Sigil cast with no free Binding fails like a dry press (a `dry` event, the queue stays). It is checked when the cast starts, not when the key is pressed; only a Sigil press with no free Binding is turned away at the key, because the double-tap dismiss needs it.
- A Shield cast needs Concentration above the reserve but costs no lump at the start (Blink excepted), so a wall's cost is only its drain until per-kind rates arrive (step 2).
- An aura cast on an ally is held by the ally (their `aura` is what is counted), as the Sigil rune was before; the caster's own check looks at the caster's aura. Guards, rock and ice walls hold no Binding yet.
- Rejected: a stored per-slot "holding what" table. It would need every end of a thing to clear its slot. The HUD gets the slots from `bindingSlots`, which derives them.
- The balance harnesses stopped counting Sigil and Shield as runes (`tools/scaling.balance.ts`, `tools/weapon-dps.ts`), so per-rune figures and weapon uptime moved: a spent weapon's Binding takes 4 s to return.

Known gap (review of PR 368): Bindings are counted from what stands, so if one creation ends and another is made on the same tick, the count doesn't change and that Binding skips its cooldown. It is rare and only saves a cooldown; storing each creation's Binding would close it if it ever matters.

An aura cast on an ally (Haste included) is held by the ally: it needs one of the ally's free Bindings, not the caster's (`cast.ts` `stylePays`).
