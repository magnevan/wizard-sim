---
status: accepted
date: 2026-12-12
topic: Process and repo
---
# The public page deploys only when both the tests and the browser check pass

**Decision.** After a push to main, `pages.yml` runs two jobs side by side, each calling the workflow a PR already runs: `check.yml` (`npm run check`: typecheck, comment check, vitest) and `browser-check.yml` (`npm run check:browser`: the built client in headless Chrome reaches node's state hash). The deploy job needs both, then builds and publishes. If either is red the page stays on its last good build. `browser-check.yml` no longer starts on a push by itself (its stale `engine-rework` trigger went with that); it runs on PRs and when `pages.yml` calls it. Branches without a PR still get no run.

**Why.** Before this the deploy ran the tests but not the browser check, which was a separate workflow that could go red while the page went out anyway ([#61](https://github.com/magnevan/wizard-sim/issues/61)). Its header said to gate the deploy "once it has run green for a while": its last 60 runs are all green, 59 of them on main. A build whose browser hash differs from node's is one where co-op players can desync, so it shouldn't reach the public page. Calling the PR workflows keeps one definition of each check.

Proposed while the user was away (2026-12-12, the weekend backlog session); accepted when the user had the PR merged (2026-12-12).

**Rejected.**
- Running both checks on every branch push as well: a PR already runs both on the merged result, so a push run would mostly be a second copy of the same work.
- Gating the deploy on the two-page netcode check (`check:net:headless`) too: it is a timing-sensitive end-to-end run that hasn't run in CI yet. It can be added to `needs` once it has a green history ([#124](https://github.com/magnevan/wizard-sim/issues/124)).
- A sparse checkout to shorten each run (#61's other suggestion): the tests read `tools/` and the content folders, so the list of what to skip would need its own upkeep, and the browser check, checkout included, already finishes in about a minute and a half.

**Record.** [#61](https://github.com/magnevan/wizard-sim/issues/61); follows [every PR runs the typecheck and the full test suite in CI](2026-12-10-pr-check-in-ci.md). Not tested before merge: `pages.yml` only runs on main, so its first run after the merge is the test (the workflows pass `actionlint`).
