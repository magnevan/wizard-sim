---
status: proposed
date: 2027-01-02
topic: Enemies
fights: [a-duel, two-apprentices, behind-the-goblins, the-old-master]
fights-line: Four new fights with enemy wizards, who cast your own spells and ward against what you use
---
# Enemy wizards cast as you do, with less of everything

**Decision.** An enemy wizard plays by your rules. He queues runes one by one, casts with the same buttons, and everything he does is a spell you could have cast: beams, sprays, stones, ground spells, rings, a turret, glass, a Blink, mending himself, drying or dousing himself. He pays with runes, Concentration and Bindings of his own. There are three, and the fights name them: an apprentice, a wizard and a master wizard.

**How he is weaker.** Exact numbers are in `game/packages/sim/src/rival-tiers.ts`.

| | You | Apprentice | Wizard | Master |
|---|---|---|---|---|
| Concentration | 100 | 50 | 75 | 88 |
| Bindings | 1 | 0 | 1 | 2 |
| Elements | all | Fire, Water, Lightning, Cold | all | all |
| Most runes in a spell | 5 | 1 | 2 | 3 |
| His spells hurt | | × 0.6 | × 0.55 | × 0.65 |
| Walks | | × 0.68 | × 0.72 | × 0.82 |
| Sees you late by | | 0.5 s | 0.35 s | 0.25 s |
| Health | 100 | 132 | 275 | 264 |

He has more health than you, or a good spell or two would end it before he had done anything.

**How he fights.**
- **His ward answers you.** He remembers what you have used on him, half forgotten after 7 s, and wards against the one or two elements he has seen most. Hit him with something else and he changes it, which costs him a cast. A master also counts what you have queued. Nobody can ward against Arcane, so it always gets through.
- **You see it coming.** His runes stand over his hat as he queues them, as a friend's do, and he holds a big spell for about half a second before he sends it. After it he rests, and that is your opening.
- **He mixes.** What he picks depends on how far off you are, whether you're wet, cold or warded, and what he did last; now and then he takes the second best. Soaked, you get Lightning.
- **He aims where you're going,** not where you are, so turning about makes him miss. A beam of his follows you more slowly than you can run round him.
- **He looks after himself:** round you at a distance, out of glyphs and off burning ground, glass between you when you hold a beam on him, a Blink when you come close.
- **Being frozen again and again is no fun:** after anybody has thawed, no enemy wizard freezes anyone for 5 s. Their Cold still chills.

**Why.** The user (chat, 2027-01-02): "can we try creating some in-game wizards that are also smarter to fight? Maybe they put on wards trying to match elements you have, and they throw out various spells from your repertoire. I think internally they should have some similar rune/concentration representation to yours, but weaker than you". It builds on [the spec of 2026-11-14](../../explorations/2026-11-14-enemy-wizards.md), which wanted the same readable runes, a slower hand and an opening after each big spell.

**What the scripted wizards did.** At the user's level one won each of the first three fights 12 times of 12 and the master's 10 of 12. It lost 0.25 health bars to the apprentices, 0.8 in the duel, 1.2 to the wizard behind goblins and 1.7 to the master. The duel took it 81 s; one with perfect aim needed 17 s and lost 0.1. A wizard who only ever used one attack won the duel too, and needed twice as long as one who changed his: the ward does what it is for.

**With friends.** An enemy wizard takes a place in the party that nobody plays, so there are as many as there are free ones. If a friend joins at his, he goes on from another. With four players a cult priest stands in for him.

**Trade-offs.**
- A duel has no crowd to sweep, so it is long for who doesn't aim well.
- His health bar is red and always shows, since otherwise only his black robe tells him from a friend. A hat or staff with an outline of its own would do it better.
- His glass and his turrets look like a friend's: nothing says whose they are.
- In the duels you can run round him and lose next to nothing (0.06 health bars in 10 s). The duel is about hitting him, and the goblins are what makes standing room scarce.

**Rejected.**
- *A caster with a list of spells and cooldowns,* as the shamans are. Nothing you do to his runes or his Concentration would matter, and every spell of his would have to be built twice.
- *As strong as you.* He would have no weakness to find, and beams from three sides leave nowhere to go.
- *Showing his Concentration as a bar.* One more thing to read over a small body; his ward and his glass going out say it.
