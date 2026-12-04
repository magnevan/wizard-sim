---
status: accepted
date: 2026-12-04
topic: 3D view
---
# Carried Arcane novas: the glyphs in arcane-nova.ts, the blast left to the element's own ring

**Decision.** An Arcane nova or burst carrying Fire, Cold, Water, Steam or Lightning is drawn in two parts. The element's own ring or burst (fire-wave.ts, cold.ts, water.ts, steam.ts) draws the blast. `ArcaneNovas` (arcane-nova.ts) draws the rest: the glyph circle in the element's design, stamped at full size on the release frame and burning out the element's way; Arcane's afterimage rings, pop, runes and sparks in the element's colour; and, under the lab's `?archold=`, the glyph circle forming at the feet while charging. Arcane's sigil and shell give way to the element's blast; the knob `3d.arcane.carried.shell` 1 brings the shell back, tinted.

**Why.**
- The bursts' predicates (`isFireBurst`, `isColdBurst`, `isWaterBurst`) now ignore an Arcane bit in the mask, as `isSteamBurst` already did. The sim names an Arcane + Fire Shift+LMB "Arcane burst" with look Arcane, so without this it fell to the stand-ins; the element's own burst is the blast the user asked for ([design record](../design/2026-12-04-arcane-carried-rings.md)).
- The glyph colours stay at or under about 1. Brighter values tone-map to white on the pale paving, which bleached Fire's glyphs to cream in the first frames.
- The glyph circles are painted textures (`content/generated/fx/glyph-<element>.jpg`, Codex, glowing on black so brightness is the mask), not drawn in the shader. The user on the first, procedural draft: "the ground runes are waay too boring and basic. looks absolutely amateurish compared to the concept". The shader only spins, flashes, tints and burns them out; the procedural circle stays as the fallback if a texture is missing. JPEG, as there's no alpha: about 300 KB each against 1.3 MB as PNG.
- With the lab's `?archold=`, a ring or burst carrying Arcane is dated to the release (`heldTicks`, ring-shape.ts; the record keeps its cast tick for rewinds), or the element's blast went off at the start of the charge.
- A second decal, not the Arcane circle's: the charge needs the caster's gauge and the forming glyphs at once.

**Open.** Lightning's Area carrying Arcane is a `nova` with no built blast (its stand-in ring still draws). In the lab the element's ring plays at the sim's cast, so with `?archold=` it fires before the drawn release; the game has no held Area until rule set D.
