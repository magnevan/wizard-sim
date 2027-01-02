# Fight pieces

The library of what a fight is made of: the ground, the enemies, the set pieces and how they arrive, each with what it is good for and how sure we are. Why: [the ground apart from who stands on it](../../../docs/decisions/design/2027-01-01-layouts-measured-apart.md) and [who gets harder where](../../../docs/decisions/design/2027-01-02-who-gets-harder-where.md).

- **`library.json`** holds the words. `sure` is `played` (rated by a player), `near` (something like it was), `measured` (scripts played it often) or `idea`. Raise it only on that evidence. Words in quotes are the player's own.
- **`LAYOUTS`** (`packages/sim/src/challenges/layouts.ts`) holds the ground itself. A made fight takes `rocks` and `indoors` from there.
- **`run.mjs`** plays the same eleven companies of enemies (`companies.ts`) on each layout, by the rules of New combat (`--trial`), so what the ground does is known apart from who stands on it. `table.mjs` prints its rows again.
- **`vary.mjs`** tests a belief instead of a room: random rooms, enemies, levels and one or two wizards, each fight played again without its walls. [What it found](../../../docs/explorations/2027-01-02-random-rooms.md): the table's exact numbers don't carry over to other rooms.
- **`measured.json`** is the whole table, played twice: for each ground and company two rows of tries, mean health bars lost, their spread, and wins. The page marks a cell as harder or easier than open ground only where both rounds agree and the gap is over 0.1 and over two standard errors.
- **`films.json`** holds the replays, a typical try of each, packed by `films.mjs`.
- **`pictures/`** comes out of the game itself, by `pictures.mjs`.
- **`page.mjs`** puts it together as one page to read on a phone. `page-client.js` is what runs in it.

## Adding a layout

1. Add it to `LAYOUTS`. Nothing may stand where a company begins (x -9 to 9, y -10 to -15).
2. `node tools/pieces/run.mjs --layouts open,yours --ways free --n 8`. Always with `open` beside it: a number alone says nothing.
3. Add it to `library.json` (`rows` and `ground`), run `page.mjs` and look at it.
4. Make a fight of it for `#challenge` ([how](../challenges/README.md)) when a player should judge it.

## Measuring everything again

After a change to how enemies move. The whole grid twice, the second time with `--from 8` so that it plays other tries: 3,168 fights, some two hours on three cores.

```
node tools/pieces/run.mjs --layouts open,gap5,gap3,flanked,corridor,ends,door,doors,shut,pillars,refuge,cover --companies goblins,skeletons,grabbers,fire,brutes,knights,menders,cult,archers,mixed,necromancer --ways free --n 8 --film shots/tmp/film --out shots/tmp/a.jsonl
node tools/pieces/run.mjs --layouts open,gap5,gap3,flanked,corridor,ends,door,doors,shut,pillars,refuge,cover --companies goblins,skeletons,grabbers,fire,brutes,knights,menders,cult,archers,mixed,necromancer --ways free --n 16 --from 8 --film shots/tmp/film2 --out shots/tmp/b.jsonl
node tools/pieces/page.mjs --keep shots/tmp/a.jsonl shots/tmp/b.jsonl
node tools/pieces/run.mjs --layouts gap3 --companies mixed --ways blocks --n 12 --film shots/tmp/filmb --out shots/tmp/blocks.jsonl
node tools/pieces/films.mjs shots/tmp/film2 shots/tmp/b.jsonl shots/tmp/filmb shots/tmp/blocks.jsonl
```

## How far to trust it

- `free` is the scripted wizard as it plays (`tools/wizard`), `holds` the same told to stay at the layout's `hold`, and `blocks` told to stand in the opening itself. Both are pulled back there only weakly. It holds a place badly: at the stone it lost 2.8 health bars where the player lost 0.2. So neither says what a door is worth to somebody who defends it.
- It doesn't build a defence beforehand.
- At 24 fights a cell, layouts less than about 0.1 health bars apart are the same, and for brutes, whose tries differ most, less than 0.2. Eight a cell say nothing.
