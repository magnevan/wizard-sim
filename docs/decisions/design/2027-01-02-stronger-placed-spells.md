---
status: proposed
date: 2027-01-02
topic: Balance and tuning
---
# A trial with stronger placed spells

**A trial, off by default.** Two more entries in the switch of [the Blink trials](2026-12-31-a-blink-priced-by-distance.md), in the fights to rate: "Stronger placed spells" on today's rules, and the same on top of [New combat](2027-01-01-new-combat-as-one-switch.md). The normal game doesn't change, and the user decides whether any of it stays.

- **Wider.** What you place on the ground to harm lands 1.35 times as wide, by hand or from a glyph: fire, rain, fog, the Arcane blast, the geyser and the Lightning strike. Caltrops, steam clouds, springs and heals stay as they are, and so does everything that enemies place, enemy wizards' spells too. The aim mark and the help panel show the new size.
- **Fire lands harder.** A Fire patch hits in full as it lands, not at half.
- **Mixed Arcane glyphs wake for anybody.** Today a glyph led by Arcane sleeps until somebody who holds magic steps on it, also when it carries Fire and Lightning. In the trial only a glyph of Arcane alone still does.

**Why.** The user (chat, 2027-01-02): "I wonder if we should buff some place effects. I feel like i use it rarely". In 30 of their recorded fights 24 of 394 casts were harmful placed spells or glyphs, and 17 of those were one spell, a placed Arcane blast with Fire. Their two glyphs of Lightning, Arcane and Fire never went off, though many enemies stood on them: none held magic, and nothing on the screen says why.

**Measured.** One cast in the same 24 moments of four fights, by New combat with a scripted aim: the damage within 12 s over what the fight does without it, the mean of a wizard who runs and one who stands still. The best of several aims for each, so read it as an order, not as what a player gets.

| Spell | Burst | Ring | Placed: today | trial | Glyph: today | trial |
|---|---|---|---|---|---|---|
| Fire | 158 | 219 | 127 | 203 | 61 | 114 |
| Cold | 49 | 75 | 79 | 106 | 55 | 80 |
| Water | 39 | 60 | 13 | 14 | 10 | 11 |
| Earth | 101 | 181 | 102 | 124 | 54 | 73 |
| Lightning | 61 | 166 | 53 | 72 | 25 | 33 |
| Arcane | 99 | 156 | 106 | 120 | 17 | 17 |
| Water + Cold (caltrops) | 194 | 239 | 244 | 244 | 196 | 196 |
| Arcane + Water | 186 | 218 | 151 | 181 | 23 | 116 |
| Lightning + Arcane + Fire | 399 | 305 | 254 | 307 | 42 | 287 |

(The little that Arcane-led glyphs do today comes from a glyph placed at your own feet, which becomes orbitals.)

**Costs.**
- A mixed Arcane glyph is no longer a trap only for casters, which was its own trick ([elements](../../world/elements.md)). Arcane alone keeps it.
- Fire placed on the ground passes its burst in this measure, so Fire may gain the most, and it is already a favourite.
- Water barely moves. Rain is there to soak, and its number doesn't show that.

**Rejected.**
- Widening caltrops too: they went from 244 to 326 and beat every other placed spell, and they already beat their burst.
- Every patch landing in full: fog gained most from it (130), without anybody asking for more from Cold.

**Record.** `PLACED` in `game/packages/client/src/trial-rules.ts`; the knobs are `shapes.placeWide`, `shapes.patchHit` and `structures.glyphWake`.
