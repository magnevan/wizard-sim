---
status: accepted
date: 2026-12-22
topic: Audio
---
# Spell rule set D sounds go in on Astra's pick, to be judged in play

**Context.** Twelve sounds were made for the rule set D cues, two takes each. Loose clips could not be judged, so the sounds are heard in play and changed there.

**Decision.**
- One take of each was picked from spectrograms and loudness, not by ear. The other takes stay in project files.
- Only cues with a trigger today are wired: Binding back, Sigil and Shield refusals (`dry` events by `look`), dispel, coat spent, charged burst, boil, the low-Concentration strain loop (per seat, only while a barrier or curtain is held, louder as strain grows), and the four rebind-screen stone-cap sounds (through the menu's `uiSound`).
- Not wired, no event or already covered: opening loop, ward snap, siphon, prism, hedge, disruption (the sim emits nothing for held magic).

**To swap a take.** Replace `content/audio/sources/made/d-<name>.mp3`, run `npm run audio:bank`, and revert any re-encoded old ogg files.
