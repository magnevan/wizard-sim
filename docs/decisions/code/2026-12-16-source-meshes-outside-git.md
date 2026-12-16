---
status: accepted
date: 2026-12-16
topic: Tools, checks and tests
---
# New source meshes live outside git, in one folder every worktree shares

**Area:** `tools/kit/sources.py` (new), `tools/kit/slim.py`, `.gitignore`, `tools/kit/README.md`, `tools/meshy/README.md`, `tools/building-art/README.md`

## What

New Meshy downloads (`kit-src/<place>/`) and `fit.py` output (`kit-full/`) go to `<main checkout>-sources/meshy/`, beside the main checkout, outside git. `python tools/kit/sources.py` prints the folder; `WIZARD_SOURCES` overrides it. Both repo folders (`game/content/generated/meshy/kit-src`, `kit-full`) are gitignored, so new files there stay out of commits, while the 3.5 GB committed before stays tracked. `slim.py` looks in the shared folder first, then the repo's. What the game loads, the slimmed `meshy/kit/` model, is still committed.

## Why

The source meshes are 3.5 GB of the 3.8 GB checkout and grow with every place; each worktree held its own copy and the pack grew with each commit, which helped fill the disk on 2026-12-16 ([disk budget](2026-12-16-disk-budget.md)). Magne approved this with the other disk fixes. It replaces the earlier rule to commit every generated source mesh; pictures and other small generated sources are still committed.

## Trade-offs

- The new source meshes have no copy off the laptop unless the folder is synced (Google Drive for desktop, or another backup). A lost laptop loses them; the game's slimmed models are safe in git. Meshy's own links expire, so a re-download isn't a backup.
- A cloud session has no sources folder with the laptop's meshes: kit work on new meshes happens on the laptop.
- Rejected: Git LFS. GitHub's free LFS is 1 GB.
- Rejected: rewriting history to drop the committed meshes. It would shrink the 4.4 GB pack but force every checkout and open branch to re-clone or rebase.
