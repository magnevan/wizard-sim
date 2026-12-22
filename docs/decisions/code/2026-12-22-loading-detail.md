---
status: accepted
date: 2026-12-22
topic: 3D view
---
# The loading screen lists every stage live, and each freeze is put down to what was running

**Context.** The user hit Chrome's "page unresponsive" prompt while loading the opening and asked for a lot more detail on the loading screen. It knew three steps; the ten stages of [load-timing](2026-12-20-load-timing.md) were only printed after the load, and each was reported once it was over, so nothing could say what a freeze was in.

**Decision.**
- The code doing a stage names it as it starts (`loadTiming.enter`, `detail`, `count`), and a stage runs until the next begins, so the stages add up to the total and `other` is gone. The build's and the batching's steps yield what they are about to do (`slices.ts` `Step`).
- Work that can outlive its load (a room switch while a room still loads) reports through `loadTiming.mine()`, which is dropped once another load has opened.
- `load-watch.ts` takes Chrome's long tasks, the files as they arrive and the time in a hidden tab. A freeze is put down to whatever was named the longest while it lasted, with the piece, shader or spell. The last one is reported after its frame, so the console lines wait 300 ms.
- The screen (`loading-screen.ts`) opens from `entry.ts`, before the game's code has arrived, and lists the stages, a new one for boot's rules, sound and panels among them. Copy details, and Copy last load in F4 Stats, put the whole list on the clipboard with the browser, the build and the graphics card.
- A step that may hold the page gets a drawn frame first (`painted`), so its name is up. The clocks and the bar are CSS transforms, which the browser moves without the page's script.
- The first ground bake gets a frame of its own before the first frame drawn, and the rehearsal draws no further frame in one of the game's once 40 ms have gone: two long tasks become several.

**Why.** Checked in headless Chrome with the page's script blocked for 5 s: the clocks ran on. The opening's load (software rendering) names all its freezes, the worst being the first frame drawn.

**Rejected.**
- Timing frames ourselves to find freezes: a hidden tab's throttled timers look the same as a freeze.
- Drawing the screen from a worker (OffscreenCanvas): more code for what CSS transforms give.

**Consequences.** Firefox and Safari report no long tasks, so no freeze is listed there. A freeze inside the graphics driver can stop the whole browser from drawing, the clocks too. Naming a freeze doesn't shorten it: the first frames are still single long ones on a cold cache.

**Record.** [Load-time thread](../../threads/load-time.md).
