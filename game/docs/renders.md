# Renders: stills from a cloud session

Part of the [game README](../README.md). How to film stills and walks without a GPU.

A cloud container draws with SwiftShader, Chrome's CPU renderer, so a still of the opening costs seconds a draw, and a cold run first starts a dev server and Chrome and loads the room (about 2 min for `opening`). `scripts/walk-film.mjs` is the tool builders film with; how to keep it quick (measured on 2026-12-17: ten stills of walk S took 583 s before, 229 s warm; one changed still about 23 s warm):

- **Keep it warm:** `--warm` sends the job to this worktree's render server (`scripts/render-server.mjs`) and starts it in the background if none answers. Its first run loads the room as usual; later runs skip the load. An edit to code or content reloads its page by itself (the dev server's reload), and a job waits for that load. It serves one worktree (its port comes from the worktree's path, or `RENDER_PORT`), holds one of the two render slots, and exits after 30 idle minutes (log: `shots/render-server.log`; `curl -X POST 127.0.0.1:<port>/stop` stops it). A job with another cam, mood or size reloads the page after dropping the old one first, and a crashed page is replaced by the next job.
- **Wait by blocking:** the call returns when the frames are written. Run it in the foreground with a timeout up to 10 min; a longer batch runs in the background and you end the turn (you are told when it exits). Never `sleep` and check a log.
- **Film only what changed:** `--only S,A` (walks), `--frames 3,7-9` (frames of each walk by number), `--at x,y,deg;x,y,deg` (any sim points). A full re-film is for milestones.
- **Draft size, opt-in:** `--draft` films 960x540, captioned DRAFT, about 2.5 times as fast (ten stills of S: 92 s warm). For placement and layout loops only: judging the look (texture, light, colour, edges) and anything sent to the lead or the user stays at the full-HD default.
- **Scene subset, opt-in:** `--near [margin]` builds only the kit pieces within margin u (default 40) of the frames' points (`?kitnear=`). It loads in about 105 s instead of 130 but draws about as fast; what stands outside the box is missing, shadows too. For a quick check of one spot on a cold run, not for look checks.
- **Paths:** walk_check.py's paths are kept (by the district room file, the sheet and `--every`), so only a changed room pays its 24 s again.
- **Settle:** each still is one draw (`--settle 1`): the ground cache bakes the whole view and the wall fades land whole in that draw. Stills of one spot still differ a little run to run, because the cloud shadows and the wind move with the clock. why: code/2026-12-17-one-draw-stills
- On the laptop, `--gpu` films on its GPU, far faster; `--warm --gpu` works the same there.
