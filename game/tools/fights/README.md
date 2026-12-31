# Fight storyboards

A fight as a row of simple drawings, one from each spell to the next, with a timeline and totals. For comparing two fights: a player's and the scripted wizard's, or the same enemies standing differently. The current page: https://claude.ai/artifact/Jar6dg6buTcAFSFH6HdfFE.

1. **Film.** `film.ts` watches a world and writes who was where ten times a second, every spell with its runes and where it landed, auras and wards, every enemy shot and blow, and every loss of health.
   - A player's fight from an F9 report, and scripted wizards from the same moment: `node tools/fights/film-report.mjs <report.json.gz> <lands folder> <leg> <from s> <to s> <out folder> 'person*6'`, in a checkout of the report's build with this folder and `tools/packs/` copied in. It prints how many hashes matched; with one wrong, the fight isn't what the player saw.
   - Bench fights: `PART=film npx vitest run --config vitest.probe.config.ts tools/packs/places.probe.ts` writes six to `shots/tmp/`.
2. **Draw.** `node tools/fights/board.mjs <groups.json> <out.html>` puts them on one page, two by two. The groups file and films behind the current page are in the project's shared folder, `fight-storyboards/`. With `moments: true`, a group shows a fight as it was lived: a frame for each change of danger, the view of the player's screen, and what the player had before it began: time, spells, the enemies in sight, who came later; a fight's `before` adds what a film can't say (films from `film-rated.mjs` and `play.ts` say when the enemies noticed the wizard; others are shown from their start). That is what an agent should read to guess how a fight felt ([how well that works](../../../docs/explorations/2026-12-31-agents-read-storyboards.md)).

A frame runs from one spell to the next, so it shows what its spell led to. Spells less than 1 s apart share one, and a longer wait than 4 s (`MOST`) is split into equal frames; the bar under a frame is those 4 s. The view stays put until the wizard comes near its edge, and an arrow at the edge stands for enemies outside it. Spells are drawn where they landed, in their element's colour, with the runes they took; one let go early gets a part back. Red and its thickness are the harm done to the wizard in that frame. An enemy's shot is a red arrow if it struck and a grey one if not. The bars over a frame are health and Concentration at its end, striped for what was lost in it. `person`, the script nearest to the user, can fall, and its film ends there. The other scripted wizards can't: their health is put back, and the timeline marks where they would have died.

## How two fought together

`pair.probe.ts` replays an F9 report and prints how far apart two players stood while fighting, who healed and warded whom, and what they took from each other. How to run it is in its header. Compare evenings by the distance and the help rather than by the harm: players who fear each other's spells keep away and are seldom hit ([the first evening](../../../docs/explorations/2026-12-31-room-for-roles-in-co-op.md)).

## What a fight asks of you

`node tools/fights/pressures.mjs <film.json or folder> ...`, from `game/`, reads films and prints for each fight how much of each pressure there was and the moments that feelings come from (`measure.ts`; [what it is for and how far to trust it](../../../docs/explorations/2026-12-31-measuring-what-a-fight-asks.md)). All tries of one fight by one player make one line. `--json out.json` keeps the numbers.

- **A scripted wizard's fights:** `node tools/wizard/run.mjs --skills player --n 6 --film shots/tmp/films`, then `node tools/fights/pressures.mjs shots/tmp/films`.
- **A player's rated fight, as it was played:** `node tools/fights/film-rated.mjs <out folder> <report.json.gz> ...` in a checkout of the commit in the report, with this folder copied in (it may borrow this checkout's `node_modules` by a link).

| Pressure | What is counted |
| --- | --- |
| close | Share of the fight with somebody who strikes by hand within 3 u |
| far | Shots a minute that struck, or passed within 1.5 u |
| room | How many of the directions are shut within 6 u, by rock or by somebody standing there |
| escape | Share of the fight held, or with no open way a third of a turn wide |
| react | Heavy blows, charges and grabs a minute at somebody in their way |
| cover | Share of the fight in which those who shoot or help stood behind somebody or something |
| helped | Share of the fight with somebody up who heals, calls, or is at a drum to beat it |
| grows | Share of the enemies' health that came later than 3 s in |

A level goes from 0 (hardly there) to 3 (the fight is about it); `AT` in `measure.ts` has the limits. They count what threatens, whether or not it did harm. If the fight's builder wrote what it was meant to be (`aim`, `packages/sim/src/challenges/challenge.ts`), that is printed beside it. The ninth pressure, that a fight breaks your habit, can't be seen in one film: play the fight with and without the habit (`run.mjs --set '{"ban":[…]}'`) and compare what is lost.

Then the moments: **powerful** (how many fell within 1.5 s, and how much of all the enemies' health went), **tested** (lowest health), **stretched** (two or more at once of: somebody close, a shot or a heavy blow in the last 2 s, no way out; breathing spaces of 3 s), **powerless** (most lost within 2 s, longest without a way out, time held) and the **ending** (time after the last danger, time with a quarter of the enemies or fewer left). A single fight also gets three lines, a sign for each second: health, how many of those four were on, enemies left.

What it can't see: harm a ward took, water, walls the wizard raised, and whether a choice was clever.
