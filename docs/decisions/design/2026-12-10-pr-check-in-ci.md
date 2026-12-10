---
status: accepted
date: 2026-12-10
topic: Process and repo
---
# Every PR runs the typecheck and the full test suite in CI

**Decision.** A new workflow, `.github/workflows/check.yml`, runs `npm run check` in `game/` (typecheck, comment check, vitest) on every pull request, testing the PR merged into main. A new push to the same PR cancels the older run. It sits beside `browser-check.yml`, which still only builds the client and compares the state hash in headless Chrome. `pages.yml` keeps running `npm run check` before each deploy. Making `check` and `browser-check` required before merging is a GitHub branch setting the user turns on; it is not in the repo.

**Why.** On 2026-12-10 agents opened PRs from an orchestrator and other agents reviewed and merged them. CI on PRs ran only `browser-check`, so sim and typecheck failures showed only after a merge to main, when the deploy job ran the tests. The reviewing session had to install and run the suite itself for each PR that touched code (about 3 minutes each), and check pairs of PRs merged together by hand. The user asked how to add the sim tests to CI and agreed to this ("Sounds good").

**Rejected.** Adding the tests to `browser-check.yml`: its own header keeps it separate "so a runner quirk can't hold up the deploy", and a failing test should name itself, not hide inside the browser check. Running `check:net:headless` in the same job now: it is slower and has more moving parts; it waits until this check has been reliably green ([#124](https://github.com/magnevan/wizard-sim/issues/124)). Gating `pages.yml` on this workflow: the deploy already runs the same check itself.

**Record.** The chat of 2026-12-10 (reviewing and merging PRs #99–#111).
