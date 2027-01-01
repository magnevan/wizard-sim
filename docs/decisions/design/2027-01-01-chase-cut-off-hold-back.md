---
status: superseded
superseded-by: design/2027-01-01-goblins-who-surround-you
date: 2027-01-01
topic: Enemies
---
# Small ones chase, cut off or hold back, as a trial

**Decision.** For the user to try, off in the normal game: two trial rules in the fights room. They take the place of two from the night before, in which half of the small ones ran to places all round where you would be.

- **Small ones share the work** (`hunt.block` at 4). Each goblin, skeleton, cultist, shade or wolf asks what it can do that the others don't, in this order:
  1. *Get in the way.* If you walk and it can be at a spot on your way before you (within `hunt.soon`, 3.5 s), it runs there. The four who get there soonest go, side by side across your way. They expect you to go on circling if you circle. The spot where the two of you would meet comes nearer as they close in, so they end up coming at you. Who is right behind you never does this.
  2. *Go for you.* The six nearest of the others, spread out [as today](2026-12-23-goblins-fan-out.md).
  3. *Hang back.* The rest stay 8 to 10 u off (`hunt.back`), spread round you, and step in as soon as there is room or a chance. Today they stand 3 to 5 u off, where one burst takes them along.
- **Everyone works together**: that, and [archers who surround you](2027-01-01-threats-from-more-than-one-side.md).

Nobody is given a role to keep: it follows each moment from where everyone is. While you walk, nobody skulks.

**Why.** The user (chat, 2027-01-01), on recordings of the earlier trial: "there are times where goblins seem to basically be running ahead of the wizard in the same direction as him, which looks odd." He would do one of three things in a goblin's place: get close and hurt him, keeping some separation; with many on him already, "try to get ahead of where the wizard is going and cut him off", and once ahead "try to block him off"; and with many doing both, "stay a little further out "in reserve"", which "prevents you from dying en-mass in AOEs". "I'm not sure what's an elegant way to capture this type of behavior".

**Running without a spell** (`game/tools/wizard/circle.mjs`, four tries today and three with the rule, at the distance that costs least). Health bars lost in 10 s; the share of the time when all enemies were on one side; the share of the enemies that one blast of 3.5 u could catch:

| | Today | Small ones share the work |
|---|---|---|
| The goblin crowd at step 3 | 0.26, 70 %, 39 % | 0.57, 32 %, 28 % |
| crowd-open | 0.22, 95 %, 54 % | 0.47, 49 %, 46 % |
| gang-open | 0.25, 100 %, 50 % | 0.36, 100 %, 60 % |
| Bones all round | 0.74, 87 %, 42 % | 1.34, 62 %, 44 % |
| Two knights and their bows | 0.55, 90 %, 47 % | 0.66, 81 %, 45 % |
| The waves at step 3 | 0.39, 85 %, 46 % | 0.51, 69 %, 48 % |

Running on ahead of the runner, his own way: 0 % of the time, against 4 to 11 % in the earlier trial. A goblin turned back on its way 0.2 times in 10 s, against 0.7 today (measured just before the last small changes).

**With spells.** The scripted wizard at the user's level won 76 of 96 tries at these six fights with the rule and 82 without. Most of that is the goblin crowd at step 3: 7 of 16 against 12 of 16, which at so few tries is a hint and no more. In the other five nothing clear changed. It can't tell how being hunted this way feels.

**Rejected.**
- *Places all round where you will be* (the earlier trial, `hunt.flank`): a place that always lies ahead of you is one you can never stop running to.
- *Chasers first, and only who finds no room cuts off:* those who could have met you turned to run behind you instead, and a runner lost hardly more than today.
- *Expecting you to walk straight on:* those in the middle of your circle then never saw a way to you.
- *Six who cut off instead of four:* no clear gain, and fewer hang back.

**Record.** `game/packages/sim/src/roles.ts`, called from `planFan` (`fan.ts`); `small-roles` and `all-roles` in `game/packages/client/src/trial-rules.ts`.
