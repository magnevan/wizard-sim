# The opening's paper map

Three rough layouts of the whole opening segment, to scale, for the user to pick from and mark up. Page: [Opening paper map](https://claude.ai/artifact/PmTDysdYYuw62Tf8AyZ3SE). Why it exists: [building the first world](../../docs/explorations/2026-12-10-building-the-first-world.md).

- `python tools/opening-paper-map/make.py` writes `index.html` from `page.html` (the page and its words) and the layouts in `make.py` (the places, the coast and each walk's line). It prints each layout's walking total.
- The courtyard and the infirmary are at their built sizes, the yard and the battery at their grey-box sizes; every other stop is a guess.
- Feedback: the user's answer in chat, or comments on the page. No db.
- Once a layout is chosen it becomes the district: redraw `docs/campaign/01-opening/district.md` from it and retire this page.
