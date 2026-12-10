---
status: accepted
date: 2026-12-07
topic: 3D view
---
# An opening that cannot stand is left out, and its card says so

**Context.** A door set was silently missing behind a pilaster: the opening would have stood across the pier, so it was dropped, and nothing in the editor said so. The author had no way to tell a bug from a rule.

**Decision.**
- `placedOpenings` (`building/openings.ts`) still leaves out an opening that does not fit its wall, would stand across a pier, faces into another volume or overlaps another, and takes an optional `lost` list to report each one as `{o, why}` (`Lost`, with `why` one of `fit`, `pier`, `volume`, `overlap`).
- The set's card in the panel (`lostNote` in `editor/building.ts`) shows a line: how many were left out and why, with the ways out (move it along, change its width or count, spread it in each bay, move the pier).

**Why.** Leaving it out (not clipping it) was already the rule; a silent drop looks like a bug. Reporting beside the cause lets the author fix it at once.

**Rejected.**
- Leaving it silent: the missing door behind the pilaster.

**Consequences.** The report comes from the same placement function that draws the building, so it cannot disagree with the view.

**Record.** [Openings](2026-12-07-building-openings.md); [the thread](../../threads/building-kit.md).
