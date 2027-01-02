# Fight pieces

The library of what makes a fight hard or good: eight principles, each with its reason, when it stops being true and how sure we are, and the enemies and set pieces to build from. Why: [principles instead of a table](../../../docs/decisions/design/2027-01-02-principles-not-a-table.md).

- **`library.json`** holds the words. A principle keeps apart what was `tested` in random rooms, what rests on the player's `plays`, what speaks `against` it and what is a `guess`. Move a claim up only on that evidence. Words in quotes are the player's own. For set pieces `sure` is `played` (rated by a player), `near` (something like it was), `measured` (scripts played it often) or `idea`.
- **`sketches.mjs`** draws the two sketches of each principle.
- **`vary.mjs`** tests a belief: it draws rooms, enemies, levels and one or two wizards at random, and plays each fight again with one thing changed. [What it found](../../../docs/explorations/2027-01-02-random-rooms.md).
- **`pictures/`** comes out of the game itself, by `pictures.mjs`.
- **`page.mjs`** puts it together as one page to read on a phone. `page-client.js` is what runs in it.
- **`LAYOUTS`** (`packages/sim/src/challenges/layouts.ts`) holds ground that made fights start from, and **`run.mjs`** plays the same companies of enemies (`companies.ts`) on it. That says something about one place and nothing about others, so its numbers stay off the page.

Distances are written in seconds of walking (5.5 u a second) and in Blinks (16 to 23 u, as the player uses it). A way round or a shortcut shorter than a Blink does nothing.

## Testing a belief

1. Write down what you expect and how large, before the run.
2. Add an `ask` to `ways` in `vary.ts`: the same draw, with one thing changed. `node tools/pieces/vary.mjs --ask sides --n 200`, at about seven rooms a minute on four cores.
3. Compare each room with itself. A difference under two standard errors says nothing. Other rooms: `--from 1000`.
4. Write what came out in the exploration, also when the belief was wrong, and then change `library.json`.

## How far to trust it

- `free` is the scripted wizard as it plays (`tools/wizard`), `holds` the same told to stay at the layout's `hold`, and `blocks` told to stand in the opening itself. Both are pulled back there only weakly. It holds a place badly: at the stone it lost 2.8 health bars where the player lost 0.2. So neither says what a door is worth to somebody who defends it.
- It doesn't build a defence beforehand.
- Of one layout, 24 fights a company are needed to see a difference of 0.1 health bars, and for brutes 0.2. Eight say nothing.
