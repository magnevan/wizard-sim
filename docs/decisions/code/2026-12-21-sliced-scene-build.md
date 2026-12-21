---
status: accepted
date: 2026-12-21
topic: 3D view
---
# The scene build runs in slices, and the shader warm-up counts only shown time

**Context.** The user saw Chrome's "page unresponsive" prompt during loads, more often after switching tabs while it loaded. Chrome offers it when one task holds the page past its hang timeout while the user clicks, presses keys or comes back to the tab. A headless load of the opening (SwiftShader) had a single 11.4 s task for the scene build (`buildKit`, mostly the pieces: grown beds, buildings), then 3.6 s of batching and about 1 s each for the mood and the fader. Separately, the warm-up's 2 s stall rule ([warm-stall](2026-12-20-warm-stall.md)) ran on the wall clock: in a hidden tab the GPU hardly compiles and timers come once a second, so it moved on with programs unready, and the first frames after coming back compiled them all at once.

**Decision.**
- `buildKitSteps` (kit-render.ts) and `batchKitSteps` (kit-batch.ts) are generators that yield after each piece and batch and between the build's sections; `buildKit` and `batchKit` run them in one go (editor, labs). `KitScene.load` runs them with `runSliced` (`slices.ts`): 40 ms of work, then a `MessageChannel` task, which a hidden tab doesn't throttle. The new scene is built off to the side and swapped in whole; builds queue one at a time, since the steps share kit-render's module state.
- `View3D.load` gives a task between the batch, the mood and the fader, and stays `busy` until they're done.
- `compiled()` and the warm-up's cap time the page only while it's shown (`shownClock`, a late tick counting at most 250 ms).

**Why.** The longest task in the build went from 11.4 s to about 1.5 s (one heavy piece), batching from 3.6 s to under 1.1 s, at about the same total. The room switch check still passes.

**Rejected.**
- Building in a worker: the build makes three.js objects and materials and reads module state; a real refactor, for later if the slices aren't enough.
- Skipping the ground bake until the warm-up is done, so it doesn't compile the floors in the first frame: the bake's programs aren't the warm-up's (288 against 294), and in SwiftShader the settle frame grew to 24 s. Needs a GPU measurement first.

**Consequences.** During a room switch the old scene is drawn while the new one builds, behind the loading screen. The settle frames, the ground bake and the rehearsal still compile programs in single frames: on a cold cache they can still be long, measured only on a real GPU ([load-time thread](../../threads/load-time.md)).

**Record.** [Load-time thread](../../threads/load-time.md).
