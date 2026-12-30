---
status: accepted
date: 2026-12-30
topic: Content pipeline
---
# New lands are dealt every four hours, and a publish takes the newest along

**Context.** Each publish dealt its own lands (15 minutes) and then worked out the weather on the kept ones (over 8), so it took about 30 minutes. Only one runs at a time, so in the night of 2026-12-29 a merge was live 46 minutes later at the median and 62 at worst, and threads sat waiting to try the public page.

**Decision.**
- `.github/workflows/lands.yml` deals the lands every four hours, and by hand, then asks for a publish.
- `pages.yml` takes the newest batch of each kind (`game/scripts/gather-lands.sh`: the artifacts `lands` and `lands-<trouble>`, from main only), whichever run it came from. A story whose dealing failed keeps its last lands, for up to 14 days.
- Before they go out, `npm run deal:lands -- --check` tries every one again by the sim of the commit that is published, as when it was dealt, and takes away what no longer passes.
- The kept lands' weather is worked out four at a time.
- All of that is one job beside the tests, which take longer.

**Why the check.** A land is a file with stops, markers and people in it, and the sim changes many times a day. A batch up to four hours old can lack a marker that a stop asks for since then. All 52 lands take 3 minutes on four cores. If the check can't start or finish in 8, the lands it didn't get to go out as they are. It tries the rules, not the look: a kit piece renamed since the deal would only show on the page.

**The kept lands' weather** had also outgrown its 9 minutes: with 20 kept lands the last six went out without it. The game draws such a land all the same, only plainer, and the step may fail, so nothing showed it.

**Rejected.**
- Dealing on a merge that changes the generator: most story merges do, so it would run nearly as often as before. Whoever needs lands of a new kind at once runs the workflow by hand.
- Skipping the tests on main, since the pull request ran them: two that pass apart can fail together ([why the publish waits for them](../design/2026-12-12-deploy-waits-for-checks.md)).
- Keeping the baked weather in a cache: at four at a time it isn't what a publish waits for.

**Consequences.** New roads come every four hours, not with each merge. A change to the generator shows on the public page's random lands only after the next deal. The kept lands aren't checked: their addresses were given to somebody. When the kept lands grow past some 40, their weather needs more than its 8 minutes again.
