---
status: accepted
date: 2026-12-22
topic: Spell grammar and elements
---
# An Ice ring grows by 70 % a rune, once

**Decision.** Each extra Ice rune adds 70 % of the first rune's damage to the Ice ring, the Ice burst, the Ice orbitals and the ring a Blink leaves, as it does for Arcane. Before, the bonus was applied twice. One Ice hits as hard as it did.

| Ice runes | Ring damage before | Now |
|---|---|---|
| 1 | 32 | 32 |
| 2 | 65 | 54 |
| 3 | 106 | 77 |
| 5 | 207 | 122 |

Before resistances. Their chill, and anything an added element does in them, shared the extra growth, so those shrink by the same share. Chill now grows evenly with the runes.

**Why.** The steeper growth was an accident, not a choice ([#524](https://github.com/magnevan/wizard-sim/issues/524)). An Ice costing two runes (a Water and a Cold) is already paid for in its base damage, `DAMAGE.ice` ([log, 11 November](../log.md#2026-11-11-spell-audit-step-3-ice-hits-like-two-runes-a-dense-shotgun-caltrops)). The user, 22 December: "Oh then let’s just fix it".

**Trade-off.** Deep Ice rings lose up to 41 % of their damage (five Ice). If they feel weak in play, raise `SHAPES.iceBlast`, which lifts every depth alike.

**How.** `oneShotBlast` in `game/packages/sim/src/effects.ts` gives Ice a flat bonus, since the hit itself already grows it.
