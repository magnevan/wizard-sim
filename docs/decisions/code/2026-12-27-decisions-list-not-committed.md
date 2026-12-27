---
status: accepted
date: 2026-12-27
topic: Tools, checks and tests
---
# The list of decision records isn't committed

**Context.** `docs/decisions/README.md` ended in a generated list of every record. Two branches that each added a record near the same place in it clashed. The merge driver from [2026-12-21](2026-12-21-regen-after-merge.md) hid that locally, but GitHub ignores drivers: it blocked the merge until main was merged in, and then every check started over. On 2026-12-27 one pull request clashed with main five times in two hours, the list among the causes each time and twice the only one, and each new round of checks took about half an hour ([#1017](https://github.com/magnevan/wizard-sim/issues/1017)).

**Decision.** `node tools/docs-check/decisions.mjs` writes the list to `docs/decisions/index.md`, which git ignores, and checks the records as before. `README.md` keeps only the hand-written part, and merges like any other file. A README that still holds the old list fails the check, since a merge with an older branch can bring it back.

**Why.** The list only repeats what the records say, and nothing in the game or the tools reads it. A record is one file of its own, so adding one now touches nothing another branch touches.

**Rejected.**
- A job that rebuilds the list on main after each merge: it needs a commit to main per merge, and each of those sets off the deploy and leaves every open branch behind.
- One list per topic or month: fewer clashes, but the busy topics and the current month are where they happen.

**Consequences.** GitHub no longer shows the records by topic; the two folders there are sorted by date, and search works. Whoever wants the list runs the command. The other generated files (kit scenes, stones, rooms) are still committed and can still clash, though only when two branches change the same scene.
