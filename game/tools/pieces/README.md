# Fight pieces

The library of what a fight is made of besides its enemies: the ground, the set pieces and how it starts, each with how sure we are of what it does. [Why](../../../docs/decisions/design/2027-01-01-layouts-measured-apart.md).

- **`library.json`** holds the words. `sure` is `played` (rated by a player), `measured` (scripts played it often) or `idea`. Raise it only on that evidence, and say the evidence in `from`.
- **`LAYOUTS`** (`packages/sim/src/challenges/layouts.ts`) holds the ground itself. A made fight takes `rocks` and `indoors` from there; the plans on the page are drawn from it.
- **`run.mjs`** plays the same seven companies of enemies (`companies.ts`) on each layout, so what the ground does is known apart from who stands on it. `table.mjs` prints its rows again.
- **`page.mjs`** makes the page to read on a phone.

## Adding a layout

1. Add it to `LAYOUTS`. Nothing may stand where a company begins (x -9 to 9, y -10 to -15).
2. `node tools/pieces/run.mjs --layouts open,yours --ways free --n 8`. Always with `open` beside it: a number alone says nothing.
3. Add it to `library.json`, run `page.mjs` and look at it.
4. Make a fight of it for `#challenge` ([how](../challenges/README.md)) when a player should judge it.

The whole set in both ways (`--ways free,holds --n 12`) is 1,848 fights and takes some 20 minutes on four cores. `node tools/pieces/page.mjs --keep <today.jsonl> <surround.jsonl>` makes `measured.json` of two runs, both with Blink by the trial rules (`run.mjs`'s default `--rules`, not the game's own), the second also with the knobs of the surrounding trials in `--rules` (`packages/client/src/trial-rules.ts`).

## How far to trust it

- `free` is the scripted wizard as it plays (`tools/wizard`), `holds` the same told to stay at the layout's `hold`. It holds a place badly: at the stone it lost 2.8 health bars where the player lost 0.2. So `holds` says little about what a door is worth to somebody who defends it.
- It doesn't build a defence beforehand.
- At 12 fights a cell, layouts less than about 0.1 health bars apart are the same.
