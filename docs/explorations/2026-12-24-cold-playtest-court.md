# Three agents play from the lighthouse to the last portal

2026-12-24. The opening's lead asked for this run once the lighthouse was fixed (PR 782). Method: the `playtest` skill.

| Player | Began | Played | Build |
|---|---|---|---|
| 1 | `?at=lighthouse` | 154 moves, 7 min 55 s of game time, into the fight at the court's portals; nobody down | `db9e16b` |
| 2 | `?at=court`, the west side of the court | 89 moves, 5 min 53 s; beat the goblins, then got lost and stopped | `b3d90dd` |
| 3 | player 2's own game, just after the ring's third rock | 11 moves, 30 s; to "The opening ends here for now" | `b3d90dd` |

All three were Opus, briefed only with what the game had said and taught by then (see "How cold they were" for what else they had). Player 1 was cut off when the usage ran out, and that game was lost, so there is only what they said while playing, no closing answers. After player 2 gave up, the checker (the agent running the test) threw the three Earth casts and handed the game to player 3. So the one player who got as far as an empty court didn't find the way on to Arcane. [The walk back to your lantern](../decisions/design/2026-12-24-the-way-back.md) (PR 785) came in after these builds and hasn't been played cold.

![Eight stills, 1 to 6 numbered as below, then the two best moments](../reference/playtests/2026-12-24-court.jpg)

## Does it do what it is for?

Up to the court, yes. The lighthouse holds: player 1 tried frost and the blade first, then "Lightning likes water, I saw that on the rocks. Try Water on the crystal, perhaps it shorts out", and had Lightning 102 s in. The quarry was their best stretch, the bend a "good, tense fight", and nobody told them any of it.

In the court the portals explain themselves: "a violet thread runs from the goblins staff into the door, so he is holding it open. So I should kill the staff goblin and I guess the door will shut." But what comes after breaks in two places, and together they cost the opening its ending.

## What to fix, worst first

Each was checked against the pictures, and against the code or the running game.

1. **With the goblins beaten, nothing says that the hanging ring is what's left** (player 2; still 1). They won by 89 s, then spent 264 s on everything else and stopped. "In real life I would have quit by now thinking the game has ended or broken." The sergeant's shove, the one hint that the ring wants a push, comes once, in the first seconds, while you walk. The answer to a wrong spell, a small spark off the ring, can't have helped: they aimed there once (turn 61), a glass wall across the crack, which gets no spark by the rules, and a Life beam at it, and saw nothing they could read. Earth went unsaid on purpose; what is missing is a second look at the ring once the court is quiet. [#787](https://github.com/magnevan/wizard-sim/issues/787)
2. **Kill the wide portal's two casters before the ring is mended, and the last fight never comes** (players 1 and 2 both went for them; still 2). Nobody is left to haul it open. Player 3 got Arcane and saw the closing words about 6 s after its keys, with no goblin in between. In the sim: normally 6 goblins come out of it within 8 s, with its two dead none. [#788](https://github.com/magnevan/wizard-sim/issues/788)
3. **Goblins on the floes are statues** (player 1; still 3). They froze a path out to them and killed two crews and most of the brute from their own ice. Of the brute: "like shooting a statue". The way out to them they loved. [#789](https://github.com/magnevan/wizard-sim/issues/789)
4. **No way shown from the bend's terrace to the armillary** (player 1; still 4). About 45 s lost in the big court: first after violet building shade taken for magic, then down a stair to a pier. Red arrows at the screen's edge found the way. [#790](https://github.com/magnevan/wizard-sim/issues/790)
5. **A portal with its casters dead looks like a violet crystal** (players 2 and 3; still 5), so it doesn't ask to be shut. [#791](https://github.com/magnevan/wizard-sim/issues/791)
6. **The sergeant lets goblins hit her**, here for about a minute; she does nothing back until the ring is mended (player 2; still 6, the 5 over her is a hit). [#792](https://github.com/magnevan/wizard-sim/issues/792)

Nobody speaks from the lighthouse to the end, and it shows again: "nobody has told me why I climb" (player 1, after the bend), "She has not said a word all through the fight, that is strange" (player 2). That is [#779](https://github.com/magnevan/wizard-sim/issues/779).

**Smaller, not filed.** After Earth, nothing points up the road to the bend; player 1 took the only gap and the arrows agreed. A goblin's spear took 23 health, and two at once 45, which surprised them. They stood in the sea between their own ice and the quay for some seconds, losing health, before they noticed. In the court a goblin close behind the sergeant is hard to see and hit. Player 3 saw neither portal close: the beam lay over it, but the test keeps only one picture a second, so somebody should look at it in motion. The words at the lower left are far from where you look. The turning rings hide you when you stand behind the machine. On the lawn south of the court a dirt path has hard edges (player 2, closing answers).

## What worked

- **The quarry's hammer**: luring a brute under it was "the best moment yet" (player 1).
- **The first sight of the machine**: "WOW", and "So THIS is how the goblins get in". The rip hauled open by a goblin was the "best told moment so far, wordless" (player 1).
- **The camp seen through the portal**, and the way round the glass: two rocks from the side and the caster was gone, "the best moment so far" (player 2).
- **Freezing a road over the sea**, and the haul road's ice falling in view: "Clear cue" (player 1).
- **Arcane arriving**: the light over the floor, the last slot filling, the pillar of light (player 3).

## What didn't hold

- *The rune panel opens "Rebind Runes" while you steer down over it* (player 2). It opens only for a press shorter than 0.3 s of real time. They held for 1.4 s of game time, which the test probably ran through faster, so a person's hold wouldn't open it. Not tried by hand.
- *"You used to see the well's light from here"* and *"That's twice you've saved me"* (player 2, wandering north). Greetings for the way in, replayed because of the checkpoint start.
- *The end is abrupt and nobody turns to you* (player 3). True in that build; PR 785 has since put the walk home after it.
- *A white-bearded stranger behind the machine* (player 3). That is Bram, who runs in as the ring goes home. They had started after he was introduced, so it doesn't count against him.

## Seconds at each stop

Game time, from the log. Time stands still while an agent thinks, so fights are calmer than for a person.

| Part | Seconds |
|---|---|
| Lighthouse until Lightning is learned | 102 |
| Out over the ice, the floes, the brute, until the haul road opens | 100 |
| The haul road and the quarry until Earth is learned | 119 |
| The road up and the fight at the bend | 41 |
| From the bend to the round steps | 84 (about 45 lost) |
| Player 2: the court until the last goblin is dead | 89 |
| Player 2: until they gave up | 264 |
| Player 3: from Arcane's keys to the closing words | about 6 |

## How cold they were

Not perfectly. The lead asked to keep the project's notes on Cold, Lightning, Earth and Arcane out of the players' context. That wasn't possible: agents started from a project thread are given them. Player 2 listed what they had seen, among it the court as the last stop, the portals and Arcane; player 3 the same. The brief had them mark guesses that didn't come from the picture. Player 3 said of beaming the first portal at once: "Don't count this as proof that a new player finds out what Arcane is for." The stuck spots come from the pictures and the log, and player 2 got stuck in spite of the notes.

The checker had seen the design, so the checker didn't play, apart from walking back to the ring and throwing Earth at it. No sound, and the words are handed over as text.
