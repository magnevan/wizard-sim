---
status: accepted
date: 2026-12-25
topic: Menus, UI and onboarding
---
# A cast that does nothing answers, and shows Space where Space would work

**Context.** In the [second cold playtest of the whole opening](../../explorations/2026-12-25-cold-playtest-second-whole-opening.md) players solved the ward stone's riddle by the Water well (Shield and Fire) and enjoyed it, then stood there with the right runes loaded and tried every key but Space ([#850](https://github.com/magnevan/wizard-sim/issues/850)). The opening had never named that key, and the casts they tried gave no answer at all. The user's bar is hints, not explanations: too many prompts are condescending. The choices are the opening lead's and the builder's; the user can turn them round.

**Decision.**

- **Everywhere in the game, a refused cast shows on the runes.** The loaded runes shake once and go dull for a moment, and stay loaded. It is so for any cast that has no effect, that you can't pay for, or that you haven't learned.
- **If the same runes do something with Space, its key shows beside them for two seconds.** No words. They only ever see it after they have tried another key, and not while a prompt on the screen shows Space already. Nor when the cast was only short of Concentration, or was a Blink with something in its way or too soon after the last (since 2026-12-31): a player short of it for a Blink took the key for a mistake, since Space gives a ward instead.
- **By the keeper in the fire, "Ward yourself" with Space** shows to a wizard who has exactly Shield and Fire loaded and has never cast a ward. It never shows before the pair is loaded, so the riddle stays theirs. One ward cast anywhere ends it for good.
- **No new sound.** A refused cast with no effect is silent until the user has heard one.

**Why.** Silence after a keypress reads as "wrong runes", and sent players back to a riddle they had already solved.

**Rejected.** Telling them on the stone or in the keeper's words which key to press: it gives the riddle away. Blocking the other casts there: a rule used in one place only.

**Record.** `refused` in `sim/src/cast.ts`, `refuse` in `client/src/hud-core.ts`, `client/src/basin-text.ts`. [The keeper in the fire](2026-12-23-the-keeper-in-the-fire.md).
