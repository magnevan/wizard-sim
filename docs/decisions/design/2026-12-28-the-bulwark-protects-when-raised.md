---
status: accepted
date: 2026-12-28
topic: Weapons and guards
---
# A held shield stops blows when you raise it, not because you carry it

**Decision.** Carried, the Bulwark (Shield + Earth), the Mirror buckler, the Rime kite and the Spike kite each stop a tenth of blows, arrows and rocks. The Bulwark used to stop half of them from every side, and a quarter of Fire and Cold as well (that part is gone); the other three stopped a quarter. What the elemental shields stop of elements stays, and a raised shield blocks what it did, but what gets past it (the sides and back, blows on a shield that lets melee through) now meets only the tenth. Mixed elements add their shares: Earth with two Ice stops about 18 %.

The user asked for shields to be nerfed severely (chat, 2026-12-28). A log of their game the night before, read by another session, has them writing: "I used a bulwark armor and it seemed super OP. How much passive damage reduction does it give?" and "is there a tuning param for this?". There was none. A first version left the Bulwark at a quarter; shown that, they wrote "I'm a little worried a quarter is still high", and picked "A tenth, for all four shields" over nothing at all and over the quarter.

**Why.** The cut applied to every blow from every side, without raising the shield, for no Concentration and without wearing it down. It also stacked with a ward: a plain ward and a Bulwark together let through an eighth. Health lost in 20 s by a wizard who stands still and does nothing (mean of 4 runs):

| | 8 goblins | 4 archers | 6 goblins, 2 archers, a brute |
|---|---|---|---|
| No shield | 290 | 457 | 557 |
| Bulwark carried, at a half (before) | 142 | 229 | 318 |
| Bulwark carried, at a quarter | 213 | 343 | 476 |
| Bulwark carried, now | 255 | 411 | 572 |
| Mirror buckler carried, before | 218 | 343 | 418 |
| Mirror buckler carried, now | 261 | 411 | 501 |
| Plain ward alone | 163 | 320 | 453 |
| Bulwark and ward, before | 35 | 126 | 207 |
| Bulwark and ward, now | 129 | 288 | 478 |
| Bulwark raised, before | 88 | 137 | 176 |
| Bulwark raised, now | 159 | 233 | 317 |

**In the Tune panel (F2)** every guard's carried protection is a knob now, under Weapons & guards (`guardStops`), written as the share it stops. The guard on your arm shows first.

**Heals with Earth** still lend what they did. That used to be read from the Bulwark's row; it has its own table now (`LENDS` in guards.ts), so tuning a guard doesn't change heals.

**Rejected.**
- Nothing at all while carried, which the agent recommended (you'd have to raise a shield to be protected by it). The Bulwark carrier then lost 635 in the mixed pack.
- A quarter: still a lot of protection for no effort, and it multiplies with a ward.
- Less HP on the block: raising it is a choice that slows you to a crawl and stops you casting, which is a fair price.

**What to watch.** Nothing knocks a Bulwark carrier back, so standing still beside a brute costs them more than carrying nothing (572 against 557 above): the brute keeps hitting. For a player who moves, that is a real strength. An Earth hit's chance to floor you follows what the shield stops, so carriers are floored more often than before. The Spark ring still makes blows hurt a quarter more.

**Measured** with scripted wizards. Nobody has played it yet.
