---
status: accepted
date: 2026-12-22
topic: Process and repo
---
# Every pull request shows its change in pictures, and a check holds it to that

**Decision.** A pull request's description carries at least one picture, before and after where there is a before. With nothing to show, it says so in a line `No pictures: <why>`. If the PR touches files that draw the game (the client, its assets, the maps), the reviewer has to agree with that line, and it ends with `Reviewer agreed.` The `Pictures` check (`.github/workflows/pictures.yml`) fails until one of these is there, and agents only merge on green. The rule is in the root `CLAUDE.md`, and one command adds the pictures: `node tools/pr-pictures/add.mjs`.

**Why.** The user, 2026-12-22: "Btw I requested a while back that PRs have screenshots attached (unless there clearly isn't anything to show), but that seems to have slipped. How can we enforce this better?" The rule was only in project memory, uploading was the lead's job alone, and nothing failed without it. Two PRs that did have pictures (#500, #520) showed none, because their markdown was broken on the way to GitHub, and nobody noticed.

**Rejected.**
- A rule in `CLAUDE.md` with no check: it's how the first one slipped.
- Asking for a picture on every PR with no way out: a tests-only PR would carry a meaningless one.
- Taking an agent's own word on PRs that draw the game: that is where a missing picture matters.

**Limits.** The check can't tell whether the reviewer really agreed, or whether a picture shows the change; the reviewer judges that. GitHub itself blocks a red merge only if the user makes `pictures` a required check in the branch settings.

**Record.** The project chat of 2026-12-22. How the pictures are stored: [code/2026-12-22-pr-pictures-on-the-branch](../code/2026-12-22-pr-pictures-on-the-branch.md).
