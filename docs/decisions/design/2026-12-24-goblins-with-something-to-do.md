---
status: accepted
date: 2026-12-24
topic: The opening and the battery
---
# Goblins have something to do until they notice you, and so does the old soldier

**Decision.** Two of the opening's fights stood still wherever nobody was fighting. Now they don't.

- **On the frozen quay** goblins still keep apart and still leave their place when you come within 9 u ([the fights on the frozen bay](2026-12-23-the-frozen-bay.md)). Until then they walk about it, slowly and out of step, hunched against the cold; they stop to stamp and look round, and bend into the gusts. One pries at the fishers' crates by the stair. One that has stopped and sees a wizard within 20 u turns, hops and shakes its fists, so the crowd below has seen you while you're still on the stair.
- **In the burning yard** the goblins with torches no longer wait round the bale they lit. They run and skip to and fro round it, hop and swing their torches ([their new moves](2026-12-24-torch-goblins-slower-with-a-trail.md)), and so you see where the fire goes next. They never run through the old soldier.
- **The old soldier**, once his own bale is out while others burn, catches his breath and points at the nearest fire. When the last is out he bends over coughing, gets his breath back, thanks you as before and walks off to the main gate. No new lines.

**Why.** Pins from the user's playtest, 2026-12-24. The quay: "goblins standing still". The yard: "this event is fun, but its a little static feeling. The goblins just stand still while lighting fire, the person here just stands there frozen after the fire is out".

**Measured** with the same test wizards before and after. Health lost by each wizard on the walk up the quay (mean of 8 runs before, 6 after):

| Wizards | Freeze them, before | after | Just run, before | after |
|---|---|---|---|---|
| 1 | 5 | 7 | 50 | 35 |
| 2 | 6 | 10 | 33 | 30 |
| 3 | 5 | 13 | 30 | 33 |
| 4 | 9 | 12 | 26 | 25 |

Freezing them is still far cheaper than running, by less than it was. It takes as long as before (24 to 26 s), nobody goes down, and never more are out at once.

Seconds to clear the yard, one run each, with the torch goblins' slower pace in the second number:

| Wizards | Blade, before | after | Water sprayed, before | after | Water laid, before | after |
|---|---|---|---|---|---|---|
| 1 | 87 | 96 | 36 | 35 | 26 | 27 |
| 2 | 67 | 69 | 28 | 31 | 23 | 26 |
| 3 | 51 | 55 | 29 | 28 | 25 | 24 |
| 4 | 49 | 54 | 28 | 29 | 24 | 26 |

**Rejected.** Letting those on the quay come at you from further off: when they all came at once they bunched at the stair's foot, one gust chilled the lot and running past was free.

**Record.** Rules and numbers: `BAY` in `sim/src/harbor.ts`, `YARD_FIRE` in `sim/src/yard-fire.ts`. Drawn by `view3d/quay-goblins.ts`, `view3d/torchbearers.ts` and `view3d/yard-fire.ts`.
