# 2027-01-02: Pressure in fights, as a curve

The user's idea: draw a fight as time against pressure, "roughly related to how much danger you are in over the next few seconds". With everybody there at the start the curve mostly falls, so a fight is either deadly at once or ends as a grind; waves can keep it up; a few strong enemies hold it flat until the first one dies, which may be why games have "enrage". Can it be worked out, at least roughly? It changes no fight and no rule.

The tool: [`game/tools/pressure/`](../../game/tools/pressure/README.md). The page, with every rated fight playing under its curve: https://claude.ai/artifact/N6Vq6bE27KyRsGwdT9z2xa.

## In short

- **Yes, and as more than a direction.** On the 32 fights the user has rated, 1,605 seconds of play, the measure puts a second before a big loss above any other second 83 % of the time. Chance of dying gets 76 %, the user's own list as a formula 75 %, Left 4 Dead's way 74 %, the number of enemies 65 %. Nothing was fitted.
- **It takes two curves.** One for what they are about to do to you, one for what you are about to do to them. Low on both is a grind, and no single number shows that. The user had thought of them as one and finds them better apart (2027-01-02).
- **Waves do keep the curve level.** In fights the user won, the second half had half of the first half's pressure with everybody there at once, and as much as the first in waves. But how they are sent decides the rest: the same enemies can come as four small fights in a row, pile up, or climb to one peak.
- **It measures danger, not fun.** The highest peak orders the "how hard" ratings at 0.80 and "how fun" at 0.21, which can be chance.
- **Whether danger is what pressure feels like is still open.** Only the user can say, and the page asks for it: draw what you felt over a fight, then see the curve.

## The definition

"The chance that you die in the next X seconds, given what you do" has three faults the user named. Dying is all or nothing, though being knocked down to 10 health isn't like being knocked down to 90. X is a cliff. And "what you do" decides everything: five arrows that you can dodge are still pressure.

So the sim's state is copied every second and the next six seconds are played 48 times by an **ordinary wizard**, who walks and casts plausibly, at a player's pace, and never looks ahead.

- **Pressure** is the share of the health you have left that those futures cost. From 100 to 90 is a tenth, from 20 to 10 is half. The tool averages and draws it in halvings (1 is half gone, 2 three quarters), so that losing nearly everything stands well above losing half; the numbers below are turned back into shares.
- It is the mean over one second ahead, two, and so on to six, so what comes sooner counts for more and no second is a cliff.
- **Ordinary** settles the arrows. A wizard who dodges at random is hit by some of the five, so they press, though a good player takes none. The same number for the best of a few futures says how much is left for a good player, and the distance between the two is what skill carries.
- **Power** is the same for the enemies' health over the same seconds.

Nothing on the user's list (numbers, distance, sight, ways out, being surrounded, runes, Concentration, health) is written into it. Each is tested below, as something that should come out.

## Does it match what happened?

Each fight was replayed exactly (no wrong hash in any of the 32). A "big loss" is a fifth of full health within the next five seconds: 224 of 1,605 seconds had one.

| Measure | Ranks a second before a big loss above another |
| --- | --- |
| **Pressure** | **83 %** (77 to 89) |
| The same for the best of 4 futures | 84 % |
| Chance of dying within 6 s | 76 % |
| The user's list as a formula | 75 % |
| Left 4 Dead's way: recent harm that fades | 74 % |
| Distance to the nearest | 71 % |
| Health lost in the last 5 s | 69 % |
| Low health | 67 % |
| Number of enemies | 65 % |

- In the calmest quarter of seconds a big loss never followed; in the worst eighth it did 47 % of the time.
- It is no better than distance at telling **when the user Blinks** (64 % against 68 % over 56 Blinks). They seem to act on what they see near them.
- **Skill:** over five seconds an ordinary try keeps 70 % of the health, the user 90 %, which is the best of five to six tries.

## The user's list, one thing at a time

One moment, one thing changed, 256 futures each. Less than 5 points apart may be the same.

| What | Pressure, % |
| --- | --- |
| Goblins: 1, 4, 8, 12, 40 | 4, 10, 16, 16, 20 |
| Archers: 1, 4, 8, 16 | 7, 22, 36, 53 |
| Dead knights: 1, 2, 3, 6 | 20, 36, 41, 61 |
| Ten goblins at 2, 6, 11, 18 u | 21, 15, 11, 6 |
| Five archers at 2, 6, 11, 18 u | 45, 33, 26, 16 |
| Twelve goblins from one side, all round | 17, 25 |
| Three brutes from one side, all round | 37, 46 |
| Six archers from one side, all round | 32, 33 |
| Five archers in the open, behind a rock | 29, 6 |
| Eight goblins, a brute, both | 17, 13, 38 |
| Eight goblins, four archers, both | 17, 26, 43 |
| Thirteen enemies at health 100, 50, 25, 10 | 52, 67, 78, 86 |
| The same at Concentration 100, 40, 0 | 48, 56, 65 |
| The same with a plain ward up, or none | 29, 51 |
| The same with 0, 1, 3, 5, 7 runes | 18, 34, 52, 49, 49 |

- **Weak ones converge**, as the user said: past about eight goblins more add nothing to the pressure, they only lower your power.
- **Archers never do.**
- **Strong ones hold it flat:** two dead knights press nearly twice as hard as one, and your power against them is close to nothing.
- **Goblins make a brute worse** than the two added up, as they hold you where he can reach you. With archers they only add up.
- These are single moments. Over whole fights in [110 to 200 random rooms](2027-01-02-random-rooms.md) the same things count for less: enemies all round cost 0.07 ± 0.05 health bars more than from one side, two kinds together 0.08 ± 0.05 more than one kind, as a wizard does something about them.
- **Runes don't keep you safe within six seconds, they end the fight.** With none an ordinary wizard only walks, which is safer, while power falls to nothing.

The same was done inside the user's own fights, at their 42 worst moments, where the next six seconds would cost 70 %. Changing one thing brought that to: no shooters 41 %, no big ones 53 %, no small ones 54 %, full health 56 %, everyone 5 u further off 57 %, full Concentration 64 %, no runes 64 %, every rune back 69 %, no Concentration 78 %.

## Waves

**In the user's own fights.** Mean pressure through the fight, first tenth to last, only fights they won (a lost one ends at the top):

| | Fights | Curve by tenths, % | Second half to first | Fun |
| --- | --- | --- | --- | --- |
| Everybody at once | 21 | 23 30 28 27 27 21 18 17 12 5 | 0.5 | 2.3 |
| In waves | 8 | 14 17 20 13 15 15 17 25 21 8 | 1.1 | 3.4 |

**The same 38 enemies, sent in different ways.** 28 goblins, 8 archers and 2 brutes, fought eight times each way by the scripted wizard at the user's level, 12 futures a second. The script trails the last archer for 20 to 35 s, where the user needed 7 s for the last two of a fight (the middle one of 29 won, #1452), so the last two fall by themselves after 7 s here. Without that rule, waiting for the last one looked far duller than it is.

| Sent | Won | Health bars lost | Mean pressure | Highest point | Second half to first | The curve |
| --- | --- | --- | --- | --- | --- | --- |
| All at once | 8 | 0.5 | 31 % | 74 % | 0.5 | High at once, then falling |
| When the last two fall | 8 | 0.5 | 8 % | 35 % | 1.6 | Level and low, four small fights in a row |
| When 3 are left | 6 | 0.9 | 22 % | 79 % | 1.3 | Calm, one climb to a peak at 40 s, then down |
| Every 8 s | 5 | 0.9 | 37 % | 89 % | 1.9 | The waves pile up into one high peak |
| Every 15 s | 8 | 0.9 | 26 % | 83 % | 3.7 | The same pile, later |
| A small pack whenever pressure is under 28 %, 2 s apart at least | 6 | 1.0 | 37 % | 90 % | 1.1 | Overshoots, twice |
| The same, 5 s apart | 7 | 1.1 | 25 % | 92 % | 2.4 | Nothing for half a minute, then the pile |
| The same, 8 s apart | 6, two unfinished at 130 s | 0.9 | 13 % | 71 % | 2.9 | The same, later and lower |

- **Waves alone don't make a good curve; when the next one comes does.** A clock fits a wizard of one strength. For one who is slower, waves pile up and press harder than all at once, as they meet him with less health and Concentration.
- **Waiting until a wave is beaten keeps it level, and low.** A wave alone is a small fight, met with runes and Concentration back, so the mean is a quarter of all at once.
- **Sending the next while three still stand gave the one curve with a climb, a peak and an end,** at a price (two of eight lost). Magicka 1's files mostly send the next group while one to three still stand (34 of 44 cases).
- **Steering by the pressure itself didn't work.** A pack needs about 10 s before it presses, so the rule keeps sending while nothing seems to happen, and waiting longer between packs only moves the pile. The first six tries had looked steady at 28 %; two more ended that. Two peaks and a slow climb came out blurred as well. It would have to look ahead by those 10 s, and count how much the wizard has left.
- Eight tries can't settle which way costs more health. In [random rooms](2027-01-02-random-rooms.md) waves cost the script no less than the same enemies at once, though there the next wave also came early when the one before was beaten.

**Two strong enemies.** Two dead knights, 20 tries each way, pressure over ten seconds, the middle try: 12 % before the first falls and 5 % after. If the last one then moves and strikes half as fast again, 6 % (more than without in 8 of 20 tries, less in 2). If eight skeletons come when the first falls, 10 % (more in 15, less in 1). So the drop the user described is there, and a call for help fills most of it, while rage of this kind hardly shows: the last one is dead within about ten seconds.

## Where it breaks

- **Danger isn't feeling.** The measure is checked against health lost, not against what the user felt. A fight that looks deadly and isn't, or a wave you see coming, may press without any danger.
- **"Ordinary" is a choice, and it sets the height, not the shape.** Three others were tried on six of the fights (295 seconds). Second by second the order matches the first one's at 0.98 for one who casts three times as often, 0.86 for one who only walks and 0.86 for one who stands still, and each sees the big losses coming as well (87 to 89 %, against 89 %). But standing still presses twice as hard and only walking two thirds as hard. So compare heights only between curves made by the same wizard.
- **Six seconds is a choice too.** What takes longer, such as Concentration that runs out or runes that don't come back, shows only once it bites. That is why runes look harmless.
- **A curve belongs to a fight as somebody played it**, not to the fight. To say something about a design it takes several tries, by the scripted wizard or people.
- **It is noisy.** With 48 futures a point can be off by about 8 points, so shapes can be read and small bumps can't.
- **The user's fights in waves were also other fights.** Half had a rule of their own (kegs, a stone to hold), were newer and were meant to be harder. That they were also more fun (3.4 against 2.3) can't be laid on the waves.
- **One wizard, alone.** A friend who draws them off or heals isn't in it yet.
- "Fun was where the pressure got through" (the share of the danger that reached the user follows fun at 0.62 in the 18 fights with real pressure) rests on one evening of solved fights. A guess to test.

## Looked at and left

- **Chance of dying** is flat at nothing for most of a fight and then jumps.
- **A formula from the list** needs a weight for each thing and for each pair of things, and pairs matter: eight goblins (17 %) and a brute (13 %) press 38 % together.
- **Left 4 Dead's director** adds up harm already done and lets it fade. Good for pacing, blind to what is coming.
- **Only a good player's futures** lose the arrows: what you can dodge disappears.

Sources: [Left 4 Dead's director](https://techraptor.net/content/10-years-of-left-4-dead), [survivability by random futures](https://arxiv.org/pdf/1506.01257), [how dangerous a moment in traffic is](https://arxiv.org/pdf/2108.02403), [limited decision makers](https://arxiv.org/abs/1512.06789), [AI players and difficulty](https://arxiv.org/pdf/2107.12061), [drawing what you felt over a video](https://www.antoniosliapis.com/papers/ranktrace_relative_and_unbounded_affect_annotation.pdf).

## Next

1. The user draws the five fights, better right after playing one. If their line follows one of the other measures better, that one is the definition.
2. If it holds: a fight's curve beside its guess when it is made. Waves sent by a drawn curve need a rule that looks ahead first.
