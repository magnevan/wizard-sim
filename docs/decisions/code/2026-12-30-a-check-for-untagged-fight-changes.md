---
status: accepted
date: 2026-12-30
topic: Tools, checks and tests
---
# A pull request that rewrites the rules of fights says what it changes in them

**Context.** The [log of a rated fight](../design/2026-12-30-old-notes-stay-beside-what-changed.md) shows the decision records tagged `fights:`. A change that nobody tags is missing from it, and an instruction to tag is easily forgotten.

**Decision.** The `Fights` check (`tools/fight-changes/rule.mjs`) fails when a pull request takes out or rewrites three lines or more in the files every fight is played by, or one line of `config.ts`, unless it brings a tagged record or has a line `No fights changed: <why>`. The files are named in the rule: numbers, spells, statuses, walls and the enemies' ways. Stories and lands have files of their own and aren't asked.

Tried on the last 80 merged pull requests: 49 touched the sim, and it would have asked 19. By their titles about half of those change fights; the rest are new stories with a hook in several files, and two that only count statistics, and would have needed the line.

**Rejected.**
- *Every change in the sim:* most are stories, so nearly everybody would write the line without thinking.
- *Playing the fights with scripts and comparing:* the scripts cast few spells, so they miss most changes to the player's side, and two pull requests at once would break each other's numbers.
- *Notes on the pull requests:* the records are in the repo already, and the log reads them without GitHub.

A line or two rewritten outside `config.ts`, a line added to one of these files, or a change that a new file brings, isn't noticed.
