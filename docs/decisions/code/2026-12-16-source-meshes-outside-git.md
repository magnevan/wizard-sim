---
status: accepted
date: 2026-12-16
topic: Tools, checks and tests
---
# New source meshes live outside git, in one folder every worktree shares

**Area:** `tools/kit/sources.py` (new), `tools/kit/slim.py`, `tools/meshy/meshy.py`, `.gitignore`, `tools/kit/README.md`, `tools/meshy/README.md`, `tools/building-art/README.md`

## What

New source models, Meshy's (`kit-src/<place>/`) and `fit.py` output (`kit-full/`), go to `<main checkout>-sources/meshy/`, beside the main checkout, outside git. `python tools/kit/sources.py` prints the folder; `WIZARD_SOURCES` overrides it. `meshy.py` keeps its out-dir in the repo (the picture, ledger and thumbnail are committed there) and writes the models to the mirror path in the sources folder. Model files in the repo's `kit-src`, and all of `kit-full`, are gitignored for new files, while the 3.5 GB committed before stays tracked. `slim.py` looks in the shared folder first, then the repo's, and notes a name found in both. What the game loads, the slimmed `meshy/kit/` model, is still committed.

## Why

The source meshes are 3.5 GB of the 3.8 GB checkout and grow with every place; each worktree held its own copy and the pack grew with each commit, which helped fill the disk on 2026-12-16 ([disk budget](2026-12-16-disk-budget.md)). Magne approved this with the other disk fixes. It replaces the earlier rule to commit every generated source mesh; pictures and other small generated sources are still committed.

## Trade-offs

- The new source meshes have no copy off the laptop unless the folder is synced (Google Drive for desktop, or another backup). A lost laptop loses them; the game's slimmed models are safe in git. Meshy's own links expire, so a re-download isn't a backup.
- A cloud session has no sources folder with the laptop's meshes: kit work on new meshes happens on the laptop.
- Rejected: Git LFS. GitHub's free LFS is 1 GB.
- Rejected: rewriting history to drop the committed meshes. It would shrink the 4.4 GB pack but force every checkout and open branch to re-clone or rebase.

**Later.** On 2026-12-21 the models that had stayed tracked were taken out of the history too: [source-meshes-out-of-history](2026-12-21-source-meshes-out-of-history.md).
