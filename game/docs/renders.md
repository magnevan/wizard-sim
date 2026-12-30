# Renders: stills from a cloud session

Part of the [game README](../README.md). How to film stills and walks without a GPU.

## Which tool

- **A moment, a fight or a place on a dealt land:** `scripts/play3d-shot.mjs`, all the pictures you want in one call. The room is loaded once (1.5 to 2.5 min for a dealt land in the cloud), then each further moment on it takes 10 to 20 s and one in the court about 4 s, in this call and the next ones. No script of your own is needed for it:

  ```
  node scripts/play3d-shot.mjs shots/war --sheet shots/war/all.jpg \
    --also "line=shot=landb166bef1:war-line&local=0" \
    --also "bridge=shot=landb166bef1&local=0&stand=40,-120" \
    --also "charge=shot=landb166bef1:war-line&local=0&frames=30&step=4&size=960x540"
  ```

  A dealt land's file has to be in `packages/client/public/lands/` first (not in git): deal it, or fetch one the public page has, `curl -o packages/client/public/lands/<id>.json https://magnevan.github.io/wizard-sim/lands/<id>.json`.

  `stand=x,y[,deg]` says where the two wizards stand, `frames=N&step=T` takes N pictures T ticks apart, `size=WxH` sets the size, and `--sheet` puts everything side by side in one picture, which is cheaper to look at than each alone. The options at the page's start (`mood`, `fade` and the like) cost a new load when they change, so keep them the same across a call. `--cold` loads a page for each picture: use it to measure loading, or if a picture seems to show something from the one before. why: code/2026-12-29-stills-from-one-page
- **A walk through the opening:** `scripts/walk-film.mjs`, below.

## Walks, and keeping it quick

A cloud container draws with SwiftShader, Chrome's CPU renderer, so a still of the opening costs seconds a draw, and a cold run first starts a dev server and Chrome and loads the room (about 2 min for `opening`). How to keep it quick (measured on 2026-12-17: ten stills of walk S took 583 s before, 229 s warm; one changed still about 23 s warm):

- **Keep it warm:** `--warm` sends the job to this worktree's render server (`scripts/render-server.mjs`) and starts it in the background if none answers. Its first run loads the room as usual; later runs skip the load. An edit to code or content reloads its page by itself (the dev server's reload), and a job waits for that load. It serves one worktree (its port comes from the worktree's path, or `RENDER_PORT`), holds one of the two render slots, and exits after 30 idle minutes (log: `shots/render-server.log`; `curl -X POST 127.0.0.1:<port>/stop` stops it). A job with another cam, mood or size reloads the page after dropping the old one first, and a crashed page is replaced by the next job.
- **Wait by blocking:** the call returns when the frames are written. Run it in the foreground with a timeout up to 10 min; a longer batch runs in the background and you end the turn (you are told when it exits). Never `sleep` and check a log.
- **Film only what changed:** `--only S,A` (walks), `--frames 3,7-9` (frames of each walk by number), `--at x,y,deg;x,y,deg` (any sim points). A full re-film is for milestones.
- **Draft size, opt-in:** `--draft` films 960x540, captioned DRAFT, about 2.5 times as fast (ten stills of S: 92 s warm). For placement and layout loops only: judging the look (texture, light, colour, edges) and anything sent to the lead or the user stays at the full-HD default.
- **Scene subset, opt-in:** `--near [margin]` builds only the kit pieces within margin u (default 40) of the frames' points (`?kitnear=`). It loads in about 105 s instead of 130 but draws about as fast; what stands outside the box is missing, shadows too. For a quick check of one spot on a cold run, not for look checks.
- **Paths:** walk_check.py's paths are kept (by the district room file, the sheet and `--every`), so only a changed room pays its 24 s again.
- **Settle:** each still is one draw (`--settle 1`): the ground cache bakes the whole view and the wall fades land whole in that draw. Stills of one spot still differ a little run to run, because the cloud shadows and the wind move with the clock. why: code/2026-12-17-one-draw-stills
- On the laptop, `--gpu` films on its GPU, far faster; `--warm --gpu` works the same there.
