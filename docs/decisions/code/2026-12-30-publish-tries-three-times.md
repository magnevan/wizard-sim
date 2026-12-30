---
status: accepted
date: 2026-12-30
topic: Build and deploy
---
# The public page's last step tries three times before the run fails

**Context.** On 2026-12-30 two updates of the public page in a row (runs 52643772527 and 52650058932) passed every check, built and uploaded, and then `actions/deploy-pages` failed about 5 seconds after asking, with only "Deployment failed, try again later." A failed run isn't started again, so a finished fix waited for the next merge and another run of 25 to 40 minutes.

**Decision.** In `.github/workflows/pages.yml` the publish step runs up to three times in the same job, on the same uploaded build: at once, a minute later, and five minutes after that. Only the third can fail the run. The job's limit went from 20 to 45 minutes to make room.

**Why.** Nothing in the logs points at the build: a zipped build of the same size (306 MB) had gone out just before, and the workflow hadn't changed. GitHub's own message says to try again, and a new try on the same build takes seconds, where a new run deals the lands and builds all over.

**Rejected.** Re-running the failed job by hand: it works, but somebody has to notice, and it settles the lands and builds again.

**Consequences.** If GitHub is refusing for longer than about six minutes the run still fails, and the page stays on its last good build. If a build is refused for something in it, the run takes about six minutes longer to say so.
