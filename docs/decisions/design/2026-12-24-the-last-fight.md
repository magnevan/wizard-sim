---
status: accepted
date: 2026-12-24
topic: The opening and the battery
---
# The last fight: one portal to learn on, one hauled wide, and Arcane shuts both

**Context.** Arcane has just come to everybody, in the court where the day began, and two portals to the goblins' camp stand in it. The user agreed to pictures of the fight ("Yes, build toward these", 2026-12-24) and had asked for portals, and for casters "so there's some magic to disrupt". Until now goblins came through both at once, and nothing led from one to the other.

**Decision.** From Arcane to the end of the opening's fighting, in this order:

- **The near portal** stands up the plaza with one shaman behind his glass. The view leans a little towards it. It is where the first Arcane goes: the pane bursts, the portal snaps shut, and whoever was halfway through is left standing on our side, staring at where it was.
- **The wide one opens for real.** Two shamans behind the machine haul it from 4.6 to 7.2 u across in 1.7 s, and goblins pour out of it. The view goes there once and comes back; it waits for whoever is casting, because the mouse aims through the camera. It happens too if somebody walks up to that portal first, or if they do nothing for 25 s.
- **Holders first is right, and nobody says so.** Goblins come for as long as a portal is held. With its casters down it hangs there and nobody comes: only Arcane shuts it, and after 8 s Arcane's keys are shown again.
- **The last portal ends it.** It takes its two holders with it, every other pane bursts, and whoever is left is thrown on their back with little health.
- **The sergeant and Bram hold the edges.** She shoves goblins on their backs with her bare hands, he fights with the wooden sword from the yard. One goblin in four goes for them. They never touch a portal, a holder, or the last two goblins, and he kneels for 4 s when he is out of health.
- **Nobody waits for a stuck goblin.** With both portals shut, the last ones give up after 6 s with nobody near them, and after 28 s whatever happens.

**Arcane can't shut the wide portal while it is being hauled.** So much magic pours out of it for those 1.7 s that a held beam shuts it only at the end. Without this, four wizards swept one beam from the near portal to the wide one and the fight was over before anybody had seen it. For the same reason, a portal shut before its rush is out leaves the rest of the rush on our side: shutting it early is still the best move, and you still get your crowd.

**Measured.** Scripted wizards, seconds from Arcane to the end, three seeds:

| Wizards | Arcane at the portal at once | Lightning on the crowd first | The same, slow to think | Casters down first, with Earth |
| --- | --- | --- | --- | --- |
| 1 | 35 to 50 | 35 to 90 | 45 to 80 | 115 to 140 |
| 2 | 30 to 50 | 35 to 50 | 45 to 65 | 65 to 80 |
| 4 | 25 to 85 | 20 to 45 | 30 to 40 | 45 to 50 |

The aim was 60 to 80 s. Scripted wizards aim perfectly and never talk, so people should land nearer to it. A lone one rarely goes down; four go down once or twice.

**Trade-offs.** After 18 goblins (more for more wizards) the camp runs thin and one comes every 4 s. A slow party is never buried, but one that ignores the portal has a dull stretch there. The two at the edges take pressure off a lone wizard as much as off four.

**Rejected.** Goblins through both portals at once: Arcane's first use drowned in it. Leaving the holders alive after the last portal: four shamans standing off with bolts dragged the end out to a minute. The sergeant's shove doing no harm: goblins lay at her feet for good and took up the places of others.

**State.** Played from `?at=court`; numbers in `sim/src/court-fight.ts` (`LAST`). It ends at `RS.over`, where the opening's end begins. The sounds are still to be made.

**Record.** [The opening thread](../../threads/opening.md), [the ring before it](2026-12-24-the-ring-off-its-track.md), [glass and portals](../code/2026-12-24-enemies-hold-magic.md).
