---
status: accepted
date: 2026-12-21
topic: Build and deploy
---
# The source meshes are taken out of the git history

**Context.** New source meshes moved outside git on 2026-12-16 ([source-meshes-outside-git](2026-12-16-source-meshes-outside-git.md)). The ones committed before stayed tracked: Meshy's raw models and their extracted textures in `meshy/kit-src/`, the full-size fitted models in `meshy/kit-full/`, and the retired `meshy/court-kit/`. Across all branches the repository was 5.6 GB, so every cloud session cloned it whole and the laptop's disk kept filling (retro, 2026-12-21).

**Decision.** The user approved rewriting the history. `git filter-repo` removed these from every branch and tag:
- `meshy/kit-full/`
- `meshy/court-kit/`
- in `meshy/kit-src/`: the model files (`.glb`, `.fbx`, `.obj`, `.usdz`, `.stl`) and the `*_textures/` folders

Concept pictures and ledgers in `kit-src` stay committed, and so do the slimmed models the game loads in `meshy/kit/`. A trial on a full mirror went from 5.55 GB to 2.35 GB. The laptop's copies went to the sources folder (`tools/kit/sources.py`), where `fit.py` and `slim.py` already look first. `.gitignore` now also ignores `kit-src/**/*_textures/`.

**Why.** These files were never read by the game, CI or a cloud session, only by Blender steps on the laptop. The user is the only one with a clone that matters.

**Rejected.**
- Git LFS: it still downloads on checkout unless every clone is configured, it costs storage quota, and nothing outside the laptop needs the files.
- Keeping history and relying on sparse checkout (what `disk-tidy.mjs` did for new worktrees): this saves working-tree space but not clone size or the `.git` folder. That step is now off.

**Consequences.** The sources folder on the laptop is the only working copy of these meshes. Back it up with the rest of the laptop.

**Record.** Retro pick 3, approved by the user on 2026-12-21. Every commit hash changed. Old PR refs on GitHub (`refs/pull/*`) still point at the old commits, so the removed files can be recovered from there by hash, as well as from the laptop's old checkout, kept until the user deletes it.
