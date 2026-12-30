---
status: accepted
date: 2026-12-30
topic: Process and repo
---
# GitHub merges a reviewed pull request by itself once its checks are green

**Decision.** After the review and its fixes, the author switches on GitHub's auto-merge and stops watching the PR. It carries on with other work, or ends and looks back once, about 45 minutes later, in case a check failed. The review itself is unchanged, and it always comes first. The steps are in the root `CLAUDE.md`, under "Merging". This changes how the merge in [merge on green](2026-12-15-merge-on-green.md) happens, not who may merge or when.

**Why.** The user, 2026-12-30: "It seems unnecessary to wake an Opus agent up just to say that a thing has merged. If it has other stuff work on, it should just work on that while waiting. And if it's done we shouldn't have to wake it just post a message about it." Picked on a card the same day, over only a rule for threads and over leaving it. A PR woke its thread about four times between the review and the merge. Each time costs little; with some 60 PRs a day it was an estimated 3 to 4% of the usage.

**Rejected.**
- Only telling threads to work on and post less: the wake-ups come from watching the PR, so they'd stay.
- No look back at all: a PR that turned red would lie there with nobody knowing.

**Trade-off.** Nobody looks at main in the last minutes before the merge, so two PRs that are green apart can break main together a little more easily. The public page is safe from that: it keeps its last good build until main's own checks pass.

**Record.** The project thread "Cut this week's token usage". What GitHub waits for: [code/2026-12-30-one-status-for-all-checks](../code/2026-12-30-one-status-for-all-checks.md).
