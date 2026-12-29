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
- Life has no colour in the arc. Its extra max health shows as a wizard drawn a little bigger (one rune 9 %, never past 20 %; the picture only, they are as easy to hit as before) and on the health bar, over the head and in your health panel: a thick gold rim round the bar for as long as the ward is worn, so it shows while there is no extra yet, and gold laid over the bar as the extra fills (the user: "Maybe an extra golden bar on top of the original? And a thicker special rim so it’s still visible when you don’t have extra life?"). Over the head it shows for as long as the ward is worn, hurt or not. In the panel both are Astra's painting (leaves and a small heart at the rim's ends), after the user found the first, drawn in code, lacking "the polish of the astra ui".
- The health bar over a wizard moves up to clear the arc.
- A heal's lent resistance, which is not a ward, keeps its faint tinted skin.

Code: `view3d/fx/ward-arc.ts`, `ward.ts`, `hud-marks.ts`, `painted-hud.ts`.

**Changed 2026-12-24.** A ward of Fire alone draws its arc at about 60 % strength and in a slightly softer orange, after the user's pin "fire ward line is too strong" (they meant the look). In the opening's golden light it was the brightest thing on screen. The other elements and mixed wards are as they were.

**Changed 2026-12-29.** A ward of Life alone no longer wears the gold skin, and the rim fades once the extra health is spent ([record](2026-12-29-life-ward-without-the-skin.md)).

**Rejected.** Shields floating round the wizard, a glass mantle, panes round the legs ("way too much props"). A shimmering outline in the element's colour: a close second, prettier up close and kinder to the robe's colour, but it gets partly lost behind goblins, and an orange one can still read as burning. A ring at the shoulders, and one at the feet, where auras already mark the floor. The extra health as a longer health bar with a notch: a dark end on a bar reads as missing health. The extra as a small green bar of its own above the health bar: the user didn't like it.

**Trade-off.** Colour alone names the element, and orange, violet and pink arcs are close enough that a partner reads "warded" sooner than "against what".
