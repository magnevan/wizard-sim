---
status: accepted
date: 2026-12-23
topic: Spell grammar and elements
---
# A mixed-in rune counts in full, a doubled rune counts 1.2

**Decision.** Every extra rune of a spell's lead element adds 1.2 times the first rune's damage (`COMBAT.formScaling`), in every cast: sprays, beams, rings, bursts and placed spells. A rune of another element adds a whole rune, as before. A Rock keeps its own steeper curve (`rockExp`), weapons keep theirs ([deep weapons](2026-12-22-deep-weapons-beat-wide.md)), and Life counts every rune in full.

**Why.** The user noticed that the flamethrower gained little from more runes, and wanted the feeling of "wow check out the 2 rune flamethrower". A doubled rune used to add 0.7 of the first (sprays about n^0.8) while a mixed-in one added 1, so the damage rule favoured mixing. Statuses grow with runes, so a small splash of an element is a small effect, not a free one. A rune is now worth a rune wherever it goes, with a small push toward depth. On 1.2, the user: "1.2 sounds right".

Damage to one target, a hold of 2.5 s, at 1 to 4 runes (`npm run scaling`):

| | Before | Now |
|---|---|---|
| Flamethrower, burn included | 42 / 71 / 98 / 122 | 42 / 92 / 140 / 187 |
| Arcane beam | 41 / 68 / 95 / 122 | 41 / 89 / 136 / 182 |
| Lightning arc | 42 / 71 / 101 / 130 | 42 / 92 / 143 / 193 |
| Fire ring | 34 / 55 / 76 / 97 | 33 / 73 / 112 / 152 |

Fire's own changes are in [the new burn](2026-12-23-burn-from-fire-alone.md). An Ice rune lent to a held heal follows the same rule: each extra Ice heals 1.2 of the first (was 0.7), and an Ice costs two runes.

**Rejected.** Diminishing returns, to reward many different casts: the shared rune regen and the full pools at a fight's start already do that. Taxing mixed-in runes, as weapons do: mixing would feel like a penalty, most of all early on, when pools are one rune deep. 1.5 a rune: depth would win too clearly.

**Open.** Glyphs get both a charge and power from each rune, so this makes deep ones steeper still, and a ward's first rune does nearly all its work. The user is holding both for a later talk.

**Record.** Thread "Decide how spells scale with runes", 2026-12-23. Replaces the spray curve in [the playtest numbers](2026-12-23-playtest-numbers.md) and the 70 % in [the Ice ring](2026-12-22-ice-ring-grows-once.md).
