---
status: accepted
date: 2026-12-13
topic: Menus, UI and onboarding
---
# The help panel comes back in 3D, with one live preview

**Decision.** F1 (or the "?" button, or D-pad up on a gamepad) slides out the help panel on the right edge, as the pixel game had it ([the 2026-11-06 record](../../explorations/2026-11-06-help-panel.md)). It shows one row per cast gesture with what your queued runes will do, or your hands' moves when nothing is queued. Shift+F1 turns the numbers on. Above the rows sits **one** live 3D preview, which casts the chosen row at a dummy: the row under the mouse, else the one you're casting, else the last one clicked. D-pad left and right pick the row on a pad. The cancel note, the first few cancel toasts and the first-session "F1" hint came back with it. The rows, keys and text come from `help-model.ts`, ported unchanged apart from the text pass in [plain spell text](2026-12-13-plain-spell-text.md).

**Why.** The user asked for the panel back after the port dropped it. Asked how to show the spells, they chose one live 3D preview over five small ones (one per row, as the pixel panel had) and over text only. One preview fits a 3D cast at a size you can read, costs one small scene, and still shows any row on demand.

**Rejected.**
- A preview in every row: five 3D scenes a frame, each too small to read a 3D effect.
- Text only: the pixel panel's previews were what made it more than the Esc menu's Controls list.

**Record.** `game/packages/client/src/help-panel.ts`, `help-preview3d.ts`; how the preview shares the renderer: [code record](../code/2026-12-13-help-preview-shared-renderer.md).
