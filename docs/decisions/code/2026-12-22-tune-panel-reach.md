---
status: accepted
date: 2026-12-22
topic: Tools, checks and tests
---
# The Tune panel's reach is written by hand and checked by a probe

**Context.** The Tune panel had over 600 sliders and a description for 84. Nothing said that a number for one spell also moved others: Arcane's damage changes the archer's arrows, a spray's range changes the turret that casts it. Magne asked for descriptions, for what is relevant to come first, and for each knob's blast radius to be plain.

**Decision.**
- Each knob has a note in `packages/client/src/tune/notes.ts`: what it does, when a change shows, and its reach as a few tokens (`fire/force`, `+cold`, `weapon:ice`, `enemy:brute`, `in:survive`). `reach.ts` matches the tokens against a catalogue of every spell, weapon, guard and enemy. One list gives the reach tag, the list behind it, the Now page and part of the search.
- A note also names the knobs it works with: the ones multiplied, added, capped or traded off into the same result. That answers "does Channel rate raise damage a second, or how often it hits?" with the text, and "what else sets it?" with the list. The list is read from the code by hand; the test only checks that the names exist.
- How a spell works is said once, at the head of its section (`tune/guide.ts`), as a formula in its knobs with their values now. A knob's text then only says what it is and what a reader would get wrong, in the words players use (DPS, AoE). Magne found the audited texts too long for what they told. A test holds each formula to knobs that exist and reach the thing it is about; the formula itself is read from the code by hand.
- The panel shows one thing's knobs at a time and folds away what the running world doesn't use, worked out from the reaches (`in:`) and the enemies the world has had, not from a list of pages. The number of knobs will grow with every mode and enemy, so a new one must fold without anyone remembering to list it.
- `test/tune-notes.test.ts` fails on a knob with no note, a note with no knob, and a token that matches nothing.
- `tools/tune-reach.probe.ts` checks the reach against the sim: it plays every spell, weapon and guard, notes which numbers were read, changes by half each one the notes say doesn't reach it, and reports the scenes that come out different. It isn't in the test run: it takes minutes and its scenes don't set off everything (about 130 knobs move nothing in it).
- The full-size panel stops the game offline. In a match it can't, so it only takes the keys.
- Numbers that no code reads were taken off the panel (`UNUSED` in `tuning.ts`); the config keeps them where code still names them.

**Rejected.**
- Working the reach out live, by watching which numbers a cast reads. Most reads are guards or shared set-up (a fire cone reads the ice numbers and does nothing with them), so everything looks wide.
- Reach as prose only. It can't be checked, and the Now page would need a second list.

**Cost.** A change to which spells use a number needs its note changed too, and only the probe notices. The notes load with the panel (25 kB gzipped); the only code that runs without it is `tune-context.ts`, which reads each step's events.
