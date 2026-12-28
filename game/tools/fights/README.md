# Fight storyboards

A fight as a row of simple drawings, one from each spell to the next, with a timeline and totals. For comparing two fights: a player's and the scripted wizard's, or the same enemies standing differently. The current page: https://claude.ai/artifact/Jar6dg6buTcAFSFH6HdfFE.

1. **Film.** `film.ts` watches a world and writes who was where ten times a second, every spell with its runes and where it landed, auras and wards, every enemy shot and blow, and every loss of health.
   - A player's fight from an F9 report, and scripted wizards from the same moment: `node tools/fights/film-report.mjs <report.json.gz> <lands folder> <leg> <from s> <to s> <out folder> bursts`, in a checkout of the report's build with this folder and `tools/packs/` copied in. It prints how many hashes matched; with one wrong, the fight isn't what the player saw.
   - Bench fights: `PART=film npx vitest run --config vitest.probe.config.ts tools/packs/places.probe.ts` writes six to `shots/tmp/`.
2. **Draw.** `node tools/fights/board.mjs <groups.json> <out.html>` puts them on one page, two by two. The groups file and films behind the current page are in the project's shared folder, `fight-storyboards/`.

A frame runs from one spell to the next, so it shows what its spell led to. Spells less than 1 s apart share one, and a longer wait than 4 s (`MOST`) is split into equal frames; the bar under a frame is those 4 s. The view stays put until the wizard comes near its edge, and an arrow at the edge stands for enemies outside it. Spells are drawn where they landed, in their element's colour, with the runes they took; one let go early gets a part back. Red and its thickness are the harm done to the wizard in that frame. An enemy's shot is a red arrow if it struck and a grey one if not. The bars over a frame are health and Concentration at its end, striped for what was lost in it. A scripted wizard can't fall: its health is put back, and the timeline marks where it would have died.
