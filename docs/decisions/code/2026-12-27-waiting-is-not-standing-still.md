---
status: accepted
date: 2026-12-27
topic: Sim and determinism
---
# Enemies who wait stroll and look about, by the clock

**Context.** From play: "Looks a little weird when I can just see enemies stand completely frozen at the edge of my screen". They were being updated. A crew of a stop stands on its places until a wizard comes within its `sees`, 8 to 13 u, and the screen shows about twice that. Only those with a round, a walk or work moved. A band added by the game master was worse: nine bodies on places nearer to each other than they are wide, shoving one another without getting anywhere.

**Decision.** Whoever waits and has no work, round, walk or hiding place idles (`idles` in `trip.ts`, numbers in `TRIP.idles`): every few seconds most of them stroll to another spot by their place, the others stand and look at a mate or about. Guards and those with something heavy keep nearer. Those of the ambush by the cart still don't move (`hides`), nor do war drums, lamps and the bolt cart. Shades walk slowly round their dark lamp. An added band stands wider apart. When they notice somebody is unchanged.

- **Nothing is kept.** Where one goes follows from the clock and which place of which stop it has, so a rollback or a rejoining player needs nothing new.
- **Between walks they stand where they are**, not on an exact spot: in a crowd they'd keep pushing each other off it.
- **Only near a wizard.** Past `shown` u from everybody they stand still, as before. Stops are laid only as somebody comes, so a big land has few of them at a time anyway.
- **Those on a round slow down as they reach their moving spot.** At one pace they stood and walked every other tick.

**Rejected.** Noticing from further off: it would bring a whole land's groups on the party one after another. A stage of half noticing (they look up, then come): the user wants enemy rules to start minimal, and it changes the fights, not only the look. Letting an added band walk the road: the way markers of a wide land can be 200 u apart, so it would leave its place. New idle clips: the walk and the standing clip are there, and it reads without.
