---
status: proposed
date: 2026-12-31
topic: Balance and tuning
---
# Two trials for Blink: long ones cost more, and walls and big enemies stop it

**Trials, off by default.** In the fights to rate (`#challenge`) a switch above the list, and beside "Fight it again", plays a fight by today's rules, by either trial or by both. Each is also a setting of its own in the Tune panel (F2):

- **`blinkPerU`, the price of distance** (try 2.5). Up to 12 u (`blinkNear`) a Blink costs 40 Concentration, as now. Each unit beyond adds `blinkPerU`: a jump of 20 u costs 60. One you can't pay for in full is refused.
- **`blinkStops`, what is in the way.** 1: rock and walls, also those that wizards raise, but not your own side's force fields. 2: big enemies and those with a shield or a wheel too. Goblins and archers never stop one. A Blink with such a thing in the way is refused.

A refused Blink costs nothing, and a ghost of you darts to the farthest spot it could have reached on that line and stands there for a second: smoked glass with a gold edge, drawn in front of whatever stopped it. With no way at all, or too little for any Blink, it stands on you. Too dear, it also flashes on the Concentration bar what it would have taken. Price and hindrance go by where the Blink would land, not by where you aim: into rock or off the map it lands short, and is priced so. A Blink that does go lands at your cursor. With both at 0 nothing changes. The user decides whether either stays.

**Why.** The user, after rating five made fights (chat, 2026-12-31): Blink "does really trivialize some things. But on the other hand, being able to escape feels very good and empowering", and "we may want to consider if we should at least change blink". In those five fights they blinked eight times, 16 to 23 u each, which is about 3.5 s of walking, so whoever stood near had to start over. For 84% of the time they had the Concentration for another. Of dying in live play they wrote that it happens when "you didn't have enough concentration for a blink when you were relying on it".

In 17 Blinks from their rated fights 2 crossed rock, 2 a brute or a shieldbearer, 2 more only goblins or archers, and 11 went away through the open. So the second rule makes the ground and the big enemies matter, and only the first touches the usual opener on an open field: from a full pool one jump of 20 u leaves 40, not 60, which is a short one at once, or another of 20 u after 4 s.

The switch's trial ends as you leave the fights to rate or begin a match, and is never saved with your own tuning. The Spark guard's Retreat, a step of 3 u, is untouched by both trials.

**Costs.**
- A refused Blink in a panic is infuriating too. The ghost has to be seen at once.
- Somebody ringed by goblins gets out, but behind a line of shields or with their back to a rock they may not.

**Rejected for the trials.**
- Going as far as you can pay or as the way is free. The user: a hop "like half a wizard length", or into "a crowd you wanted to blink past", and "a bad blink could be pretty infuriating"; then: "probably better to keep the rule about it always being on your cursor" (chat, 2026-12-31).
- Starting from 25 and paying the rest as a debt. The user: "it feels like a strong buff?"
- A price from the first unit. The user: "Teleporting back and forth past a wall might also end up too powerful with this cost metric, since it'll be very cheap as the crow flies, but far for enemies to walk". So a short one never costs less than now.
- A preview on mouse down and the jump on mouse up: it slows the spell that has to be instant.
- Casters that lock it, or places where it fails. The user: "those don't feel quite right", a brute force answer that is hard to find out about.
- Goblins that stop it: a ring of them would take the escape away just when it is needed.
- A shorter reach: the user asked for reach without a limit ([2026-12-23](2026-12-23-playtest-numbers.md)).
- A dearer flat price ([25 to 40 on 2026-12-26](2026-12-26-blink-costs-more.md)): it hits the short escape as hard as the long one.

**Open.** What elements do in a Blink ([a trial](2026-12-31-a-blink-to-charge-with.md)). The user: "Maybe its an opportunity to revisit what elements on blink does as well". Claude's proposal, not answered: with Arcane it goes through everything, so passing a wall is something you plan and pay a rune for.

**Record.** `blinkShort` and `blinkFar` in `game/packages/sim/src/cast.ts`, the ghost in `game/packages/client/src/view3d/fx/blink.ts`, the switch in `game/packages/client/src/trial-rules.ts`. A trial there is a name and a set of Tune knobs, so other rules can be tried the same way; a rating given by one says so and isn't held against the fight's guess. Tests: "the trials of Blink" in `structures.test.ts`.
