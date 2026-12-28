# AGENTS.md

This repo's rules are in its `CLAUDE.md` files, and they hold for every agent, Codex included. This file only points to them, so don't add rules here.

1. **Before anything else, read all of `CLAUDE.md`** in this folder, unless your brief limits what you may read (a cold playtest does). It covers where to work, issues, pull requests (a fresh-eyes review, pictures, merging), docs and conventions.
2. **Before you read or edit in a folder, read the `CLAUDE.md` there and in each folder above it.** They aren't loaded for you. `git ls-files '*CLAUDE.md'` lists them; most work needs `game/CLAUDE.md` or `tools/CLAUDE.md`.
3. **Skills are in `.claude/skills/<name>/SKILL.md`.** `git grep -h -A5 '^name:' -- '.claude/skills/*/SKILL.md'` says when each is used. When one fits the task, or the user names it, read its file and follow it.

Where those files name something only Claude Code has:

- AskUserQuestion: ask the user in your reply.
- EnterWorktree or ExitWorktree: use `git worktree`, or the worktree you were started in.
- Any subagent or reviewer, also one on a named Claude model: use a fresh agent of your own that hasn't seen the work. If you can't start one, say in the pull request that it still needs its fresh-eyes review, and don't merge it.
- Hooks (`.claude/settings.json`): they may not run for you, so keep the rules they guard yourself, above all that buildings aren't Meshy models. One of them hands over the user's new map pins; `node tools/map-editor/cli.mjs help` says how to read those.
