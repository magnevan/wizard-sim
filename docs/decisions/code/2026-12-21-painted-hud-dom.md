---
status: accepted
date: 2026-12-21
topic: Client and UI
---
# The painted HUD is DOM over the view, and rune keys are a client-side map

*Since 2026-12-29 health, Concentration, the guard and the queue are DOM at the wizard (`self-marks.ts`), and the box is a smaller one: [the screen round your wizard](../design/2026-12-29-the-screen-round-your-wizard.md).*

**Area:** `game/packages/client/src/painted-hud.ts`, `hud-cap.ts`, `hud-style.ts`, `rebind-screen.ts`, `rune-keys.ts`; `hud-core.ts` (`PaintInfo`), `view3d/hud3d.ts`, `menu.ts`, `input.ts`; assets `game/packages/client/public/hud/`, cut by `tools/hud-kit/cut.py`; step 1b of the casting styles ([thread](../../threads/spell-rules-d.md), #148; the look is Magne's pick, concept A)

## What

The rune keyboard, health, Concentration, the Bindings and the spell banner are Astra's painted pieces laid out as DOM (`<img>` and `<div>`s in one fixed box, 1190 x 243 base px) that is scaled as a whole by a CSS transform (a quarter of the window's height at most, 94 % of its width, never under 0.5). The bar of a defence you drive (`device-panel.ts`; the painted HUD hides then), the lessons' prompts and the waves' panels are DOM too; only the marks attached to the world (health bars, numbers) are still drawn on a pixel canvas. `HudCore` still reads the world and hands the painted HUD a small `PaintInfo` (does it show, the banner's runes and title, the queue, the guard); the painted HUD reads the rest (health, Concentration, `bindingSlots`) itself.

Rune keys are a map in `rune-keys.ts` (`RuneKeys`: key letter to element), saved in localStorage; `input.ts`, the caps, the help panel and the key pictures read it. The sim is still given element ids, never keys, so determinism is untouched. The rebind screen (Esc menu, Controls, Rebind runes) swaps two caps by dragging one onto the other.

## Why

- **DOM, not a bigger canvas:** the art is smooth painting, not whole art pixels, so the pixel canvas's integer scale does not suit it. A full-window canvas at device resolution would redraw dozens of large images every frame; DOM images stay on the GPU, and the HUD writes a style only when its value changed (bars in 1/200 steps, pips in 1/8, the sweep of a held aura's time in 1 %). Bars move with `clip-path` and the sweep with a `mask-image` conic gradient: paint only, no layout. A quiet frame is a few dozen comparisons.
- **One scaled box, not a responsive layout:** the pieces are fixed art (the side panels cannot stretch), so the box keeps its shape from a small window to 4K.
- **Cut assets, not the sheets:** the sheets carry a chroma-key background and baked contents (three troughs, three rings). `cut.py` keys them out (flood fill from the border, so purple inside a piece survives; icons with holes are keyed everywhere; the green glows read their alpha from how purple they are) and paints the baked troughs and rings out of the side panels, so the HUD lays out its own bars and as many rings as there are Bindings. WebP with alpha (about 250 KB for 34 pieces) rather than PNG.
- **A swap, not a free remap:** nine keys, nine runes. Dragging a cap onto another swaps them, so every rune always has exactly one key and a half-made layout cannot exist. A saved layout that is not a permutation is dropped for the default.

## Trade-offs

- DOM text and pointer events cost a little in a game page that is mostly canvas; the HUD sets `pointer-events: none`, and the rebind screen only exists while open.
- The painted HUD hides while a defence is driven, so health and Concentration are not shown then (the defence has [its own bar](../design/2026-12-24-a-defences-bar-is-painted.md)).
- The pip colours are the kit's cyan pip turned by `hue-rotate` per element, which is close, not exact; a per-element pip from Astra would replace it.
- The menu's Controls list reads the key map; the gamepad rows name pad buttons, and pads do not use the map.
- A guard in your hands (no Binding yet) is a small chip over the left panel, not part of Astra's concept.

Rejected: drawing the painted pieces into the existing pixel canvas (they would be quantised to art pixels); a canvas HUD at device resolution (redraws every frame; its text would not match the DOM's); a free key remap with duplicates (a rune with no key).
