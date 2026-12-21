---
status: accepted
date: 2026-12-21
topic: Spell grammar and elements
---
# A plain Shield ward on yourself softens goblin blows and arrows too, by a quarter

**Decision.** A general ward (Shield alone on yourself) softens physical damage the way it softens magic: enemy melee, wizard weapon blows, and an arrow's or bolt's physical part all land 25 % lighter (`STRUCT.wardSoftens`), and what the ward turned away costs its holder Concentration at the general rate, a point for a point (`CASTING.wardGeneral`). A specific ward (Shield with elements) stays magic-only: blows and arrows pass it. Stone armour is unchanged. Knockback is unchanged.

**Why.** Against mostly-melee goblins a ward that did nothing read as broken. Picked on a card by Magne: "Yes, soften blows 25 % too". Specific wards and stone armour stay the focused picks: a specific ward for one element, slabs for blows.

**Consequences.** Replaces the rule in [the shield rework](../code/2026-12-21-shield-rework.md) that a blow skips every ward. Code: `softenBlow` in `hit.ts`, used by enemy melee (`enemies.ts` `strike`) and weapon blows (`blows.ts`); elemental and arrow hits go through the same ward step in `applyHit`. Owning notes: [elements](../../world/elements.md), [the Shield sigil](../../current-state/shield-sigil.md).
