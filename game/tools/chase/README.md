# The goblins' chase as plain shapes

A page on which the user steers a wizard, a dot, and goblins drawn as dots come after it by the game's own rules. For trying how enemies move without loading the game or filming a clip ([why](../../../docs/decisions/design/2027-01-01-goblins-who-surround-you.md), and [the big ones](../../../docs/decisions/design/2027-01-01-charges-that-turn-after-you.md)).

- `chase.ts`: the sim on the bare `foes` field, its grounds (open, boulders, walls) and a runner who looks for room. Everything on the page and in the measurement comes from it.
- `index.html`: the page. Buttons for today's rule, the trial, and the trial with the big ones in the ring; who runs, a burst every 6 s, who comes, from where, the ground; sliders for the trial's knobs.
- `node tools/chase/build.mjs` writes both to `shots/chase`. To look at it: `python3 -m http.server` in there. To give it to the user, put `index.html` and `chase.js` on an artifact.
- `node tools/chase/try.mjs --n 10 --ground boulders --rules '{"HUNT.block":12}'` lets the runner flee for 20 s, ten times each from 16 goblins on one side, from 40, and from 16 all round. It prints the blows landed in 10 s, when the first one did, how long the runner was held, the widest gap between goblins, how many ran ahead of it its own way, the most that one blast of 3.5 u would catch, and how many stood about. `--who knights`, `bruisers` or `skeletons` adds those who charge, `--blast` lets the runner burst every 6 s, `--pace 6` and `--far 2` make the big ones run faster or charge from further (trials of this tool alone), `"HUNT.big":2.5` puts them in the ring, and `"HUNT.bend":25` turns their charge after the runner. `--who mixed` is goblins, skeletons, two bruisers and a knight. The runner sees a marked line and steps off it.

The runner's numbers compare two rules; they don't say how a fight feels, as it casts nothing.

**The highwaymen** have a page of the same kind: `gang.ts` and `gang.html`, written to `shots/gang` by `node tools/chase/build.mjs --page gang`. You steer a dot, a click throws a stone, and each of the gang shows what they are at and what was shouted last, on a field with rocks, with houses or with nothing ([why](../../../docs/decisions/design/2027-01-02-highwaymen-who-fight-by-a-plan.md)).

## Watching

What a gang's numbers can't say is whether anybody who watches sees a plan. The user saw at once that the second version had none, while health lost a second looked fine ([why](../../../docs/decisions/code/2027-01-02-watching-a-gang-as-the-player-does.md)). `watch/` is for seeing it before the user does:

1. Write down in one line what each role should be seen to do.
2. `node tools/chase/watch/watch.mjs`, and again with `--kills` (the wizard fights back), `--ground houses`. It prints how often each does their job, beside the same rope or door turned to a random side: what random does as well is luck. Two film strips land in `shots/watch`, one picture a second from above, each body with its way since the last one, and no names of plans.
3. Look at the strips and say what each colour does before you think of what it should do. Who is ahead of the wizard? Which side is open?
4. `--readers 2` has two Claudes look at each strip. They start in an empty folder without this project's notes, and say what each colour seems to be after, whether there is a plan and when it starts and ends, and what looks silly, each with how sure they are. An agent started from a session won't do: it gets the notes, the user's complaints among them.
5. `--by-hand --readers 2` is the check on the readers: a fight moved by hand in which every role does its job. On 2027-01-02 both named its plan, 8 of 10 sure; the game's own fights got 2 or 3 apart from single good ropes.

Show the user a gang only when the readers name each role's job and the plan, the numbers are well above random, and both hold with `--kills`.

The strips' two moments are picked blindly, so a single good rope can sit in one; the numbers are over all ten fights. The readers don't feel a fight, and say nothing of whether it is fun.

## The ambush

`ambush/` is a fight of highwaymen in a place made for it: a yard with a coaching inn, four ways out, and doors only they use ([why](../../../docs/decisions/design/2027-01-02-highwaymen-lie-in-ambush.md)). It is a model of its own and **not the game's rules**: what works here is still to be built in the sim.

- `ambush/model.ts`: the place, the sixteen of them, the captain's orders, and four wizards who play it (one flees, one shoots their way out, one stays and fights, one goes for the captain).
- `ambush.html`: the page, written to `shots/ambush` by `node tools/chase/build.mjs --page ambush`. Put `index.html` and `ambush.js` on an artifact.
- `node tools/chase/ambush/watch.mjs` plays twelve fights for each wizard, prints how they ended, how long each order stood, and how often a way out had its rope when the wizard got there, beside the same gang placed by chance. It films three of them as strips in `shots/ambush-watch`; `--readers 1` has a Claude without this project's notes say what it sees in each.
