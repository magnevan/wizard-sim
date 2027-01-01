---
status: proposed
date: 2027-01-01
topic: Enemies
fights: [shaman, cult priest, necromancer, walls-of-fire, frost-and-glass, who-heals-whom, the-gravedigger]
fights-line: In New combat only, each caster has one job, priests and necromancers too, and they run to keep up
---
# The five jobs of enemy casters, built into New combat

**Decision.** [The five jobs](2027-01-01-a-job-for-each-caster.md) the user picked are in the real game behind the knob `casters.trades`, which New combat turns on; the normal game's casters are as they were. Shamans and priests cast by the element they have, and a necromancer calls up the dead.

- **Fire**: the ground cracks along a line of 9 u across the way you run, and a second later it burns for 4.5 s. Going through it costs a Fire rune's hit and sets you alight.
- **Frost**: a cloud creeps after the nearest wizard for 8 s, at half a wizard's pace. Inside it you walk at 0.6 of your speed, and after a second it hurts, 6 health a second.
- **Mender**: mends only those with 100 health or more while there is one about, about 18 health a second. A wizard who steps into the beam gets it instead.
- **Glass**: a pane 7 u wide walks before the archers, or before the others if there are none. It stops in front of a wizard and never goes through one.
- **Necromancer**: calls up one fallen skeleton or knight at a time, 2 s each with 4 s between, at half their health, and 7 dead on their feet at most. When he falls, the dead within 30 u with no other necromancer near drop.

A hit of 12 breaks off a cast but leaves what is already there. Arcane undoes all of it. They run at up to 5 u/s when left behind. On the roads, those with rules of their own (the warded necromancers) keep them.

**Four fights** to meet them in are new in the fights room: Walls of fire, Frost and glass, Two bruisers and a healer, The gravedigger.

**Why.** Measured with the scripted wizard at the user's level, 8 goes at each fight by New combat's rules. Health bars lost, casters as they were and with one job each:

| Fight | As they were | One job each |
|---|---|---|
| Walls of fire | 0.17 | 0.31 |
| Frost and glass | 0.40 | 0.72 |
| Two bruisers and a healer | 0.13 | 0.46 |
| The gravedigger | 0.80 | 1.16 |
| Won | 32 of 32 | 31 of 32 |

So casters now cost something, and no fight became hopeless. With 8 goes the spread in one fight is wide (0.1 to 1 bar in Walls of fire), so the table says which way it went, not exactly how far.

**Costs.**
- A fight heavy in dead gets much harder with a necromancer behind it: two knights and six skeletons go from 11 wins of 12 to 3. One knight and four or five skeletons is a fair company for him.
- New combat is another set of rules now, so the trial's old ratings stay under "New combat, casters as before", and the next play session counts an older rating only for fights with no caster in them.
- The two trials that add weapons to New combat still have casters as before, so that what is rated by them stays comparable.

**Rejected.**
- *The dead get up as fast as in the fights with that rule* (1.1 s a call, 1.6 s between, 0.7 of their health): won 1 of 8.
- *A mender who mends anybody*: on small ones it is undone by the next burst, and it is hard to see what he is for.
- *A ring on the ground round the frost cloud*: the user finds such rings harsh, so the mist itself shows how far it reaches.

**Record.** `game/packages/sim/src/trades.ts` (`TRADE` has the numbers), the looks in `game/packages/client/src/view3d/caster-look.ts`, the fights in `game/packages/sim/src/challenges/casters-1.ts`. Stills: `?shot=trade-fire`, `-cold`, `-life`, `-shield` (each also `-priest`) and `trade-bones`.
