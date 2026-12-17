---
status: accepted
date: 2026-12-17
topic: Tools, checks and tests
---
# Warm render server, two-draw stills, draft and subset renders

**Context.** Builders spent about 70% of their working time on cloud walk-film renders ([where iteration time goes](https://claude.ai/artifact/PCTA2zZw7JzV4oNvjH3ykg)). Measured on 2026-12-17 (4-core container, SwiftShader), a run of ten stills of walk S in `opening` took 583 s: 24 s for walk_check.py's paths, 133 s to start a dev server and Chrome and load the room, and about 43 s for each frame. A frame drew the scene 6 times before saving, at 5 to 8 s a draw. The draw cost is mostly fixed, not pixels: 2.8M triangles in about 300 draws, and turning off shadows, foliage or MSAA changed little. The 6 draws were there because after a jump the ground cache (`lab/ground-cache.ts`) bakes only 6 tiles a draw.

**Decision.**
- `scripts/render-server.mjs` keeps one dev server and one Chrome page with the room loaded, and takes jobs over HTTP on 127.0.0.1. Each job's answer streams a line per frame and stays open until the job is done, so a caller blocks instead of sleeping. Its page reloads by itself on an edit (the dev server's full reload), and a job waits for that load. Its port comes from the worktree's path, so worktrees don't share one, and it exits after 30 idle minutes. `walk-film --warm` starts it in the background (detached) and uses it. Without `--warm`, walk-film runs the same renderer code in-process, as before.
- A still sets `view.ground.budget` past any window, so the first draw bakes the whole view, and draws twice (`--settle 2`, was a fixed 6). Two-draw and six-draw stills differ no more than two six-draw runs differ from each other (compared on S-00..02, blurred and aligned).
- `--draft` (960x540, captioned DRAFT) is opt-in, because a low resolution hides the look. Full HD stays the default.
- `?kitnear=x0,y0,x1,y1` (`--near`) builds only the pieces whose extent meets the box, and keeps the floors whole. This changes the picture, so it is opt-in.
- walk_check.py's paths are cached in the temp folder, keyed by the district room file, the sheet, the script and `--every`.

**Rejected.**
- Fewer draws without the full ground bake: 2 draws left part of the ground unbaked.
- Making subset loading the default: it saves only about 25 s of load and no draw time, because the floors and ground still cover the whole map, and it drops distant pieces and their shadows.
- Polling a log file for the end of a render: the blocking HTTP answer does the same with no wake-ups.

**Consequences.** On the same ten stills: cold 369 s, warm first run 333 s, warm later runs 229 s, warm `--draft` 92 s. One changed still went from about 200 s (paths, load, six draws) to about 23 s warm, or 9 s as a draft. A warm server holds one of the two render slots and about 3 GB while it is up.
