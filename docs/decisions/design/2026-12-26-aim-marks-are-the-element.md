---
status: accepted
date: 2026-12-26
topic: Visuals and deaths
---
# A spell's aim mark is made of the element that is coming

**Context.** The user's playtest notes, 2026-12-26: "We should also work on making the players targeting circles a bit more subtle and maybe more thematic rather than harsh colors." They were a flat dark ring and a coloured fill in every element, with a crosshair and a line to the wizard in the player's team colour.

**Decision.** The user picked "the element itself" over a drawn chalk line and a soft shade on the floor. No line is drawn: the edge of the area is embers, rime, ripples, leaves, threads of current, grit and stones, wisps, splinters of ice, vapour, the lip of a glass wall, or written signs for Sigil. The middle stays empty. It holds for every mark a player makes:
- placed circles, glyphs and drawn walls, with a pinch of the element at the exact spot where the crosshair was;
- held bursts: a ring on yourself, a cone whose far edge is full and whose sides fade toward the caster, a lane;
- a held rock's splash, and whoever a healing spring would reach.

A friend's marks show at about half strength. A wall that can't be paid for keeps its broken red line. The line from the wizard to the cursor is gone.

**Trade-off.** A ragged edge is a little less exact than a line; its outer side is kept crisper than its inner one, so the true reach can still be read. Mixed spells show only their leading element, except a glass wall, which has what it carries along its foot.

**Rejected.** Chalk line with small signs (the clearest edge, but still a line drawn on the floor); a soft shade (the quietest, lost on grass).

**Built as.** One floor strip per mark in the batch's aim buffer, one shader (`view3d/fx/aim-mark.ts`): two draws however many marks show, no more scene nodes than before. The pattern is fixed to the mark, so it rides with the cursor, and it dims with the hour as warnings do. The marks are tested as if they lay 0.3 u nearer the camera, so a step or slab over them doesn't hide them; the [pass through what covers the floor](../code/2026-12-03-aim-preview-overlay.md) stays, but faint (0.14), so runes and arcs aren't painted over whoever stands there.
