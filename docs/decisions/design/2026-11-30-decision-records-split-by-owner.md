---
status: accepted
date: 2026-11-30
topic: Process and repo
---
# Decisions are one file each, split into design and code by who decides

**Decision.** From 2026-11-30, each decision is its own file in `docs/decisions/design/` or `docs/decisions/code/`, named `YYYY-MM-DD-slug.md`, with a small frontmatter (status, date, topic, supersedes). The split is by who has the last word: the user decides design records (anything a player would notice if it were reversed); agents write code records as they build, accepted at once, and the user can veto any. The old one-file log is closed as `log.md`; its entries aren't moved. A script (`tools/docs-check/decisions.mjs`) builds the index and checks the records, and `check-links.mjs` runs it. History in code comments (who asked, when, quotes, what lost) moves into records, and the code keeps a one-line `why:` pointer; comments stating what the code must keep true stay.

**Why.** The single log had grown to 177 entries in one file: parallel worktrees appending to it conflicted, links to it hung on heading text, and nothing said which entries still held. The user wanted more code decisions recorded outside comments, with "a natural split" between "code ADRs" that agents own and "design ADRs" the user owns "just from where they originate".

**Rejected.** adr-tools (bash and brew tooling, awkward on Windows; sequential numbers collide when parallel worktrees each take "the next" one) and a generic ADR skill (built for a company: two senior reviewers, team sign-off). Splitting by topic instead of by owner: a performance choice can limit a look, so topic lines blur. Moving the 177 old entries into files: their 200 incoming anchor links would all need rewriting, for little gain.

**Record.** The chat of 2026-11-30 (the comment clean-up session); the code clean-up passes run in the order: delete old code, this, prune comments, triage and fix issues, broader clean-ups.
