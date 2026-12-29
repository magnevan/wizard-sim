---
status: superseded
superseded-by: design/2026-12-29-numbers-from-an-evening
date: 2026-12-28
topic: Balance and tuning
---
# Runes come back at half a rune a second

**Decision.** `RUNES.regen` is 0.5 runes a second, shared by all pools, down from 0.8. It holds on the roads, in the wilds, in the test rooms, Survive and the Sanctum. In the opening a wizard's own runes keep 0.8 until its fights are retuned (`CAMPAIGN.openingQuick`, 1.6 times the number everywhere else), and the infirmary and battery started by themselves keep their 0.25 (`CAMPAIGN.regen`).

**Why.** The user played the roads at 0.5 through the Tune panel and tunes by it: "The regen is now 0.5 runes / s, not 0.8" (2026-12-28). The game's own number was still 0.8, so anybody without that setting, and every test and measurement that didn't set it, played another game. An empty set of seven runes now takes 14 seconds to come back, not 9.

**What moves with it.** On the pack bench, fights at 0.5 last about twice as long as at 0.8, and enemies who outlast your opening runes (a brute, a shaman who mends) matter ([what each role brings](../../explorations/2026-12-28-what-each-role-brings.md)). Survive, how fast the battery's guns fill and how often a Sigil turret casts use the same number, and haven't been tuned for it. The guns fill at 0.5 in the opening too.

**Why the opening waits.** You have one or two runes of each element there and its fights were built at 0.8. Measured at 0.5 with the opening tests' scripted wizards: the bend above the quarry takes one wizard about 50 seconds instead of 14, and two with only Fire and Lightning never win it; in the harbor's last fight they lose about a third more health, and four of them go down about four times instead of once ([issue 1059](https://github.com/magnevan/wizard-sim/issues/1059)). Claude's call, easy to change: the cost is that your runes slow down where the opening ends and the roads begin, until it is retuned.

**Rejected.** 0.5 in the opening at once: its fights break. 0.8 everywhere: it isn't what the user plays and tunes by.
