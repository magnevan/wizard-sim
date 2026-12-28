---
name: map-critic
description: Run a round of the map critics on generated lands. Agents that know nothing look at pictures of a land, name what breaks the feeling of a real place, and each flaw is led back to the generator's rule, fixed there and looked at again on fresh lands. Use when the user asks to find or fix flaws in generated maps, or after a change to what the generator places.
---

# A round of the map critics

You know the design and the generator, so you don't judge the pictures; you prepare, lead flaws back to their rules, fix those and check. What each script does and why the critics are kept blind: `tools/map-critic/README.md`.

1. **Deal the lands.** From `game/`: `node scripts/deal-lands.mjs --ids <land>,<land> --keep --jobs 2 --minutes 9`. One land that was looked at before the change, and at least one nobody has seen. Two minutes a wide land. The `.bin` beside the `.json` is its weather; without it the ground looks rougher than in the game. Delete the scene files it leaves in `tools/kit/scenes/` before you commit.
2. **Take the pictures.** `node tools/map-critic/look.mjs <land> --out <dir>`, one land at a time (two browsers, 5 GB each).
3. **Let them look.** `node tools/map-critic/critics.mjs <dir>`. Never a subagent instead: it is handed the project's notes. If you changed `brief.md` or `doubter.md`, first run it on pictures that show the flaws in `known-flaws.md` and count what comes back.
4. **Check the list yourself.** Open the picture of each finding you mean to act on. Is it the land, or how the picture was made? If the latter, say so in `brief.md`, in general words.
5. **Trace.** `node tools/map-critic/trace.mjs <dir>`. A flaw that three critics name, or that the same rule makes in every land, comes first. Count it over a dozen lands before and after: `node tools/wilds/region-scene.mjs <name> <seed>` lays one in about 5 s (many seeds give no land; the same ones must fail before and after).
6. **Fix the rule, not the land,** in `tools/wilds/`. Ask of a thing why somebody put it there; what has no answer goes. Where the rule can be tested, write the test. What belongs to another line of work goes to whoever has it, or to an issue (the `file` skill).
7. **Look again** (1 to 3), on the same land and a fresh one. New flaws that the fix made count as much as the old ones.
8. **Show the user** a sheet of before and after and the list in their words: what was found, what's fixed, what isn't. Add what they say to `known-flaws.md`.
