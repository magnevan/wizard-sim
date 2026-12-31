---
status: accepted
date: 2026-12-31
topic: 3D view
---
# The game's picture is kept in 4 bytes a sample, not 8

**Context.** On the laptop's Radeon 780M edge smoothing (4x) was the dearest single part of a frame on the wide lands, 2.6 to 4.3 ms of 11 to 17. Most of that is memory: four half-float RGBA samples a pixel, gone through at each blend and again when they are averaged. Halving the samples saves 1.5 to 1.7 ms but roughens every edge.

**Decision.** `FxStage.compact` keeps the world's picture, its copies for refraction and the haze's in `R11F_G11F_B10F`, half the bytes with the same range. The game's view turns it on. The lobby, the help preview, recordings' small stage and the labs keep half floats: some of them are cut out over the page and need the alpha that this format lacks. `?smallfloats=0` (Tune, URL options, "Small picture format") compares. A graphics card without `EXT_color_buffer_float` can't draw to this format, so it keeps half floats.

**Measured.** 1.5 ± 0.4 ms a frame saved at a wood's edge and 1.1 ± 0.5 by falls, of 13 to 14 (one run). The same frame drawn both ways, read from the canvas, at a night fire, by the infirmary, on the lake, by a waterfall with mist and with the sun spell up: under one level of 255 apart on average, 99 of 100 pixels within three. It is darker by a third to half a level, since the card rounds down.

**Consequences.**
- No alpha: a pass that reads it back from this picture gets 1. Nothing in the game's view did; leaf edges used to leave it under 1, so a little of the page's dark background was added there on screen, and stills taken from the canvas had bright rims round leaves. Both are gone.
- No negative numbers, and about 1 to 3% steps in a colour. Dark, bluish rock gets a fine blue mottle of a few levels, seen only with the contrast stretched. Many faint layers over one another lose more than one, so look at a new, very faint glow with `?smallfloats=0` beside it.
