---
status: accepted
date: 2026-12-17
topic: Content pipeline
---
# Sandstone setts for the battery court: a style of its own in the walls' warm stone

**Context.** The battery court (B-11) was the one stop on the route that still read grey. Its Astra repaint (`astra/2026-12-17c/B-11-pair.jpg`) paves it in warm buff and rose setts, larger and oblong, and the yard's repaint (`Y1-00-pair.jpg`) warms its setts the same way. The lead's gap list (17 Dec) asked for warm academy setts.

**Decision.** A new paving style, `sandsetts` (`stone_styles.py`; the client's `stone-styles.ts` paints it with the setts' sheet): a warm buff/rose palette (the walls' stone family), oblong setts with half-sizes 0.4 x 0.28 u (setts: 0.25 x 0.21), lighter lime joints, tone spread 0.11, less moss and soot. The battery's floors take it: `battery.scene.json`'s wall top and rear yard, and greybox.py's `t-battery` under them. `setts` itself is unchanged, so the drill yard, its paths, the ranges' foot and the campus apron keep their darker, cooler cobble, as the yard's own repaint (`Y1-00-pair.jpg`) keeps it.

**Why.** One stone family across the academy, as the look target asks; the earlier dark setts (code/2026-12-17-battery-setts) were chosen to keep the fight ground calm under spells, but at game camera the court read as a grey hole in a warm route. The spells stay readable: the glyph lines got a darker carved edge (kit-glyph.ts) so the lit ward line still reads on the paler stone.

**Rejected.** Retuning `setts` itself (round 1 of PR 272): it turned the drill yard's cobble into rose brick, away from the yard's target. A per-layout tone on one style was the other option; a style of its own is one table entry and reads plainly in a scene's `mat`.
