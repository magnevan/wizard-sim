---
status: accepted
date: 2026-12-30
topic: Tools, checks and tests
---
# GitHub waits for one status that stands for all checks

**Context.** Auto-merge waits only for checks that main requires by name, and it waits for ever on a required one that never reports. Regen check and Motion check run only for some files. Check and Frame cost skip their slow jobs after a push of pictures ([why](2026-12-29-checks-in-parts.md)), and a skipped matrix never reports its parts' names.

**Decision.** `.github/workflows/ready.yml` runs each time one of the PR workflows ends. `tools/ci/ready.mjs` looks at the newest run of each workflow for that commit and writes the status `ready to merge`: green when the five that always run have passed, and any other that started has too, and the PR doesn't carry the user's veto, the label `agent:hold`. main's ruleset requires only that status. A test fails when a workflow that runs on PRs is missing from the list.

**Rejected.**
- Requiring each check by name: hangs, as above.
- A last job inside each workflow: `same-code.mjs` would take a run that only skipped for one that checked, and the two with path filters would still not report.
- A job that waits for the others: holds one of the account's few machines for a quarter of an hour per PR.
- Merging from a workflow: a merge made with the workflow's own token doesn't start the publishing of the page.

**Switching it on.** First this on main, then the ruleset, then one check re-run on each open PR that was already green, and last the repo's setting for auto-merge. With the setting on before the ruleset, nothing waits for the checks. Both have been on since 2026-12-30: the ruleset is called `main` (repo Settings, Rules, Rulesets), nobody is on its bypass list, and it also keeps GitHub's two defaults, no deleting main and no force-push to it.

**Consequences.** GitHub runs `ready.yml` as it is on main, so a change to it shows only after its merge. If the status hangs on "waiting", re-running any one check writes it again. Nobody can push straight to main any more once the ruleset is on; nobody did in the days before.
