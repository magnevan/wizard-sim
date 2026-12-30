---
status: accepted
date: 2026-12-29
topic: Spell grammar and elements
fights: [spells]
fights-line: Charged Arcane rings and bursts hit for about a quarter less
---
# A charged Arcane burst hits about as hard as anyone's

**Decision.** Fully charged, an Arcane ring hits for 2.25 times its runes instead of 3, and an Arcane burst for 1.7 instead of 2.4. A tap keeps its 0.9 for half the runes (0.7 as a burst). The placed Arcane blast (Shift + left click) keeps its 1.8. Damage to one still body for one rune, and for four:

| | Before | Now | Lightning, for comparison |
| --- | --- | --- | --- |
| Arcane burst | 21.6, 99.4 | 15.2, 69.9 | 16, 73.6 |
| Arcane ring | 27, 124.2 | 20.3, 93.2 | 20, 92 |
| Arcane blast, placed | 16.2, 74.5 | 16.2, 74.5 | 16, 73.6 |

The number counts for everything mixed in, so Arcane with Fire falls by the same share. Disruption goes by the form's number too, so a burst strips less magic.

**Why.** The user, after an evening in co-op: "arcane bursts were probably too powerful. I ended up using this a lot, because I was so rune constrained that the extra "bang" for your buck was very important, the charge isn't that big of a deal. At least on the shift+right. On shift+left its a pretty big downside, so may keep that one stronger". The charge bought half as much again for every rune in the spell. The same change lets you cast the ring from [further off your feet](2026-12-29-a-wider-zone-for-the-ring.md), and runes come back faster, so both forms on that button come down.

**Trade-off.** Charging now pays for the disruption, a fuller use of the runes than a tap (a quarter more for each), and little extra damage. Arcane is the choice against magic, not for everything.

**Rejected.** Raising the placed blast, which nobody asked for; a longer charge, since the walk it costs isn't felt; lowering only the burst, when the ring on the same button was stronger still.

**Code.** `SHAPES.arcaneFull` and `arcaneBurst` in `sim/src/config.ts`; the table is `sim/test/spell-table.test.ts`.
