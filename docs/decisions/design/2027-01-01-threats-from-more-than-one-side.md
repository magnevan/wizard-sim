---
status: proposed
date: 2027-01-01
topic: Enemies
---
# Threats from more than one side: archers who surround you, and three small fights

**Decision.** For the user to try, off in the normal game:

- **Archers surround you**, a trial rule in the fights room. As in [archers read a circle](2027-01-01-archers-read-a-circle.md), and archers run to places all the way round you (`hunt.ring`), round where you will be in 1.5 s (`hunt.before`), instead of side by side in one arc. Shamans, priests and whoever else keeps back walk and stand as before.
- **Three fights** of 14 to 17 enemies for one wizard: five archers with more archers and skeletons arriving from both sides, skeletons and knights all round you, and a front of knights and archers whose sides close later.

**Why.** The user (chat, 2026-12-31): "you need a variety of kinds of challenges to make a fight tough." ... "if you are able to just put the enemies in a ball, or line so all threats come from one direction it seems you're already half way to winning." ... "Archers are the clearest part. If they predict your movement that will make dodging a lot harder. If they also try to surround you itll probably get very difficult."

**What their replays show.** The share of the fight in which all enemies within 18 u were inside a third of a circle round them, where at least four were near:

| Fights | Rated fun | All on one side |
|---|---|---|
| Bows 3 (two goes), bows 5, knights 5, waves 3 | 2 to 3 | 81 to 95 % |
| two-stones, quiet-camp, the-lane | 4 | 45, 64, 81 % |

**Running without a spell.** A wizard who never casts and can't fall runs circles round the enemies for 30 s (`game/tools/wizard/circle.mjs`), at the distance that costs least, six tries each. Health bars lost in 10 s:

| | Today | Surrounding | Surrounding, and reading the circle |
|---|---|---|---|
| bows-open | 0.26 | 0.22 | 0.46 |
| The bows at step 3 | 0.30 | 1.80 | 2.02 |
| Five bows | 0.44 | 0.57 | 0.60 |

So with many archers the ring does most of it, and with six it takes both. Somebody who runs straight on still leaves archers behind: they run at 5.2 u/s and you walk 5.5. (Measured again the same day with a runner that goes round rocks; the first one ran on against them, which made the ring look up to three times as strong in the small fights.)

Over the 22 fights with a rating, the older runner's loss went a little with the health the user lost, how hard they called it and how fun (rank correlations 0.52, 0.46 and 0.43), and the harm to somebody who stands still went with fun the other way (-0.31): more enemies, less fun. Enemies placed all round on open turf cost next to nothing when they are only archers: who runs is outside the ring in a moment. Skeletons from several sides, who leap at a runner, and little room cost the most.

**Speed decides.** The wizard at the user's level won 31 of 48 tries at six fights, 24 without Blink, 11 walking 3.5 u/s instead of 5.5, and none at 1.5, with the same spells.

**Old code.** Goblins, skeletons, cultists and wolves still spread round you ([fan](2026-12-23-goblins-fan-out.md)), but only from 14 u on, so they end up behind a runner. That is unchanged here; [small ones who share the work](2027-01-01-chase-cut-off-hold-back.md) is a trial of its own.

**What it can't tell.** The circling wizard is a worst habit, not a player. The scripted wizard at the user's level, which never circles, won 17 of 24 tries at the three fights by the new rule and 14 of 24 without, so for it the rule is no harder. (Both that count and the one under "Speed decides" are from a wizard who ran into corners; since it [keeps room behind it](../../explorations/2026-12-30-a-wizard-that-thinks-ahead.md#room-behind-it) it wins 80 of 96 at the three without the rule, and hasn't been tried at them with it.) Only a person can say if being surrounded is fun or just unfair.

**Dropped.** Fourteen other layouts, among them archers on four sides, fire pots with grabbers, and riders with archers. In most of them a circle cost little, or the scripted wizard won every time.
