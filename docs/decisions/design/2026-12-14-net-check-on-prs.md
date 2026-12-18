---
status: proposed
date: 2026-12-14
topic: Process and repo
---
# Every PR runs the two-page netcode check, and the deploy doesn't wait on it yet

**Decision.** A new workflow, `.github/workflows/net-check.yml`, runs `npm run check:net:headless` on every PR (and by hand): two headless Chrome pages host, join and play a co-op match, then over a simulated slow link, then one reloads and rejoins, with the 3D view never drawn ([why it can run without a GPU](../code/2026-12-14-headless-net-check.md)). It's a workflow of its own, like `check.yml` and `browser-check.yml`, so a failure names itself. `pages.yml` doesn't call it: the deploy keeps waiting on the tests and the browser check only, as [the deploy's checks](2026-12-12-deploy-waits-for-checks.md) decided, until this one has a green history in CI. Adding it then is one job and one entry in `needs`.

**Why.** No workflow ran it, so a netcode regression was caught only when someone ran `check:net` by hand on a machine with a GPU ([#124](https://github.com/magnevan/wizard-sim/issues/124)). In a cloud container (no GPU) it passed 3 runs of 3 on 2026-12-14, 56 to 64 s each after a build of a few seconds; GitHub's runners are untested, and it is timing-sensitive, which is why it doesn't gate the deploy yet.

Proposed by an agent working through #124; waiting for the user.

**Rejected.**
- A second job in `browser-check.yml`: `pages.yml` calls that workflow, so the deploy would wait on the net check at once, against the 2026-12-12 decision.
- The deploy waiting on it now: the earlier decision asked for a green history first.

**Record.** [#124](https://github.com/magnevan/wizard-sim/issues/124); follows [the deploy's checks](2026-12-12-deploy-waits-for-checks.md) and [every PR runs the tests](2026-12-10-pr-check-in-ci.md).
