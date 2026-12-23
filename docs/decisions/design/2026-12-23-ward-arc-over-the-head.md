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
- A mixed ward has one arc whose colours flow along it and melt into each other (the user: "maybe it can kind of rainbow between them").
- Life has no colour in the arc. Its extra max health shows as a wizard drawn a little bigger (one rune 9 %, never past 20 %; the picture only, they are as easy to hit as before) and as a segment of its own on the health bar over the head.
- The health bar over a wizard moves up to clear the arc.
- A heal's lent resistance, which is not a ward, keeps its faint tinted skin.

Code: `view3d/fx/ward-arc.ts`, `ward.ts`, `hud-marks.ts`.

**Rejected.** Shields floating round the wizard, a glass mantle, panes round the legs ("way too much props"). A shimmering outline in the element's colour: a close second, prettier up close and kinder to the robe's colour, but it gets partly lost behind goblins, and an orange one can still read as burning. A ring at the shoulders, and one at the feet, where auras already mark the floor.

**Trade-off.** Colour alone names the element, and orange, violet and pink arcs are close enough that a partner reads "warded" sooner than "against what".
