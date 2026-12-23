---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# The grey flame room's volleys are counted, not flown

**Context.** `#flame` now plays the whole [shield fight](../design/2026-12-22-shield-fight.md) in grey: the well, the crossing, the cart. It keeps the heap, the stampers and the pane's cracks of [its first version](2026-12-22-flame-grey.md); the first heap, the brute and the lone archers are gone.

**Decision.** A volley is a clock in `w.flame.state`. At each rank's tick every wizard on the open stretch who has no pane over them (`shelter`: up to 4 u south of it) takes one hit, and every pane out there costs its owner the same Concentration, however wide ([why](../design/2026-12-23-shield-walls-anywhere.md)). The arrows on screen are drawn from that clock and stop at the glass; the sheltered ground is marked while a volley is due. No cast is closed: a wizard who Blinks across the ditch is out of the volleys, the archers fight them there, and with no archer left no volley is called.

**Why.** Real arrows were tried in a throwaway script: a volley wide enough to matter took 114 of the 256 missile slots, and a hit depended on the gaps between arrows. Counted ranks cost nothing and are the same for everyone.

**Numbers.** Four ranks of 40 over a second, a shout every 4 s with 2 s of warning (2.6 for the first). One volley leaves 40 of 200 health; two put you down. At 30 a rank a straight walk survived and reached the cart sooner than somebody using glass. The archers stand 11.5 u out because Fire's Place reached them when the ditch lay 2 u further out. Stampers aim mostly at the part of the cart one pane covers; spread wider, the pane made no difference.

**Falling in the open.** Alone, you get back up once a step by yourself ([healed back from below zero](../design/2026-12-22-healed-back-from-below-zero.md)). Not on the open stretch while the volleys come: there the crossing starts over. With that free rise a scripted wizard walking straight across reached the cart in 14 s, against 19 s behind glass; without it, never in 90 s. Friends can still heal each other up out there.

**Rejected.** A strip that follows the party: walking out of it was easier than planting.
