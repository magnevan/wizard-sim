---
status: accepted
date: 2027-01-02
topic: Tools, checks and tests
---
# GitHub's three test machines share the test files by time, not by number

**Context.** The Check workflow runs the tests in three parts ([why](2026-12-29-checks-in-parts.md)). `vitest --shard` gives each the same number of files, whatever is in them. A few dozen of the 450 files hold most of the work, and on 2027-01-02 the parts took 327, 433 and 651 s: the whole check waited for the last.

**Decision.** `test-times.json` holds the seconds each slow file takes, and `vitest.shards.ts` deals the files by them: the longest first, each to the part with the least so far. Each machine works out the same shares by itself. On each of them the slow files also start first, so none is left running alone at the end.

**Why it is safe.** A file that isn't in the list counts as a quick one and still runs; a file that's gone is ignored. `test-times.test.ts` checks that every file lands in exactly one part.

**Rejected.** More parts: the account runs about 20 jobs at once, shared with publishing, and each part spends a minute or two on setting up. Measuring the times on GitHub after every run: a file that changes by itself on main, for shares that drift slowly.

**Consequences.** When the three jobs drift minutes apart again, `node scripts/test-times.mjs` writes the list anew from a run's report. Times from any machine do, since only their proportions count.
