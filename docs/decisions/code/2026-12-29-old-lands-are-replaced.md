---
status: accepted
date: 2026-12-29
topic: Tools, checks and tests
---
# "Play with a friend" replaces lands made before the generator last changed

**Context.** A dealt land keeps the faults it was made with. On 2026-12-29 two players met invisible walls that had been mended days before: the three lands in the player's checkout were dealt on 2026-12-26, and `land-looks.mjs` finds 93 to 115 unseen walls on each, against none on the six lands of the public page. The tool kept them because lands dealt by hand were never replaced, nor were any while the public game was another version.

**Decision.** `getLands` in `tools/servers/friend.mjs` compares the time of the lands' `index.json` with the last commit to what makes a land (`MAKERS`). Older lands are replaced by the public game's, whoever put them there. Lands somebody dealt themselves are first copied to `replaced-lands` in the tool's own folder; only the last ones replaced are kept.

**Why.** The commit time needs no new field in the lands, and works for those already lying about.

**Rejected.**
- Running `lookFaults` on every start: seconds per land, and it finds only the faults it knows.
- Fetching from the dev server itself, on each start: the host's lands would then differ from the friend's built copy.
- Only warning: the player wants to play, not to look after files.

**Consequences.** Any commit to the makers counts, also one that changes nothing a player sees; that costs one more fetch. A plain `npm run dev` still uses whatever lies there.
