---
status: accepted
date: 2026-12-16
topic: Tools, checks and tests
---
# Keeping the laptop's disk from filling: slim worktrees, no saved renders, render slots, gc by hand

**Area:** `tools/disk-tidy.mjs` (new, SessionStart), `tools/prune-worktrees.mjs`, `tools/git-gc.mjs` (new), `game/scripts/serve.mjs` (`launchChrome`, `chrome`), `.claude/settings.json`

## What

- **Leftovers live outside `.claude`.** The prune script saves a pruned worktree's ignored files to `<checkout>-leftovers/<name>/` beside the main checkout (its log too), and no longer saves `game/shots` (render output). Other ignored output folders are still saved: `tools/art-trial/out` holds paid generations and their call log. The old `.claude/worktree-leftovers` moves there on the next prune.
- **New worktrees are slim.** At session start a linked worktree made in the last 15 minutes, with no commits of its own, gets a sparse checkout (an older one may be mid kit work) without `game/content/generated/meshy/kit-src` and `kit-full`. `node tools/disk-tidy.mjs --full` gives one worktree the source meshes back, and remembers it; `--slim` takes them out. The main checkout always has every file.
- **Render output expires.** At session start, files in any checkout's `game/shots` older than 7 days are deleted, and headless Chrome profiles in Temp older than a day that Chrome no longer holds open. Empty folders in `game/shots` go only when old too: a script makes its folder before it waits for a render slot. `chrome()` deletes its own profile after each run.
- **Render slots.** `launchChrome` takes one of 2 machine-wide slots (files in Temp holding the pid) and waits while both are taken; `WIZARD_RENDER_SLOTS` changes the count, CI skips them, and the map editor's long-lived hidden page passes `renderSlot: false`.
- **Warnings at session start:** under 20 GB free, and dev servers running over 2 hours.
- **gc by hand.** `gc.auto` is 0 for this repo; `tools/git-gc.mjs` runs `git gc` only with twice the packs' size plus 5 GB free.

## Why

C: filled to 0 three times on 2026-12-16 with several sessions working. Measured: the app now copies the main checkout's `.claude` folder into each new worktree, and `.claude/worktree-leftovers` held 15 GB, mostly old screenshot frames, so each new session got a copy. Each worktree checks out 3.8 GB, 3.5 GB of it source meshes the game doesn't load (it loads `meshy/kit`). Automatic gc rewrote the 4.4 GB pack and needed as much again. Parallel headless renders and dev servers pushed memory until Windows grew the pagefile to 19.7 GB. Magne approved the plan in the disk-space thread.

## Trade-offs

- A slim worktree can't run `tools/kit/fit.py` or `slim.py` until `--full`. Kit work is rare beside renders and place work; the switch is one command.
- Leftovers don't expire: they can hold generated concept art, which is kept.
- A render can wait up to 20 minutes for a slot, then goes ahead anyway rather than fail a check.
- Rejected: Git LFS for the meshes. GitHub's free LFS is 1 GB, far under the meshes' size.
- Rejected: deleting old shots on every checkout's tracked paths. Only `game/shots` (gitignored as a whole) is touched, and a checkout where git tracks anything there is skipped.

**Later.** Since 2026-12-21 new worktrees are no longer made sparse: the source meshes are out of the git history ([source-meshes-out-of-history](2026-12-21-source-meshes-out-of-history.md)).
