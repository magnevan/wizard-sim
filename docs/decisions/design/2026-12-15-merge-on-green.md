---
status: accepted
date: 2026-12-15
topic: Process and repo
---
# Agents merge their own PRs once reviewed and green

**Decision.** An agent that opens a PR gets a fresh-eyes review from a reviewer that didn't write the code, fixes what it finds, and merges once CI is green. It doesn't wait for the user or ask again. This covers deploying to the public page, which has no players yet (the user, 2026-12-17: "Don't worry about deploying to public site, there are no users"). A PR that changes how the game looks also passes a look check first: game-camera stills, zoomed in, judged by the map lead when one is running, else by a visual reviewer (stills only) beside the code reviewer.

**Why.** The user set this on 2026-12-15, replacing "ask before PRs and merges". A week later the rule lived only in project memory, so auto mode kept stopping merges until someone re-quoted the user's words. Builders asked for that at least four times in one week (PRs 279, 292, 332, 333), and one merge still waited on a decision card. Writing the rule into `CLAUDE.md` puts it in every session's standing instructions (retro of 2026-12-14 to 12-20).

**Rejected.**
- Leaving it in memory only: memory isn't loaded as instructions, so the rule had to be re-cited.

**Record.** The user's messages of 2026-12-15 and 2026-12-17 in the project chat; retro pick 2 (2026-12-21).
