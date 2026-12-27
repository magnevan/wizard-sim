---
status: accepted
date: 2026-12-27
topic: Enemies
---
# Every ordinary group has somebody who stops a runner

**Decision.** Where enemies hunt (the roads through the wilds and the foes room; `HUNT` in `sim/src/config.ts`), on top of [running isn't winning](2026-12-26-running-is-not-winning.md):

- **Who has swung goes on after you** at its full run when you are out of its reach (`HUNT.after`), where it used to crawl for almost a second.
- **Goblins, skeletons, cultists and grabbers catch up faster** (`HUNT.run`). Up close they still walk, and the big ones still run slower than you.
- **Skeletons leap.** From a few steps off a skeleton crouches and leaps at where you are going (`charge` with `leaps` in `archetypes.ts`). There is no mark on the ground, as for every small enemy. Each waits its own time between two, so a group doesn't leap as one.
- **Most goblin groups on the roads have a grabber from the start**, in place of an ordinary goblin, and so have most of the crews a game master can send. A party that keeps losing at a stop meets fewer enemies there, and grabbers are among those who may stay at home.
- **Grabbers and chargers aim ahead** of a walker (`HUNT.lead`), as archers do. A turn beats them. A grabber, and a skeleton about to leap, also keep running while they get ready: a grabber who stood still for it could only catch somebody already beside him.
- **Whoever is caught is pulled in** over a tenth of a second, in every mode, where they used to be at the grabber's other side at once.

So each family has its own way to stop you: goblins grab, the dead leap, the cult's bruisers charge.

**Why.** Magne, 2026-12-26, after an evening on two big lands: "running away to regen is just too powerful", and "there was only one fight that was challenging, and it was because grabbers made it hard to run away". Of ways to stop it, among others: "Really fast enemies that lunge" and "Enemies that grab you".

**Measured** with a scripted wizard who only walks away along a road for 25 s, enemies 5 to 7 u behind, ten starts each. Health lost a second, on average and in the luckiest run: five goblins 5.2 and 0.4 before, 6.5 and 2.4 now; six skeletons 4.6 and 0.4, now 7.0 and 3.2; the cult 3.5 and 0.3, now 6.6 and 2.0; three goblins and a grabber 2.5 and 0.2, now 4.7 and 3.4, held for 9 of the 25 s instead of 4. The script doesn't cast, blink, turn or break free, so this says that running straight costs something every time, not how hard a fight is.

**Rejected.** Regen that slows while you are chased: Magne, "That feels weird". Faster still (goblins at 7 u/s): it bites harder, but leaves no room to run at all, and running should stay a good move.

**Left to others.** Places that lock you in, summoners and things to protect are encounter design, not the enemies' own.
