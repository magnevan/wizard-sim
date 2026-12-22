---
status: accepted
date: 2026-12-22
topic: Tools, checks and tests
---
# An agent's playtest owns the page's clock

**Context.** An agent that plays the game takes many seconds to think, and a cloud container takes seconds to draw a frame. In real time the game would run on without it, in slow motion.

**Decision.** `game/scripts/playtest.mjs` replaces `performance.now` and `requestAnimationFrame` in the page before the game's scripts run. Once the game has loaded, time moves only when the script says so, 1/30 s a step, and steps nobody looks at are not rendered (`view.opts.noRender`). Input goes in as real mouse and key events. A move ends a third of a second after the player is badly hurt.

**Why.** The game's own loop, input code and HUD run unchanged, so the player meets what a person meets, the rebind screen under the cursor included. Nothing is added to the game.

**Rejected.** Driving the sim directly, as the bots do: it skips the picture and the controls, which is what a playtest is for. A pause mode in the game: more code to keep for the same result. Scripts that fight for the player: the first two players managed without, and would have reported less.

**Consequences.** It reads private fields (`view.hud.core.drawPrompt`, `view.opts`, `view.ground.budget`), and a rename breaks it. CSS fades run on real time. It takes no render slot (`renderSlot: false`), because it stays open for half an hour and would hold one of the two; don't run more than two games at once.
