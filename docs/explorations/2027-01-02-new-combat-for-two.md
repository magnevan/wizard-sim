# 2027-01-02: New combat for two scripted wizards

Since [a trial goes with the match](../decisions/code/2027-01-02-a-trial-goes-with-the-matchs-tuning.md), friends can play by "New combat". Is it then far too hard? Two [scripted wizards](2026-12-30-a-wizard-that-thinks-ahead.md) at the user's level (`player`) played the fights made for two, and the six of the next sitting, which are made for one.

## In short

- **For two it isn't too hard.** They won nearly as often as by today's rules, lost about a quarter to two fifths more health each, and took as long or a third longer.
- **Alone it is much harder.** The same wizard won 25 of 30 by today's rules and 15 of 30 by New combat, most clearly at "Bones all round" (5 of 6, then none).
- **A friend halves the harm,** by either set of rules, in fights whose enemies weren't made more for two.

| Fights, tries each | Rules | Won | Health bars lost, each | Falls in a fight | Seconds |
|---|---|---|---|---|---|
| Seven for two, 42 | Today's | 42 | 0.20 | 0.05 | 45 |
| | New combat | 41 | 0.25 | 0 | 60 |
| Five of the next sitting, two wizards, 30 | Today's | 30 | 0.31 | 0.07 | 51 |
| | New combat | 30 | 0.44 | 0.20 | 51 |
| The same five, one wizard, 30 | Today's | 25 | 0.72 | 0.33 | 61 |
| | New combat | 15 | 1.08 | 1.10 | 58 |

"New combat" is the one on the button, `new-combat-casters`. The sixth of the sitting, "From light to light", is left out: the script never finished it by any rules, so it says nothing.

## What it can't say

- Each wizard plans as if the other stood still, and neither gets the other up, so two people may do better.
- The sword of your runes and the raised shield weren't tried. The seven fights were also played by the trial that gives them, but the script never raises the shield or swings, so that only repeats New combat.
- Six tries a fight: one win more or less is luck. The seven fights for two were easy for the script by any rules, so they don't show where the limit is.

Again: `node tools/wizard/run.mjs --skills player --players 2 --n 6 --trial new-combat-casters --fights nine-bows,five-sturdy-bows,brute-each-side,an-end-each,two-drums,eight-goblins,thorn-ends-two --secs 150` from `game/`, and with `gang-open,edge-crowd-3,pack-around,front-and-sides,hold-the-stone --secs 180`.
