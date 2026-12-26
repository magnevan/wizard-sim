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
- Pips are lit or dark, never part-filled. A pool of one rune shows none: the whole key is its gauge. A pool of more than eight is a number (`7/12`): pips can't be counted at a glance there, and the user wants no cap on how many runes a wizard can own.
- While you are open, the keys that are filling glow violet and their fills have a violet edge.
- A queued rune you don't have yet takes all the regen. Its key lights up at the rim in its colour, the other fills stop and turn grey, and the banner shows the rune in grey until it pops in. (It used to blink.)
- Where the place feeds an element, that element's colour pulses slowly behind its icon, full or not, and its fill and rim are stronger while it fills. The user found the page's first version of this a little too subtle.

**Rejected.** For the fill above one rune: a thin line climbing the key, and a thin bar under the pips. For the rune waited for: the same sign with sparks drawn in from the other keys; the user picked the quiet one.

**State.** `client/src/hud-cap.ts` (`capFill`, `capClasses`, `regenSigns`), `hud-style.ts`, `painted-hud.ts`. A key whose last rune sits in the queue is grey too: there is none left to spend. The sim answers which element is waited for and what a place adds (`runesOwed`, `runeFeed` in `world.ts`); only the harbor by its cold store and the ice room feed one today (Cold). Stills: `shot=hud`, with `hudRunes=wait` or `hudRunes=rich`.
