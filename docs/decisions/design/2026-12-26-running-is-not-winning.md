---
status: accepted
date: 2026-12-26
topic: Enemies
---
# On the roads, running is a good move but not a win

**Decision.** On the roads through the wilds (and in the foes room), and nowhere else:

- **Melee enemies run after you.** They walk up close as before, and run once you get away from them. A goblin's run is a little faster than your walk; big ones run slower than you.
- **Some cut you off.** Half of the runners make for where you are going, so a circle has a way across it. Nobody runs ahead of a wizard who comes at them.
- **A blow follows you** while it winds up, so one begun in reach lands on who just keeps walking, whichever way. Shields and wards, a push, Blink, or killing or freezing them first are the answers, not sidestepping: Magne, the same day, on enemy hits: "I don't think dodging is a big part of this game". Every melee enemy does it, whatever pace it runs at (`step`). A shield goblin or a wheel bearer turns slowly, so walking round one at arm's length still beats it. A brute's slam, with or without the archer, is the big, announced blow: it comes down where you stood, and you can walk out of its circle. Aiming it ahead of a walker was tried and dropped: it missed most walkers all the same, and let off whoever stopped.
- **Archers and priests aim ahead** of a walker, [as far as the walls let them walk](../code/2026-12-28-aim-ahead-by-the-walk-they-get.md). A turn beats them.
- **Bodies stand their ground.** You go round an enemy instead of shouldering it aside, and a big one never gives way. A close ring holds you. A knock, a hop, Blink, Bulldoze or a kill opens it, and one that lies on the ground can be walked past.
- **Bulldoze is the way to push.** Sigil + Earth on yourself (or from a friend) walks you straight through: enemies make all the room, big ones half. Magne, the same day: "Not being able to push enemies tracks. There's a self buff that lets you push."
- **A fight left far behind gives up.** Once the party is far from the place a fight began and everybody still chasing is far from every wizard, they go home. When somebody comes near that place again, all of them are there, busy as before. In a land you can wander, everyone you ever woke otherwise kept following for good, piled up over a long walk and used the room other fights need. `TRIP.loses` in `sim/src/trip.ts`; the town of the shades keeps its own rules.

**Since then** [enemies that stop a runner](2026-12-27-enemies-that-stop-a-runner.md): faster runs, a leap, more grabbers, and no crawl after a blow. So the old behaviour also takes `after: 0.3` and no leap (`charge` of the skeleton).

The numbers are `HUNT` in `sim/src/config.ts`, the rules `sim/src/hunt.ts`, and every number is in the Tune panel under "Running from enemies". `hold: 0`, `lunge: 0`, `cut: 0` and `lead: 0` with the runs at walking pace give the old behaviour.

**Why.** Magne, 2026-12-26, after a second road with less regen and a dearer Blink: "It was still really trivial. think the core problem is to some degree just that I can outrun basically everything, so it easy to just run. I also never really get blocked in, because I seem to bump enemies away so its hard to get overwhelmed." A wizard walks 5.5 u/s, a goblin 3.2 and a brute 1.8. A goblin also stands still for 0.6 s to swing, so not even a faster one would have hit a runner.

**Measured** with a scripted wizard who only walks a circle for 40 s and never fights back, from nine starting places. Before, it outlived five goblins and a cult pack of six every time. Now five goblins take the first 100 health in 9 to 36 s from eight of the nine, and the cult pack in 7 to 29 s from all nine. The script never turns away from a ring, blinks or pushes, so this shows only that the circle is no longer safe, not how hard a fight is for a person.

**Rejected.** Slowing the wizard down: running should stay fun. Faster enemies alone: they would still stop to swing.

**Where not.** The opening and Survive use the same enemies and were tuned without this. They keep the old rules until it has been played.
