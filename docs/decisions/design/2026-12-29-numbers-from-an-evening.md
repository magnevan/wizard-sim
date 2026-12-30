---
status: accepted
date: 2026-12-29
topic: Balance and tuning
fights: [archer, runes, spells]
fights-line: Arrows hurt less (20 to 16), runes come back faster (0.5 to 0.6), freezes are a quarter shorter, the Life aura heals more
supersedes: [design/2026-12-28-half-a-rune-a-second]
---
# Numbers from an evening of two on the roads

**Decision.** What two players tuned while they played becomes the game's own, everywhere:

| | Was | Is |
|---|---|---|
| The aura of Life, health a second for each Life rune in a pulse (`structures.regenAura`) | 2 | 5 |
| Health a second that somebody out of health sinks by (`sink.rate`) | 0.05 of their most | 0 |
| An archer's arrow (`enemy.caster.damage`) | 20 | 16 |
| How long a freeze holds, at the least chill and at full (`status.freezeShort`, `status.freeze`) | 6 to 10 s | 4.5 to 7.5 s |
| Runes that come back a second, shared (`runes.regen`) | 0.5 | 0.6 |

In the opening a wizard's own runes keep 0.8 a second until its fights are retuned ([issue 1059](https://github.com/magnevan/wizard-sim/issues/1059)). That is now a number of its own (`campaign.openingRegen`), so tuning the roads leaves the opening alone. The battery's guns and turrets fill at 0.5 as before (`campaign.guns`).

**Why.** The user, 2026-12-28, after the evening: "Regen aura should be much stronger, since it binds a sigil", "We made it so you don't lose any life when down, felt better", "Archers are very powerful now and might need a nerf, they were consistently the hardest enemies", "We nerfed freeze by about 25%"; and of the runes: "Maybe we can buff rune regen a bit too. It was maybe a little harsh." It was "fun kind of tough", so nothing else gets easier until they have played again. 0.6 is Claude's number.

**Trade-offs.**
- Out of health you stay as deep as you fell, so a friend has all the time in the world. A later fall in the same step still starts deeper, and the last one is the floor, so falling again and again still puts you out.
- Freezes are shorter in the opening too, where Cold is taught. The payoff, breaking what is frozen, has less time: in the harbor's last fight three test wizards with Cold lose about a quarter more health each (158, from 128 on the average of eight runs).
- An empty set of seven runes takes 12 seconds to come back, 14 before.

**Rejected.** 0.8 on the roads again: long fights stopped mattering there. Softer archers still: they should stay the ones you deal with first.

**Record.** It changes numbers of [a one-rune freeze pays off](2026-12-24-a-one-rune-freeze-pays-off.md) and [healed back from below zero](2026-12-22-healed-back-from-below-zero.md), whose rules stand.
