---
status: accepted
date: 2026-12-28
topic: Balance and tuning
---
# Runes come back at half a rune a second

**Decision.** `RUNES.regen` is 0.5 runes a second, shared by all pools, down from 0.8. It holds wherever a mode doesn't set its own (`CAMPAIGN.regen` is still 0.25).

**Why.** The user played the roads at 0.5 through the Tune panel and tunes by it: "The regen is now 0.5 runes / s, not 0.8" (2026-12-28). The game's own number was still 0.8, so anybody without that setting, and every test and measurement that didn't set it, played another game. An empty set of seven runes now takes 14 seconds to come back, not 9.

**What moves with it.** On the pack bench, fights at 0.5 last about twice as long as at 0.8, and enemies who outlast your opening runes (a brute, a shaman who mends) matter ([what each role brings](../../explorations/2026-12-28-what-each-role-brings.md)). The opening, Survive, the Sanctum, how fast the battery's guns fill and how often a Sigil turret casts use the same number, and haven't been tuned for it: scripted wizards lose about a third more health in the harbor's last fight, and four of them go down about four times instead of once ([issue 1059](https://github.com/magnevan/wizard-sim/issues/1059)).

**Rejected.** Setting it for the roads alone: two numbers for one resource would have to be learned twice.
