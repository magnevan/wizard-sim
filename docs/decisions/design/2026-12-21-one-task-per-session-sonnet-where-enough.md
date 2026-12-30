---
status: superseded
date: 2026-12-21
topic: Process and repo
superseded-by: [design/2026-12-30-hand-over-when-the-task-ends]
---
# One task per session, and Sonnet wherever it's enough

**Decision.** A session or helper takes one task, keeps its context under about 150k tokens, and hands over with a note to a fresh one. Sonnet does the work it's sufficient for (mechanical edits, lookups, renders, wiring, routine fixes, reviews of small diffs). Opus is kept for leads, design and direction calls, tricky debugging and visual judgment. Large or risky reviews stay on Opus too: before this, `CLAUDE.md` kept every review on the default model. The rules are in the root `CLAUDE.md`, under "Usage".

**Why.** The project's notes record both as the user's: the first adopted on 2026-12-17 after a review of token usage, the second set on 2026-12-21, to stretch credits. They were only in project memory and the project's instructions. A review on 2026-12-30 found that threads mostly weren't following them: in 13 threads the main conversations averaged about 290k tokens of context, and Sonnet did only a few percent of the work by cost. Every call reads the whole context again, and coming back after a long wait stores it again.

**Read from the rule, not said by the user.** That each story counts as a task of its own, and that an old helper with a large context isn't woken for a new round. Both apply the first rule to what the review saw, and the user can veto them.

**Rejected.** Sonnet for everything: visual work and design calls need the stronger model.

**Limits.** Nothing checks this, unlike the pictures rule. If the next usage review finds it slipping again, it needs a check or a setting.

**Record.** The project's usage reviews of [2026-12-17](https://claude.ai/artifact/PgC3TZmPgVF4h1TQs38gsh) and 2026-12-30 (project thread "Cut this week's token usage").
