---
status: accepted
date: 2026-12-23
topic: Visuals and deaths
supersedes: [design/2026-12-13-ward-skin-layer]
---
# An elemental ward is an arc of light over the head, and Life makes you a little bigger

**Context.** The user: "Plain shield is good. Other effects look more like you're suffering from the affliction rather than being protected from the affliction: Water, Fire, frost, lightning, arcane." A Fire ward licked flames up the robe, which is also what burning looks like.

**Decision.**
- Every ward wears the plain ward's thin gold glass skin. A ward with elements adds a glowing half arc over the head in its element's colour, as the user remembered from Magicka. It opens from the middle as the ward goes up, flares when a blow lands, and pales as the caster's Concentration runs low.
- A mixed ward has one arc whose colours flow along it and melt into each other, and so has a wizard who wears [wards from several casters](2026-12-23-wards-from-several-casters.md) (the user: "maybe it can kind of rainbow between them").
- Life has no colour in the arc. Its extra max health shows as a wizard drawn a little bigger (one rune 9 %, never past 20 %; the picture only, they are as easy to hit as before) and as a bar of its own on top of the health bar (the user: "Maybe the extra life should be a bar on top of the health bar or something?"), over the head and in your health panel: framed in gold, dark green while empty, pale green as healing fills it. Over the head it shows for as long as the ward is worn, hurt or not.
- The health bar over a wizard moves up to clear the arc.
- A heal's lent resistance, which is not a ward, keeps its faint tinted skin.

Code: `view3d/fx/ward-arc.ts`, `ward.ts`, `hud-marks.ts`, `painted-hud.ts`.

**Rejected.** Shields floating round the wizard, a glass mantle, panes round the legs ("way too much props"). A shimmering outline in the element's colour: a close second, prettier up close and kinder to the robe's colour, but it gets partly lost behind goblins, and an orange one can still read as burning. A ring at the shoulders, and one at the feet, where auras already mark the floor. The extra health as a longer health bar with a notch: a dark end on a bar reads as missing health.

**Trade-off.** Colour alone names the element, and orange, violet and pink arcs are close enough that a partner reads "warded" sooner than "against what".
