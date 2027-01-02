# Pressure: what the next six seconds would cost you

Draws a fight as two curves: **pressure**, what the enemies are about to do to you, and **power**, what you are about to do to them. Why it is defined this way, how far it can be trusted and what it showed: [the exploration](../../../docs/explorations/2027-01-02-pressure-in-fights.md). It reads fights and changes none. [`tools/fights/pressures.mjs`](../fights/README.md) is another measure, of what kinds of things a fight asked for.

**The definition.** At each second the sim's state is copied and the next six seconds are played 48 times by an **ordinary wizard** (`ordinary.ts`), who walks some way for a second or so and casts any spell a player might, at a player's pace, and looks ahead at nothing. In each future the lowest share of the present health counts, for one second ahead, two, and so on to six.

| Number | What it is (`measure.js`) |
| --- | --- |
| pressure | Halvings of the health you have left that those futures cost on average: 0 nothing, 0.4 a quarter of it, 1 half, 2 three quarters |
| pressure at best of 6 | The same for the best of six futures, which is about how well the user plays. The distance between the two is what skill carries |
| power | Halvings of the enemies' health in the same seconds |

With 48 futures a number can be off by 0.1 to 0.2. Ask for more where two fights are compared.

## Running it

From `game/`; each run uses four processes and writes JSON to `shots/pressure/`.

- **A rated fight, as it was played:** `node tools/pressure/run.mjs report <report.json.gz>`, in a checkout of the build the report came from, as a replay fits no other. Copy `tools/pressure/` and `tools/wizard/` into an older one; before PR 1322 it also lacks `legWorld` in `match-replay.ts`. It prints how many hashes matched: with one wrong it isn't the fight that was played. Where the player [drew the pressure they felt](../../../docs/decisions/design/2027-01-02-draw-the-pressure-over-the-replay.md), it also says how well their line follows the computed one, the number of enemies and other simple things. A third number after the report asks for other futures (48), a fourth for a look every so many seconds (1), and `walks`, `quick` or `stands` for another ordinary wizard, to see what rests on this one.
- **What the pressure at a moment came from:** `node tools/pressure/run.mjs whatif <report.json.gz> 12,31` changes one thing at a time in those seconds: full health, no archers, everyone further off.
- **One moment built by hand, one thing changed:** `node tools/pressure/run.mjs moments`.
- **The same enemies sent in different ways:** `node tools/pressure/run.mjs sends 16 6 player "every 8 s"`, fought by the [scripted wizard](../wizard/README.md). A plan with `want` sends the next pack when pressure falls under a drawn curve. The scripted wizard trails the last archer for half a minute where the user needs seconds (#1452), so here and in the page's builder the last two of a group fall by themselves after 7 s (`TIDY` in `field.ts`). Later groups come in beside the screen of wherever the wizard is.

Reading a result:

```js
import { pressure, power } from './tools/pressure/measure.js';
for (const r of JSON.parse(fs.readFileSync('shots/pressure/report-R-….json')).rows) if (r.f) console.log(r.t, pressure(r.f), pressure(r.f, 6), power(r.f));
```

## The page

`node tools/pressure/build.mjs` writes the page (`page/`) with the game's rules as one script to `shots/pressure/page`. Its data, 32 fights and the findings, is made from the runs above and isn't in git: it is in the project's shared folder, `pressure/page/`. The lines people draw on it are in the page's own database, collection `traces`.
