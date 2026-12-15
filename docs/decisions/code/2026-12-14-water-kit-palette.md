---
status: accepted
date: 2026-12-14
topic: 3D view
---
# The stand-in kit draws Water in its card's colours, and real effects don't borrow its flat lines

**Context.** The user kept rejecting the same "terrible blue line" on Water: on Rain's landing, the old Mist aura's reach line and the trident's Sweep ("I'm not sure if it's being utilized for some sort of template, but I'm tired of rejecting it, because it always looks bad"). All three come from one place. The stand-in kit (`view3d/fx/standins.ts` `palOf`, drawn through `standins-batch.ts`) colours each element from the shared pixel ramp in `art/px.ts`, and for Water that is royal blue `#1a5ec0` with a navy `#163a7a` rim. The kit draws hard ribbons and rings: a dark tint stroke under a lighter glow, which reads as a solid blue line with a dark edge. Rain's landing drew it because the stand-in notes didn't hand Rain to `water.ts` (fixed the same day: `isWaterRain`). The others drew it because real effects (`weapons.ts`, `sigil-body.ts`, `guards.ts` and more) borrow the kit's ribbons, rings and colours.

**Decision.** Water's entry in the kit's palette is overridden to its card in [spell look](../../systems/spell-look.md#water) (white foam `#e8fbff`, pale aqua `#7cc8dc`, deep teal `#2f7f96`), so every stand-in and every effect that borrows the kit loses the royal blue and navy at once. The shared ramp in `art/px.ts` is left alone: the HUD and rune icons use it. And a rule for new effect work, in `view3d/fx/CLAUDE.md` and the [VFX workflow](../../vfx-workflow.md): a real effect doesn't draw a reach line, trail, outline or ring with the kit's flat strokes; it draws them in its own material, or not at all.

**Why.** One change removes the colour everywhere it was borrowed; the rule stops the shape coming back in the next round.

**Rejected.** Fixing each effect one by one: the user had already rejected it several times in different effects, which is the sign of a shared source. Changing the shared ramp: it also colours the HUD.

**Consequences.** Kept effects drawn partly with the kit in Water's colours (the Mist aura's reach line, the Tide shield's parts) are paler and tealer than when they were kept. The trident's Sweep ring is still a line, now teal: it goes back to Codex to be drawn as water.
