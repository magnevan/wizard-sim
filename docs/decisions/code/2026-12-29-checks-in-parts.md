---
status: accepted
date: 2026-12-29
topic: Tools, checks and tests
---
# The slow checks run in parts, and a push that changes no file doesn't start them again

**Context.** On 2026-12-29 a pull request waited 14 to 25 minutes for Frame cost and 13 to 21 for Check, each one job that did everything in turn. Over two days 138 runs of Check were cancelled and 151 passed. One cause: `tools/pr-pictures/add.mjs` pushes two commits that leave the files as they were ([why](2026-12-22-pr-pictures-on-the-branch.md)), and each push started every check from the beginning.

**Decision.**
- Check is one job for the types, comments and small checks, and three for the tests (`vitest --shard`). Frame cost is four: the district, the opening's spots in two halves (`frame-cost.mjs --part`), and the crop check.
- Check and Frame cost first call `same-code.yml` (`tools/ci/same-code.mjs`). It looks back from the PR's head for a commit with the same tree whose own run counts, waits for that run if it is going, and takes its result. The slow jobs are then skipped, and the job `same / look` stands for them.
- A run is cancelled job by job, not as a whole: a push that changes files stops the older jobs when its own start, and a push of pictures leaves them running. (Pushed within seconds of the code, it can still stop the older run before it has begun; then it checks in full itself.)

**Why these limits.** A run says how the PR fits main as main was then, so one older than three hours doesn't count. Nor does a cancelled run, or one that only took another's result, so the three hours can't be stretched by one push of pictures after another. If the earlier run failed, the new one fails at once with a link to it; re-running it by hand checks in full, so a check that fails by chance can still be cleared. If GitHub can't be asked, the check runs in full.

**Rejected.**
- `[skip ci]` on the pictures' commits: the PR's head would then have no checks at all, which looks the same as checks that never started.
- Pictures on a branch of their own: a cloud session may only push its own branch.
- A part for each spot: loading the opening takes 1.5 to 2.5 minutes, so more parts mostly add loading. The account also runs a limited number of jobs at once, shared with publishing: with five parts and four checks looking back, jobs of two pull requests and a deploy queued for a minute or two on the first try.
- Looking back in Net check and Regen check too: each is one job of about five minutes, so waiting holds a machine as long as running it again.

**Consequences.** A skipped job on a PR's newest commit is as good as a passed one when `same / look` is green. A new spot in `frame-cost.mjs` lands in one of the halves by itself. A pull request moved to another base within the three hours keeps the result it had on the old one until its next push of code.
