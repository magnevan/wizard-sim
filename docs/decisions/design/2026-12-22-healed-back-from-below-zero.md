---
status: accepted
date: 2026-12-22
topic: Rooms, Survive, death
supersedes: [design/2026-12-22-downed-in-the-battery]
---
# Out of health you sink below zero, and healing brings you back

**Decision.** In a fight on the opening's route, a wizard out of health falls to a negative amount of health and slowly sinks deeper. Healing them by that amount gets them up.

- Any Life that heals a friend works: beam, spring, ring, ward, a coated weapon. While it comes in, they stop sinking. Your own Life counts too if it is still going when you fall, such as a spring you fell in.
- At zero they stand up with a little health. Nobody has to stand still beside them, so the healer can keep moving and keep a distance.
- Sink to the floor and you are out until the step is won or starts over. Each fall in the same step starts deeper, so the second rescue costs more than the first.
- Down, you can crawl but not cast, so you can drag yourself towards your healer or out of their way. Enemies leave you alone.
- Playing alone, you get up by yourself once a step, and the enemies round you are thrown back. The next fall in that step starts the step over.
- With nobody left standing, the step starts over. A friend who left the game doesn't count as standing.
- Winning the step gets everyone up at half health.
- The health bar shows the debt: it fills from the right end towards the left, and healing empties it back to the right. Friends see the same bar over the body.

**Why.** Magne, 2026-12-22: "We should probably associate getting up with a certain amount of healing. Like you're at negative X life, and healing X gets you up." It makes the revive a spell you aim under fire, with the element the party already heals with, instead of a timer you stand on. The bar is theirs too: "we can have a negative health bar that starts at the right anchor instead of left and grows towards the left."

- The cost: a party with deep Life revives fast late in the game. That is the price of tying it to an amount.
- A party with no Life in hand can't rescue anyone until the step ends. On the route Life comes before the first such fight.

**Rejected.** Standing beside the body for a few seconds (the placeholder, and Survive's Rally): it uses no magic. A friend's Sigil that lifts you and holds one of their Bindings, and going down on your knees for a few seconds first: offered as options, not picked. A shortest time to revive whatever the healing: it works against the amount.

**Record.** Three options and the numbers: [How reviving works](https://claude.ai/artifact/HXLLXPVoeBDN9Sy7QWzGNY); Magne chose "Build it" on 2026-12-22. It answers [#440](https://github.com/magnevan/wizard-sim/issues/440). Used by the battery's fight and the flame's grey test (`#flame`). Survive keeps [Rally](../log.md#2026-11-05-survive-review-answers-round-1), the yard and the infirmary keep their rule that nobody stays down. Numbers: `SINK` in `game/packages/sim/src/config.ts`, live in Tune › Going down; they are first guesses, to change after playing. Code: [negative health](../code/2026-12-22-negative-health.md).

**Since then** [a wizard who is down lies still](2026-12-27-the-fallen-lie-still.md): no crawl.
