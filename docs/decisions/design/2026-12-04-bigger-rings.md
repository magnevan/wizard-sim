---
status: accepted
date: 2026-12-04
topic: Spell grammar and elements
---
# Area rings start bigger: 4.2 u at one rune

The growth a rune was replaced on 2026-12-24: [a spell's ground grows with its runes](2026-12-24-more-runes-more-ground.md). The 4.2 u stands.

**Decision.** Every Area ring (nova) is 4.2 u at one rune, up from 3 u, and still grows 0.6 u a rune: three runes 5.4 u, five 6.6 u. The Earthquake keeps its extra unit (5.2 u at one rune). One number, `SHAPES.novaRadius` (game/packages/sim/src/config.ts); the drawn rings take their size from the sim's burst event, so they grow with it.

**Why.** The user, 2026-12-04, while reviewing the Arcane novas carrying an element: "I also want to increase the base radius of the blasts. Like 3x arcane should be whats there for 1x arcane". Asked whether that meant every ring or only Arcane's, they chose every ring.

**Rejected.** A bigger base for Arcane novas only, which would have made Arcane's ring its own size class.

**Open.** The rings' damage is unchanged, so a one-rune ring now reaches goblins it didn't. No balance report measures ring size, so it needs a feel check in play.
