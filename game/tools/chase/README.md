# The goblins' chase as plain shapes

A page on which the user steers a wizard, a dot, and goblins drawn as dots come after it by the game's own rules. For trying how enemies move without loading the game or filming a clip ([why](../../../docs/decisions/design/2027-01-01-goblins-who-surround-you.md), and [the big ones](../../../docs/decisions/design/2027-01-01-charges-that-turn-after-you.md)).

- `chase.ts`: the sim on the bare `foes` field, its grounds (open, boulders, walls) and a runner who looks for room. Everything on the page and in the measurement comes from it.
- `index.html`: the page. Buttons for today's rule, the trial, and the trial with the big ones in the ring; who runs, a burst every 6 s, who comes, from where, the ground; sliders for the trial's knobs.
- `node tools/chase/build.mjs` writes both to `shots/chase`. To look at it: `python3 -m http.server` in there. To give it to the user, put `index.html` and `chase.js` on an artifact.
- `node tools/chase/try.mjs --n 10 --ground boulders --rules '{"HUNT.block":12}'` lets the runner flee for 20 s, ten times each from 16 goblins on one side, from 40, and from 16 all round. It prints the blows landed in 10 s, when the first one did, how long the runner was held, the widest gap between goblins, how many ran ahead of it its own way, the most that one blast of 3.5 u would catch, and how many stood about. `--who knights`, `bruisers` or `skeletons` adds those who charge, `--blast` lets the runner burst every 6 s, `--pace 6` and `--far 2` make the big ones run faster or charge from further (trials of this tool alone), `"HUNT.big":2.5` puts them in the ring, and `"HUNT.bend":25` turns their charge after the runner. `--who mixed` is goblins, skeletons, two bruisers and a knight. The runner sees a marked line and steps off it.

The runner's numbers compare two rules; they don't say how a fight feels, as it casts nothing.

**The highwaymen** have a page of the same kind: `gang.ts` and `gang.html`, written to `shots/gang` by `node tools/chase/build.mjs --page gang`. You steer a dot, a click throws a stone, and each of the gang shows what they are at and what was shouted last, on a field with rocks, with houses or with nothing ([why](../../../docs/decisions/design/2027-01-02-highwaymen-who-fight-by-a-plan.md)).
