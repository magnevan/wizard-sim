# The opening's paper map

The whole opening segment on one sheet, to scale, for the user to mark up. Page: [Opening paper map](https://claude.ai/artifact/PmTDysdYYuw62Tf8AyZ3SE). Why it exists: [building the first world](../../docs/explorations/2026-12-10-building-the-first-world.md).

- `python tools/opening-paper-map/make.py` writes `index.html` from `page.html` (the page and its words) and the drawing in `make.py` (the land, each place's parts, each walk's line, the labels). It prints each walk's length.
- The courtyard and the infirmary are pictures of their kit scenes from straight above (`court.jpg` is 204 × 162 u, `infirmary.jpg` 176 × 102 u, from the map editor's `/__map/view?cam=top`, cropped to the scene). Retake them when a scene's shape changes.
- The five district paintings at the top of the page (`d4-*.jpg`) are published into the artifact from `docs/reference/opening-district/`, not copied here, so they only show on the published page.
- The yard and the battery are redrawn from their grey-boxes. Every other stop is sized from what its design says it holds ([element order, round 2](../../docs/explorations/2026-11-16-element-order.md), [opening encounters](../../docs/explorations/2026-11-16-opening-encounters.md)); where each stands and how big its parts are is a proposal, and the page says which parts.
- `python tools/opening-paper-map/greybox.py` writes the grey walk: `tools/kit/scenes/district.scene.json`, the whole district as one kit scene with the same positions as the sheet (a sheet point (x, y) is the scene point (x + 310, y + 300) in u). Then `python tools/kit/compile.py district --room` and, in `game/`, `npm run content:build`. The scene is output: change the generator, not the scene. Its geometry is copied from `make.py`, so a stop moved on the sheet is moved there too.
- Earlier drawings are in git history: the first (three layouts, a small circle per unbuilt stop) was too small and too thin; the second had the battery and the harbor on the east coast and a long return from the battery, which the user rejected. The third is re-laid so each stop is beside the last.
- The camera frames (one screen, and a pull-out to three times) are drawn from the view figures in `docs/campaign/level-design.md`; the three-times figure is an assumption until it's tested in the game.
- Publish `index.html` and the two pictures together. Feedback: the user's answer in chat, or comments on the page. No db.
- Once the layout is agreed it becomes the district: redraw `docs/campaign/01-opening/district.md` from it and retire this page.
