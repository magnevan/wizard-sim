# Map critics

Agents that look at a generated land the way a player does, say where it stops feeling like a place, and lead each flaw back to the line of the generator that made it. The fix goes into the generator, never into one land. The user asked for it on 2026-12-28 ([decision](../../docs/decisions/design/2026-12-28-agents-that-look-at-maps.md)). The steps for running a round are the `map-critic` skill (`.claude/skills/map-critic/SKILL.md`).

| | |
|---|---|
| `look.mjs <land> --out <dir>` | takes about 48 pictures of a dealt land: the whole of it, its places from above, and spots as a player sees them (`shots.mjs` picks them; `--at "x,y"` asks for one, `--ways` follows the roads and footpaths instead). 6 to 7 min in a cloud session. Beside each it keeps a key: what stands where in the picture |
| `critics.mjs <dir>` | three critics share the pictures (`brief.md`), then a doubter checks every finding (`doubter.md`) and writes `findings.json`. 2 to 4 min |
| `trace.mjs <dir>` | for each finding, the things that stand there and the lines of `tools/wilds/` that lay them |
| `known-flaws.md` | what the user found wrong with generated lands, in their words: the test of the critics |

## What keeps it honest

- **The critics know nothing.** Each is a Claude started on its own in an empty folder, with its brief and its pictures. In the first round they were subagents, which are handed the project's rules and notes; one said afterwards that it had read the user's complaints there, so that round proved nothing.
- **The user's complaints are the test.** After every change to a brief, run the critics on pictures that show the known flaws and count how many come back, from the critics and again from the doubter. Never write a known flaw into a brief.
- **The doubter may only say no to what the critic saw wrong.** The first one threw out the stone bench by the road as "a pleasant oddity in a land of wizards", which was the user's own first complaint. It now has to name the picture that proves a critic wrong; a matter of taste is `small` at the least.
- **Read the `small` ones too.** Critics rank things differently from the user: the bench came back as the least of 14.

## What it can't see

People, animals and enemies aren't drawn. Nothing moves, so it says nothing about how a land plays. What critics say about the shape of a whole land (its story, where people live from) is worth more than one critic's word on a single spot; three critics naming the same thing has so far always been a real flaw or something about the pictures that the brief should have said.
