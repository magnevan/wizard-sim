---
status: accepted
date: 2026-12-28
topic: Enemies
---
# Archers run after you side by side

**Decision.** Where enemies hunt (the roads, the foes room, the fights to rate), an archer who is out of range runs, nearly as fast as you walk (`HUNT.run.caster`). In range they walk as before, so you can still catch one who backs off. Whoever shoots and is out of range (archers, priests, fire pots) also comes on side by side, on an arc about you, about 5 u from the next one (`HUNT.abreast`).

**Why.** The user, after "Two stones on the field" on 2026-12-28: "I notice that the archers basically just walked after me, have less distance than my beams, and didn't spread out when they needed to chase me, so that's what I eventually utilized to kill them." and "I think archers need to move faster, and they should try to spread out when they chase me as well."

**Measured.** Scripted, `tools/packs/chase.probe.ts`. After 3 to 7 s of running straight away, five archers are 14 u behind instead of 23, and the most that one 2.5 u blast reaches is 1 of them instead of 2.5. In "Two stones on the field" the careful script loses 1.5 health bars to archers instead of 1.0 (10 tries each) and wins as often, 8 of 10.

**The trade-off.** Running away from archers buys less time. It still buys some: they stop to aim, and you are a little faster. Their reach stays well short of a beam's.

**Rejected.** Faster in range too: nobody could catch one who backs off. A longer reach: the user asked for pace and spread, and shots from off the screen are no fun.
