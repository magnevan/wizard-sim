---
status: accepted
date: 2026-12-22
topic: Tools, checks and tests
---
# A pull request's pictures live in a commit on its own branch that the next commit undoes

**Context.** Any session must be able to put a picture on its PR ([design/2026-12-22-pictures-on-prs](../design/2026-12-22-pictures-on-prs.md)). GitHub has no upload address for scripts, and a cloud session may only push its own branch; its GitHub API calls can't write files or branches.

**Decision.** `tools/pr-pictures/add.mjs` makes two commits on the current branch without touching the working tree: one adds the pictures under `pr-pictures/`, the next takes them out. Both go up in one push, and the description links the pictures by the first commit's id. It then reads the description back and fails if a picture was lost: the cloud's proxy turned links to pictures in other sessions' commits into plain text (seen on #500 and #520), while links to a commit the session pushed itself came through.

**Why.** The first commit stays reachable through GitHub's own `refs/pull/<n>/head`, so the address outlives the branch. The files are never in the branch's final state, so a squash merge brings none into main and the repo doesn't grow by them. One push means one CI run.

**Rejected.**
- One shared branch for all pictures, as the lead did before: other sessions can't push to it, and every clone fetches it.
- Committing the pictures under `docs/reference/`: they'd stay in main for good.
- A dangling commit or a hidden ref through the API: the cloud's proxy refuses those calls.

**Consequences.** A merge commit or a rebase merge would carry the pictures into main's history, so merge with squash. Adding pictures to an open PR starts new check runs, but the slow ones take the result of the run on the code before them ([2026-12-29-checks-in-parts](2026-12-29-checks-in-parts.md)).
