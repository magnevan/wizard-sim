---
status: accepted
date: 2026-12-22
topic: Spell grammar and elements
---
# Steam mixed into another element's blast adds no multiplier of its own

**Decision.** Fire's one-shot blast multiplier goes to a spell that Fire or Steam leads. With Steam mixed into an Earthquake or Earth burst it no longer applies, so the Earth hits as it would with any other rune beside it, then takes Steam's usual 0.8.

| Earth runes, with Steam | Earthquake before | Now | Plain Earthquake |
|---|---|---|---|
| 1 | 70 | 35 | 32 |
| 2 | 128 | 53 | 55 |
| 3 | 197 | 71 | 77 |

Measured on a straw dummy, the hit before any burn. The Earth burst drops by the same kind of share (one Earth 79 to 40, three 223 to 80). The geyser and orbitals with Earth leading, and orbitals with Lightning leading, used the same multiplier and lose it too.

**Why.** It was an accident ([#531](https://github.com/magnevan/wizard-sim/issues/531)): the check asked whether a spell held Water and Fire, not whether Steam led it. The extra Earth runes counted twice, as Ice's did ([Ice rings grow once](2026-12-22-ice-ring-grows-once.md)). The user, 22 December, asked for it to be fixed along with the Life ward.

**Trade-off.** Earth with Steam was by far the strongest close hit. It now hits below Earth with Fire, and from two Earth runes below plain Earth too, because Steam's 0.8 covers the whole hit while its Water and Fire add little. What Steam buys is its burn and coats, not damage.
