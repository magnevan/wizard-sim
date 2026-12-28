---
status: accepted
date: 2026-12-28
topic: Weapons and guards
---
# The Bulwark protects when you raise it, not just because you carry it

**Decision.** Carried, the Bulwark (Shield + Earth on the arm) stops a quarter of blows, arrows and rocks. It used to stop half of them, and a quarter of Fire and Cold as well; that part is gone. What it does raised is unchanged: a wide block that stops melee too, with 160 HP.

The user asked for shields to be nerfed severely (chat, 2026-12-28). A log of their game the night before, read by another session, has them writing: "I used a bulwark armor and it seemed super OP. How much passive damage reduction does it give?" and "is there a tuning param for this?". There was none.

**Why.** The half applied to every blow from every side, without raising it, for no Concentration and without wearing the shield down. It also stacked with a ward: a plain ward and a Bulwark together let through an eighth. Health lost in 20 s by a wizard who stands still and does nothing (mean of 4 runs):

| | 8 goblins | 4 archers | 6 goblins, 2 archers, a brute |
|---|---|---|---|
| No guard | 290 | 457 | 557 |
| Mirror buckler, carried | 218 | 343 | 418 |
| Bulwark carried, before | 142 | 229 | 318 |
| Bulwark carried, now | 213 | 343 | 476 |
| Plain ward | 163 | 320 | 453 |
| Bulwark and ward, before | 35 | 126 | 207 |
| Bulwark and ward, now | 71 | 240 | 383 |
| Bulwark raised, before | 88 | 137 | 176 |
| Bulwark raised, now | 132 | 197 | 264 |

Raised, the difference is what comes from the sides and back, and what lands after it breaks (after 5 to 6 s against everything but the goblins).

**The other guards** keep their numbers. None stops more than a quarter of blows, and what they stop of an element is something you choose for one kind of enemy.

**In the Tune panel (F2)** every guard's carried protection is a knob now, under Weapons & guards (`guardStops`), written as the share it stops. The guard on your arm shows first. F1, with its numbers shown, says what the one you carry does about blows.

**Heals with Earth** still lend what they did. That used to be read from the Bulwark's row; it has its own table now (`LENDS` in guards.ts), so tuning a guard doesn't change heals.

**Rejected.**
- Nothing at all while carried: the Bulwark would then protect less than the Mirror buckler until raised, and it already costs walking speed.
- Less HP on the block: raising it is a choice that slows you to a crawl and stops you casting, which is a fair price.

**What to watch.** An Earth hit's chance to floor you follows what the guard stops, so a Bulwark carrier is floored more often than before. Nothing knocks you back while you carry it. Standing still beside two brutes that is bad for you (they keep hitting); for a player who moves it is a real strength, and it wasn't touched. The Mirror buckler, one Shield and never worn down, now protects as well as the Bulwark until you raise it.

**Measured** with scripted wizards. Nobody has played it yet.
