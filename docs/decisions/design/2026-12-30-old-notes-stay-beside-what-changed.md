---
status: accepted
date: 2026-12-30
topic: Balance and tuning
---
# A rated fight has a log, with the game's changes in between, and nothing in it is thrown away

**Decision.** Each made fight has a log in order of time: the guess, every rating, any number of notes, and the changes to the game that touch that fight (`npm run fight-log`). In the fights room, a fight you have rated has a Log button that shows the same, with a place for one more note. An old rating stays and says how many changes came after it. The change log isn't a new file: it is the decision records, tagged with what they touch (`fights:`).

**Why.** The user (chat, 2026-12-30): "as we make simulation/balance changes those things can become outdated", "we don't want to throw away all notes just because we did some rebalance", and "I guess what I'm envisioning is challenge fights having more of a log system (in think it's just one note now), and having some sort of change log in our game that could merge with that".

**Measured.** Six rated fights, 40 tries each by two scripts, on the rules of 2026-12-29 at night and of the next day. In four of them wins and health lost came out about the same. "The brute and his friends" went from 12 wins to 37 for the careful script, "A lane between rocks" from 29 to 38, most likely because the unseen walls went (no change was tried by itself). None of the nine rated fights replays the same on the new rules, so a replay that parts says only that something changed, not that a note is stale.

**Rejected.**
- *A game version number:* reports, ratings and clips hold the commit already, and a number says nothing of which fights a change touches.
- *The rules' fingerprint (`sim`) as the test:* it changes with every edit, comments too.
- *A change log file of its own:* it would say again what the records say, and every branch would clash on it.
- *Marking ratings stale by themselves:* how much a change matters differs from fight to fight. The log shows it, and scripts can measure it.

**Record.** [Fights to rate](2026-12-28-fights-to-rate.md), `game/tools/challenges/README.md`.
