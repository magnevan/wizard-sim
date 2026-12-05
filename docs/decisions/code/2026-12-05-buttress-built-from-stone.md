---
status: accepted
date: 2026-12-05
topic: 3D view
---
# A buttress is built from textured stone boxes; the Meshy buttress stays off

Context: the buildings' atoms round ([the thread](../../threads/modular-buildings.md)) sent three Codex pictures to Meshy: a pinnacle, a stout column and a stepped buttress. The pinnacle and column went into the kit. The buttress came back lumpier and paler than the walls it stands against, and in the hall's close-ups it read worse than the one already built in `wall()` from three stepped `STONE_MAT` stages with weathering courses.

Decided (`MADE_BUTTRESS` in `game/packages/client/src/lab/kit-render.ts`): the switch is off, so a carded building's buttress is the stone-built one, which shares the walls' texture and course height. The model stays on disk (`meshy/kit-src/buildings/buttress.glb`, fitted in `kit-full/` and `kit/`) and still loads into `ART.buttress`.

What it costs: the stone-built buttress has square stages only, with no carved offsets or gablets. A repaint and a second model could bring those back; that is 15 credits and needs the user's OK on the picture.
