---
status: accepted
date: 2026-12-30
topic: Tools, checks and tests
---
# Retired tools and old concept rounds leave the repo

**Context.** Nine retired tool folders (41 MB) and the finished picture rounds of the infirmary, the court road and the waterfall (300 MB) came along with every checkout. Nothing in the game or the tools still in use loaded them.

**Decision.** Magne picked "Tools and paintings (341 MB)" on 2026-12-30, from a list with sizes and example pictures. They are deleted; git history keeps them at `82cf2602`. Living docs say so where they pointed at one; older records are left as written.

**Kept.** The source models in `tools/sprites-3d/` (the game's characters are built from them), `tools/art-trial/` and `tools/outdoor-kit/` (props name their scripts), the arcane ring pictures (the spell effects review shows them), the world maps and the well's concept art.

**Trade-off.** A full clone is no smaller, since history isn't rewritten.
