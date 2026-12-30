---
status: accepted
date: 2026-12-29
topic: Tools, checks and tests
---
# Pictures of shots come from one page that stays loaded

**Context.** Over five threads that built land stories, about a third of the agents' hours went to waiting for pictures. `play3d-shot.mjs` loaded a page for every shot, and a dealt land takes 1.5 to 2.5 minutes to load on a cloud container's CPU renderer, so each thread also wrote its own script to get round that. `walk-film.mjs` already had a render server that keeps its room loaded ([why](2026-12-17-warm-render-server.md)).

**Decision.** `play3d-shot.mjs` sends its shots to that server. `window.__stage(query)` (main3d.ts) makes a new world of the same room in the loaded page and stages the next shot in it; the page is loaded again only when the shot needs another room, another number of wizards or another option read at boot (`stageOpts`, dev-options.ts). Which room a shot is in is only known in the page, so the server tries every shot still to take before it loads another page, and shots of one room come together whatever order they are asked for in. A picture can also name where the wizards stand, its size, or a film's frames, so the threads' own scripts aren't needed.

**A still leaves the ground's cache off.** The cache ([why](2026-12-03-ground-cache.md)) paints the floors of the whole view into a texture before a new place is drawn. On the CPU renderer that takes about 40 s on a dealt land, for a frame that then costs a few seconds, so for one picture it only loses time. The floors look the same without it. A film keeps it.

**Rejected.** A page for each shot kept open at once: two dealt lands in one Chrome run a small container out of memory. Keeping the world and only moving the wizards: a shot sets up its fight from a fresh world, so what the last one left would show.

**Consequences.** What the view keeps from one world to the next has to be forgotten in `View3D.startOver`: a draw of the new world at its first tick, which shows nothing, lets whatever follows the clock see it go back, and the camera's looks are made afresh. A new look or trail has to be added there; if a picture shows something from the shot before it, that is where to look. `--cold` still loads a page for each shot, which is what to compare with, and what measures loading.
