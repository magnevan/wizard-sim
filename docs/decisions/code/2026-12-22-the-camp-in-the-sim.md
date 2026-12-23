---
status: accepted
date: 2026-12-22
topic: Sim and determinism
---
# The camp's sleepers are bodies at the foot of their cots, in a list of their own

**Context.** The people on the infirmary's cots were scenery. Now every spell that heals must reach them ([design](../design/2026-12-22-heal-the-whole-camp.md)), and one Life must finish one group.

**Decision.** `sim/src/camp.ts` has a list of its own, `CAMP`, beside `PATIENTS` and `WAYSIDE`, with its state in `w.inf` (`newCamp`), so late joiners and rollbacks get it with everything else.

- **The body stands at the foot of the cot.** A cot is solid: a beam stops at it and nobody can walk up to its middle. The body is `CAMP_IS.foot` from the middle and wide enough to take in the lower half of the bed. The client draws the person on the cot (`BodyFx.off`, `lift` and `lean` in `view3d/camp.ts`) and moves them off it as they get up. A test holds the list to the scene's cots.
- **A lit tent's row is one target for a spring**, by a mode hook, `Mode.zoneReaches`: asked only for a body outside the zone's circle, so no other room pays for it and springs elsewhere are unchanged. `springFinds` answers the same question for the wizard about to place one.
- **The crowd use the wizard's path field.** `EnemyRules.allyPost` may give a seat with the spot (`Post`); then `steer` leads round what is in the way. Walking straight, one of them stood for good behind a crate of bandages. While somebody from the road sinks they stay where they are, or they would stand in the beam's way.
- **The crowd never hold a wizard up** (`Mode.givesWay`): one who walks into them shoves them aside, and passes through where they can't move. With one of them wedged between a crate and a tent pole, a bot stood behind them for 14 s while a soldier sank.
- **What a wizard has been shown** is a bit for each cast and seat (`w.inf.taught`), set by what they healed, not by which prompt they saw: a spring that reaches two of a row, or two of a group mended at once. A ring that clips two cots teaches nothing.
- **A save doesn't keep the camp.** Picked up past it (somebody from the road is in `w.party.saved`), everybody in it is well; otherwise the camp starts over.

**Measured** in `#opening` with bots that walk straight to the next group and react after 0.5, 1 and 2.5 s, from the well free to the whole camp well:

| Wizards | Bram | The three rows | The walking hurt | The camp | Both sinking saved by |
|---|---|---|---|---|---|
| 1 | 5 to 7 s | 11 to 53 s | 11 to 19 s | 40, 43, 53 s | 32, 34, 43 s |
| 2 | 5 to 7 s | 10 to 24 s | 17 to 22 s | 20, 21, 24 s | 36, 38, 42 s |
| 4 | 6 to 8 s | 9 to 13 s | 7 to 9 s | 11, 11, 13 s | 39, 40, 43 s |

Bots know where everybody is, so players will be slower. With `PATIENT.sink` at 10 s the slowest bot alone lost one of the two sinking, and with 12 too; at 14 it saves both.

**Rejected.** Moving the cots closer, so that a spring's own circle covers a row: the row would look like a pile, and the lit line between the beds already says they belong together. Putting the bodies on the cots: they are pushed out by the cot's edge every tick, and a beam never reaches them.
