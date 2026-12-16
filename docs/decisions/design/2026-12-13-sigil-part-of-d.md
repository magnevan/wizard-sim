---
status: accepted
date: 2026-12-13
topic: Spell grammar and elements
---
# Rule set D's Sigil part is built ahead of the rest

**Context.** The spell effects thread ([spell-effects-3d](../../threads/spell-effects-3d.md)) reached Sigil while the game still ran rule set C, so the effects were being drawn for spells D had already cut (the Double, the stored spell). The user: "Let's update the effects based on the latest spells and remove the old references", and, asked how far, chose "Sigil part of D". The rest of D (the casting styles, Concentration and Bindings, Steam, disruption) waits for its own steps in [spell-rules-d](../../threads/spell-rules-d.md).

**Decision.** The game's rules (`tools/spell-atlas/rules-c.js`) take D's Sigil changes from the [spell pass](../log.md#2026-11-27-spell-pass-the-shift-casts-swap-haste-replaces-the-double-world-spells-on-shiftspace-glyphs-get-charges):
- **Haste** is Sigil alone on Self, on you or the ally under the cursor: an aura with no elements, ×1.4 walking, wind-up and recovery (`STRUCT.hasteMult`). The Double is gone.
- **The Lightning aura** is Sigil + Lightning on Self: each half second an arc jumps to the enemy within the aura's radius, the wettest first, then the nearest (`STRUCT.shockAura` a Lightning rune).
- **The Lens** is Sigil alone on Force, planted at the cursor like a turret. The stored spell is gone, and its HUD chip with it.
- **Glyphs have charges:** one per element rune in them (at least one), re-arming `STRUCT.glyphRearm` s after each goes off; the glyph goes when the last is spent.
- **The snare glyph** is Sigil alone placed away from you (D had it as proposed, the user leaning yes): whoever steps on it is held in place for `STRUCT.snareTime` s, with no damage. It was built so that pure Sigil Place still does something once the Lens left it. If it reads wrong in play, it's the easy one to take back.

Devices still bind a Sigil rune: Bindings are a later step of D.

**Not in this step.** Damaging auras hitting friends, the Opening aura (Arcane), the Arcane glyph that waits for magic, and the plain blade (pure Sigil conjure stays the sculpting wand). Each belongs to its own step of the rules thread.

**Effects.** The Double's and the stored spell's 3D effects are removed. Haste's streaks now key on Haste, not on Lightning. The Lightning aura's arcs, the Lens planted by Force and the glyph charges get their look in the effects thread.
