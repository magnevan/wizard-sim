---
status: accepted
date: 2026-12-29
topic: Tools, checks and tests
---
# "Play with a friend" replaces lands made before the generator last changed

**Context.** A dealt land keeps the faults it was made with. On 2026-12-29 two players met invisible walls that had been mended days before: the three lands in the player's checkout were dealt on 2026-12-26, and `land-looks.mjs` finds 93 to 115 unseen walls on each, against none on the six lands of the public page. The tool kept them because lands dealt by hand were never replaced, nor were any while the public game was another version.

**Decision.** `getLands` in `tools/servers/friend.mjs` looks up the last commit to what makes a land (`MAKERS`). Fetched lands are old when the public game they came from lacks that commit; lands dealt by hand, when their `index.json` is older than it. Old lands are replaced by the public game's, whoever put them there, but only once the public game has the commit, since it takes a while to publish. What is replaced is first copied aside and put back if the fetch breaks; of lands dealt by hand the copy stays, in `replaced-lands` in the tool's own folder (the last ones of each checkout).

**Why.** It needs no new field in the lands, and works for those already lying about. A fetched land's file time says when it was fetched, not when it was made, so for those the public game's commit counts.

**Rejected.**
- Running `lookFaults` on every start: seconds per land, and it finds only the faults it knows.
- Fetching from the dev server itself, on each start: the host's lands would then differ from the friend's built copy.
- Only warning: the player wants to play, not to look after files.

**Consequences.** Any commit to the makers counts, also one that changes nothing a player sees; that costs one more fetch. Lands dealt from edits to the makers that were committed afterwards count as old, and go to `replaced-lands`. A plain `npm run dev` still uses whatever lies there.
