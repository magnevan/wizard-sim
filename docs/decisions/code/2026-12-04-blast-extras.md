---
status: accepted
date: 2026-12-04
topic: 3D view
---
# Arcane blasts carrying an element: Arcane's sigil and wave, the element's own burst beside it

**Context.** The user's direction for the Arcane blasts (Arcane's Place with an extra), 2026-12-03: Water, Frost, Fire and Steam add an explosion of the element, as the geysers do; Lightning gets something new, little strands of lightning crawling across the ground, jittery, not smooth. Only the plain Arcane blast was drawn; Frost drew as Freezing fog, the rest as stand-ins.

**Decision.**
- `geyser.ts`'s `GeyserWatch` reports Arcane blasts too (`blast: true`, the extra being the strongest non-Arcane element, Steam for Fire with Water). Every renderer that bursts for a geyser's extra (`fire-wave.ts`, `cold.ts`, `water.ts`, `steam.ts`) therefore bursts for a blast's with no code of its own.
- The fuse (`zone-sigil.ts`; since 2026-12-29 [rune stones](../design/2026-12-29-placed-arcane-rune-stones.md), then a sigil) shows on every blast, and the Arcane wave (`fire-wave.ts`, `arcane-nova.ts`) goes off for every blast, whatever it carries: the carrier stays visible, and the element's ring goes off on the same tick beside it.
- `cold.ts`'s `isColdFog` leaves out blasts and geysers, so the Frost blast is no longer drawn as Freezing fog.
- Lightning: `lightning.ts`'s `groundCrawl` (a `crawl` record). Each strand's tip jumps on at a fixed beat (16 steps a second, each strand its own), holds still on some steps, turns hard at random while leaning outward, and its kinks are new every step; a step now and then blinks dim. The jerkiness comes from stepping, not from noise on a smooth path. Knobs `3d.lightning.crawl.*`; the defaults are the brightest of three tried on the pale paving (thinner and shorter strands read as specks, a wide haze as puffs).

**Rejected.** A separate watch for blasts: the burst event and the match by position are the same as the geysers'. Strands moving smoothly along a curve: the user asked for jitter, and a smooth bolt reads as a rope (the arc's lesson).
