---
status: accepted
date: 2026-12-21
topic: Sim and determinism
---
# What each thing costs: rates per kind, and matter holds a Binding

**Area:** `game/packages/sim/src/config.ts` (`CASTING`), `cast.ts` (`lumpOf`, `stylePays`), `structures.ts` (`needsBinding`, `bindingSlots`), `walls.ts` (`heldBindings`, `stoneCasts`, `damageWall`), `hit.ts`, `missiles.ts`; step 2 of the casting styles ([thread](../../threads/spell-rules-d.md), #148, [idea](../../ideas/casting-styles.md)); builds on [step 1](2026-12-21-concentration-and-bindings.md)

## What

Concentration (100) is worth about a player's HP, so the rates read as damage trades: a general ward `wardGeneral` 1 per point it turns away, a specific ward `wardSpecific` 0.33 per point it absorbs, a barrier a lump `barrierLump` 15 at the cast (it needs Concentration above reserve + lump) and `barrierBlow` 0.25 per point of a blow. These replace the step-1 `STRUCT.wardAbsorb` and `absorbPerHp` (which were old Shield-rune rates times 25). Idle drains and the reserve are unchanged.

Rock walls, ice walls, stone armour and guards hold one Binding while they stand (`heldBindings`), so step 1's cooldown logic frees it after the cooldown however it ended. A Shield cast that makes one needs a free Binding or fails dry (`stylePays`).

## Choices

- **One rock or ice cast is one Binding**, not one per segment: segments of a cast share a birth tick (`stoneCasts`). A second cast is a second Binding.
- **Stone armour is held by its wearer**, as an aura is, so armour cast on an ally needs the ally's free Binding. A new guard replaces the old and needs a Binding only when none is held.
- **The general ward is today's Mirror ward** (Shield alone on Self; it turns shots back). It absorbs no damage, so the rate applies to the shot's plain damage (`payloadDamage`) when it turns one. The Shield rework (step 5) replaces the mirror; this keeps the rate meaningful until then. Melee and burn against it are not charged.
- Survive's start of one Binding means one of glyph, turret, wall, armour or guard at a time until power-ups; the Yard's free buckler counts as held.
- The bot only plans Shield + Earth with a free Binding.
- Mode hash trails for survive and survive-long moved (Shield + Earth casts now fail dry sometimes); the Sanctum golden hash did not.

Review notes (PR 370):
- The barrier and Blink lumps are paid when the wind-up starts, like the cast's runes: a broken wind-up loses them too.
- Pressing Sigil twice with no free Binding recalls only Sigil creations (devices, the weapon or wand). Walls, stone armour and guards are freed by dismissing them (double-tap Shield over a wall) or when they end.
- The Yard's free buckler is a guard, so it holds a Binding like any guard.
- Stone armour has no timer: it holds its Binding until it breaks or is dismissed.
- `stoneCasts` counts a seat's wall casts in one pass over the walls (it runs every tick for the HUD, the bot and the Binding cooldowns).
