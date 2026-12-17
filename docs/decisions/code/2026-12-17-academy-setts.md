---
status: accepted
date: 2026-12-17
topic: Content pipeline
---
# Academy setts: the setts style in the walls' warm sandstone, larger oblong setts

**Context.** The battery court (B-11) was the one stop on the route that still read grey. Its Astra repaint (`astra/2026-12-17c/B-11-pair.jpg`) paves it in warm buff and rose setts, larger and oblong, and the yard's repaint (`Y1-00-pair.jpg`) warms its setts the same way. The lead's gap list (17 Dec) asked for warm academy setts.

**Decision.** A rule on the material, no scene touched: `stone_styles.py` `setts` takes a warm buff/rose palette (the walls' stone family), sett half-sizes 0.4 x 0.28 u (were 0.25 x 0.21), lighter lime joints, tone spread 0.11, and less moss and soot. Every layout is re-laid. This changes every setts floor: the battery's court and rear yard, the drill yard, its paths and the ranges' foot.

**Why.** One stone family across the academy, as the look target asks; the earlier dark setts (code/2026-12-17-battery-setts) were chosen to keep the fight ground calm under spells, but at game camera the court read as a grey hole in a warm route. The spells stay readable: the glyph lines got a darker carved edge (kit-glyph.ts) so the lit ward line still reads on the paler stone.

**Rejected.** A separate `academy` style only for the battery: it would split the yard and the battery into two stone families for no reason a player could see.
