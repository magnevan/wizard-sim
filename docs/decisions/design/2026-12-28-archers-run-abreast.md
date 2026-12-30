---
status: accepted
date: 2026-12-28
topic: Enemies
fights: [archer, shaman, fire pots, drummer]
fights-line: Archers you get away from run after you, and all who shoot come on side by side
---
# Archers run after you side by side

**Decision.** Where enemies hunt (the roads, the foes room, the fights to rate), an archer you get away from runs after you, nearly as fast as you walk (`HUNT.run.caster`). Within about 9.5 u, a little inside their range, they walk as before, so you can still catch one who backs off. Whoever shoots and has you further off than that (archers, priests, fire pots) also comes on side by side, on an arc about you, up to 5 u from the next one (`HUNT.abreast`), closer when they are many. One of them still walks behind each shield goblin or brute.

**Why.** The user, after "Two stones on the field" on 2026-12-28: "I notice that the archers basically just walked after me, have less distance than my beams, and didn't spread out when they needed to chase me, so that's what I eventually utilized to kill them." and "I think archers need to move faster, and they should try to spread out when they chase me as well."

**Measured.** Scripted, `tools/packs/chase.probe.ts`. After 3 to 7 s of running straight away, five archers are 14 u behind instead of 23, and the most that one 2.5 u blast reaches is 1 of them instead of 2.5. When the wizard runs in a circle it is 1.4 instead of 1.8. In "Two stones on the field" the careful script pays 1.6 health bars instead of 1.0 and wins 5 of 10 tries instead of 8. In "A lane between rocks" and "They have not seen you" the difference is within the luck of 10 tries.

**The trade-off.** Running away from archers buys less time. It still buys some: they stop to aim, and you are a little faster. Their reach stays well short of a beam's.

**Rejected.** Faster close by too: nobody could catch one who backs off. A longer reach: the user asked for pace and spread, and shots from off the screen are no fun.
