---
status: accepted
date: 2026-12-28
topic: Netcode
---
# Netcode changes are scored on recorded matches

**Decision.** `game/scripts/net-score.mjs` plays F9 reports through the real `RollbackSession` over seeded pretend links and counts what a friend's page showed and then took back, how much it replayed, and how long it stood still. Tick speed is a score of its own. How to use it and what the counts mean: `game/tools/net-score/README.md`.

**Why.**
- Scripted wizards mislead: they gave the aim guess far fewer misses than real hands do.
- Wrong guesses are only a clue. Most move nothing anyone can see, and a version could get rid of them by making the controls coarse.
- Work is counted, not timed, so the scores are the same on every computer. Only the speed test times anything, and only as a percentage between two versions that took turns on one machine.

**How.**
- A recording is cut into stretches of 10 s at most, each from the recorded world. A version that rounds the inputs moves the wizard a little, and over a whole match that would grow into another match.
- The worlds are played by the rules of the build they were recorded on, with the netcode under test: later builds change people and places, and about a fifth of the older worlds can't go on in them. The speed test has to use today's rules, so it carries worlds over by the names of their fields and leaves out those that don't fit.
- A hit counts as shown truly when the match has the same one within 0.25 s, so one that is only early or late isn't counted as undone.

**Rejected.** Playing two solo recordings in one world to get co-op: the second wizard would aim at enemies that aren't there.
