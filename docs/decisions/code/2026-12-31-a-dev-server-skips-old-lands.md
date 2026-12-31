---
status: accepted
date: 2026-12-31
topic: Content pipeline
---
# A dev server rolls from its own lands for a day, then from the public game's

**Context.** Magne played the wide lands on a local copy and kept getting ones without a story, maybe with the same enemies. `packages/client/public/lands` there held six wide lands fetched on 2026-12-26, before any story was finished. A dev server asked its own folder first and never looked further, so it could roll only those six, and once all were seen they came round again. The folder isn't in git, so no pull renews it.

**Decision.** `lands/index.json` says when its newest land was dealt (`at`; `npm run fetch:lands` writes the time it fetched). A dev server rolls from its own list while that is under a day old, else from the public game's list, and from its own again if that can't be had (`dealtList` in `client/src/lands.ts`). A list with no date counts as old. A land named in the address is still looked for in the folder first, whatever its age. The weather of a public land comes from the public game too. Dealing one more land with `--keep` makes the whole list count as new again. The public page has only its own list, and nothing changes there.

**Rejected.**
- Always the public list on a dev server: whoever has just dealt lands to try them would never roll one.
- Both lists together: the old lands would still turn up among the new.
- Deleting old lands at session start: some are kept on purpose, to replay a report.
