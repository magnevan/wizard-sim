# An agent plays from the bend to the letter

2026-12-24. The opening's lead asked for this run once the court was fixed (PRs 797, 799, 800 and 802): nobody new had played the ending. Method: the `playtest` skill.

One player (Opus), from `?at=bend`, build `afb2668`: 107 moves, 4 min 18 s of game time, never down, no help. They reached the letter, chose "Stay a while", looked round and stopped. The brief held only what the game has said and taught by the bend. It named neither the machine, the ring nor the letter.

![Eight stills: 1 to 3 numbered as below, then four good moments](../reference/playtests/2026-12-24-ending.jpg)

## What the lead asked

- **Do they find the way to the great machine?** Yes, without a stop: 33 s from the west gate's terrace to the round steps, where the last player lost 45. They followed the violet cracks "like breadcrumbs".
- **Do they work out alone that the ring needs something heavy?** Yes, but not without words: the sergeant's line told them, about 8 s after the first sight. "Heavy means my Earth rune, clear as day." First rock 2 s later, ring home about 11 s after the line. They tried nothing wrong first, so the ring's "no" to other elements and the casters who come back are still untested.
- **Do they get the last fight?** Yes: the wide portal opened, goblins poured out, and they shut it with Arcane after about 40 s of fighting from Arcane's arrival.
- **The walk back?** "Restful and about the right length, a good breather." The lamps lighting as they passed were the "best moment": "the exact reverse of the violet ones that died on my way here".
- **The ending?** "It feels like a real ending, warm and slightly funny." The teacher repeating the morning's words gave them "goosebumps: the day picks up where it broke". Of the letter: "exactly what I've been doing all day. A perfect last line." They want to go on. They would not have quit anywhere.

## What to fix, worst first

Each was checked against the pictures, and against the code or the sim.

1. **Arrows go straight through a plain Shield ward** (still 1). "An arrow got me for 23 even through my ward." In the sim an arrow takes 22.9 from a wizard with a ward and 22.9 from one without, and the ward costs 11.5 Concentration on top. It should stop three quarters. The last run's player 1 said the same at the same bend. [#805](https://github.com/magnevan/wizard-sim/issues/805)
2. **After the last fight, some 20 s of nothing** (stills 2). "Awkward: I've saved the academy and get a stare." They went to the sergeant, healed Bram, and held X at a pillar. The view had pulled out to the stair and its first lamps, but in full daylight they didn't see the lamps light. They took it for a picture of the mended machine and later chose the stair as "my guess". The sergeant and Bram set off only when you do, and the arrow on the ground would have come a little later. A less patient player "might think the game had stalled there". [#806](https://github.com/magnevan/wizard-sim/issues/806)
3. **The three runners don't run if you stop to shoot** (still 3). They keep a distance ahead of you, so a wizard who stands still gets three standing targets. All three died on the terrace: "an anticlimax". The cracks did the guiding without them. [#807](https://github.com/magnevan/wizard-sim/issues/807)

**Smaller, not filed.**
- They cast Arcane within a second or so of its slot filling. So the light came down on them after they had used it, and the box with its keys, which waits 3.4 s, never showed: "nothing announced it".
- The view easing back in moved the ground under a held cursor twice: walking after the first sight of the ring, and aiming at the wide portal.
- What shuts a portal stayed unclear to them: its glass, its shaman or the portal itself. All three do, by the rules.
- Nobody says Bram's name in this stretch; they guessed it.
- They never mentioned evening falling, also when asked what changed round them. The pictures show it clearly.
- The opened letter stays in the wizard's hands for some steps after "Stay a while" and looked like a leftover. It is put away 7 u from the lantern, as built.
- The lantern doesn't light from the bench's end, only from in front of it.

## What worked

- **The ring**: the reveal ("WOW"), the sergeant's line, each rock lifting it, the swing home with its shock wave. "Best puzzle beat."
- **The lamps dying violet ahead of them** on the west road: "eerie, I like that. It pulls me along."
- **Shutting the wide portal** and finding every goblin on its last health: "Very satisfying".
- **Rocks, the glass wall, and the blade's sweep with a shock burst**: "the best the fighting has felt".
- **The sergeant and Bram keeping step**: "I feel accompanied, even without words", though they would have liked one.

## What didn't hold, or isn't settled

- *The Arcane beam goes through a row of goblins*, they thought at first, and later that it *stops at the first body*. Not checked.
- *The brute under the leak doesn't freeze.* They sprayed their one Cold rune from too far off three times before he came, so little Cold was left for him once he was near. Not settled: the hint was read at once ("This looks set up for me"), and it still didn't pay off.
- *An arrow flying through the brute is unfair.* Goblins' arrows pass through other goblins by the rules.

## Seconds at each stop

Game time, from the log. Time stands still while an agent thinks, so fights are calmer than for a person.

| Part | Seconds |
|---|---|
| The cut and the fight at the bend | 35 |
| Up the ramp and the west road to the terrace | 30 |
| The three runners | 12 |
| From the terrace to the round steps | 33 |
| First sight of the ring until it is home | 18 |
| The last fight, both portals | 49 |
| Standing about | 21 |
| The walk back, until the teacher speaks | 35 |
| To the lantern and the letter | 14 |

## How cold they were

Not perfectly: agents started from a project thread are given the project's recent notes. This one listed what had reached them: that the last stops are a quarry (Earth) and a court with portals (Arcane), an armillary, the sergeant and Bram. They couldn't rule out that it helped them see the violet holes as doors and try the beam on them, so treat the portals as weaker evidence. The ring's answer they put down to the sergeant's line, and nothing they listed was about the ending. No sound, and the words are handed over as text. One player only, so only the first finding is backed by an earlier run.
