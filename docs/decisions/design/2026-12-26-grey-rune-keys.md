---
status: accepted
date: 2026-12-26
topic: Menus, UI and onboarding
---
# A rune key is grey until you can spend it

**Context.** The user, after playing: it was hard to tell how much magic you have, the regen was obscure, and opening yourself showed almost nothing. The pips' slow fill was the only sign, and with several pools refilling at once each one crept. Five concepts were tried on a [playable page](https://claude.ai/artifact/Wr47Co8fh72tMGJs9Dhabw): grey keys, a stream of sparks from the keyboard's rim, one bar with the next five seconds of regen, countdowns on the keys, and a ring at the wizard's feet. The user picked the grey keys as the cleanest and set the details.

**Decision.**
- An element with less than one rune to spend is grey. Its colour rises behind the icon, and the icon gets its colour back, with a pop, only when the rune is ready.
- With a rune or more but not a full pool, a faint wash rises towards the next rune.
- Pips are lit or dark, never part-filled. A pool of one rune shows none: the whole key is its gauge.
- While you are open, the keys that are filling glow violet and their fills have a violet edge.

**Rejected.** For the fill above one rune: a thin line climbing the key, and a thin bar under the pips.

**Open.** A sign for a queued rune that takes all the regen, and one for a place that feeds an element.

**State.** `client/src/hud-cap.ts` (`capFill`, `capClasses`), `hud-style.ts`, `painted-hud.ts`. A key whose last rune sits in the queue is grey too: there is none left to spend.
