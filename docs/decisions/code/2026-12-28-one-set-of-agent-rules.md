---
status: accepted
date: 2026-12-28
topic: Tools, checks and tests
---
# Every agent reads the CLAUDE.md files; AGENTS.md only points to them

**Context.** Codex loads `AGENTS.md`, not `CLAUDE.md`. The laptop had an `AGENTS.md` and an `.agents/skills/` made by copying the Claude files with the names swapped. Git ignored them, so nothing updated them: by 2026-12-28 the copy was still the `CLAUDE.md` of 2026-12-16, thirteen commits to that file behind. It lacked the pull request, pictures, merging and Meshy-building rules, had an older `Fixes #n` rule, and pointed to `game/AGENTS.md` and `tools/AGENTS.md`, which never existed. A new worktree or clone had no `AGENTS.md` at all.

**Decision.** `AGENTS.md` is committed and holds no rules of its own: it tells the agent to read `CLAUDE.md`, then the ones in the folders it works in, and the skills in `.claude/skills/`, and says what to do where those name a Claude Code feature. `tools/docs-check/agent-files.mjs`, in the Check workflow, fails on a second `AGENTS.md`, a committed `.agents/`, or a root file grown past 3,000 characters.

**Why.** With one copy there is nothing to keep in step, and a committed file reaches every worktree and clone.

**Rejected.**
- A symlink from `AGENTS.md` to `CLAUDE.md`: the laptop's Git has symlinks off, so it would check out as a text file holding a path.
- `project_doc_fallback_filenames = ["CLAUDE.md"]` in `.codex/config.toml`: Codex 0.180 then loads the files itself, but only where each machine has trusted the project, and that file holds an API key on the laptop, so it isn't committed.
- A generated full copy: every change to a `CLAUDE.md` would also have to rebuild it, in eleven folders.

**Consequences.** Codex has to open `CLAUDE.md` itself as its first step instead of finding it loaded, and its own skill list doesn't show the repo's skills. If it's seen skipping either, look again at the fallback setting, which means removing the root `AGENTS.md`: Codex reads one instruction file per folder.
