---
status: accepted
date: 2026-11-12
topic: Menus, UI and onboarding
---
# Lesson prompts are keys drawn as pictures, with a few words over them

**Decision.** A lesson's prompt (the battery's, then the drill yard's and the infirmary's) shows the keys for what to do now as pictures that press themselves in order: a rune's key with its symbol and letter, Shift as a wide cap, the mouse with the button lit, a bar filling under a key to hold. Over them sits one short line saying what the cast is for. No sentences.

**Why.** The user, in their round of battery notes on 2026-11-12: "it's unintuitive to read text as you're entering a battle". The same day, asking for the words back over the pictures: "very succinct tutorial instructions to give a little context". This follows the battery's earlier call to show only what to do now, with no wave counts or timers ([log, 2026-11-11](../log.md)).

**Rejected.** The lesson's sentences (the first battery HUD): too much to read at the start of a fight. Pictures with no words at all: no context for what each cast is for.

**Scope (the user, 2026-12-05).** "No sentences" covers the lesson's key prompts only, the tutorial text boxes this feedback was about. It was over-extrapolated: it says nothing against characters speaking, so NPC lines and speech are open.

**Record.** Built in `game/packages/client/src/key-caps.ts` and `battery-text.ts` (commits "Battery: the user's round of notes" and "a few words over each key prompt", 2026-11-12). Backfilled 2026-11-30 from `game/packages/client/src/key-caps.ts` and `battery-text.ts`.
