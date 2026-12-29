# The first land with a whole story, played by somebody who doesn't know it

2026-12-29. The user asked for agents to look deeper at the land stories, "particularly after they're implemented so that they can catch issues" (chat, 2026-12-28). Method: the `playtest` skill on `#landb116a559`, [the taken](../decisions/design/2026-12-28-the-taken.md), on the build with PR 1130. One fresh player, alone, nine runes, only pictures and real inputs: 220 moves, 10 min 45 s of game time. The project's notes were in their context, and they said they left them out.

![Eight stills, a to h, in the order they came](../reference/playtests/2026-12-29-the-taken.jpg)

**The story reaches the player, up to the rescue.** Hanna by her cart (a) gave them a reason: "Now I have a reason to go." They followed the trail over the goblin camp (b) to the sledge on the road (c), and at the stones put it together by themselves: "open graves, robbed bodies, brought here". Then it let go of the one person they cared about (1 and 2 below).

**The necromancer is the best thing in it.** The green threads read "like puppet strings", "clear without a word"; the violet pulse was understood within a few hits; and on his "Next page" (g): "Ha! He reads the dead off a book of names, like a bored clerk." They reached the second round and fell to the two knights (h), using the gaps between the stones as a doorway. "I'd try again at once."

## What went wrong, worst first

1. **One Esc and one click threw the whole journey away.** In a fight they pressed Esc to clear the queue just after a held spell had used it up. The menu opened, and the next click started Survive. Fixed: [no stray click ends a journey](../decisions/design/2026-12-29-no-stray-click-ends-a-journey.md).
2. **The rescue has no answer.** The goblins got away with the villager while the player lay on the ground. The map ticked the place off in green all the same, and at the stones a woman in the same red hood stood beside them (e) and said nothing. "A real letdown." Fixed: [they whisper to you](../decisions/design/2026-12-29-the-taken-whisper.md), and the map gives no tick. The second run showed that the hood was another prisoner's, drawn as the same person, while the one from the sledge looked like somebody else; that is put right too.
3. **Archers.** Four hit at once for 40 to 46. The user had the same complaint the same evening, and it is being changed. Big rocks as cover (d) turned that fight into "best fight yet".
4. **Going down alone is never explained.** [#1143](https://github.com/magnevan/wizard-sim/issues/1143)
5. **A dark rune means two things.** [#1144](https://github.com/magnevan/wizard-sim/issues/1144)
6. **Nobody notices a spell that just misses.** [#1145](https://github.com/magnevan/wizard-sim/issues/1145)
7. **A lamp post stops a whole beam.** [#1146](https://github.com/magnevan/wizard-sim/issues/1146)
8. **A signpost without words, at the fork where they wanted names.** [#1147](https://github.com/magnevan/wizard-sim/issues/1147)

Also said, and not filed: names on the map are hard to match to their marks, and they list every surprise ahead; the panel at the bottom hides enemies when you fight downward; a burst is a ring or a fan and they couldn't predict which (it is a ring when you point at yourself, which they guessed near the end). Running from the two knights for six seconds, more than 26 u from the necromancer, mends them, and nothing says so: "the knights' bars look nearly full again, oddly".

**Not to trust from this run.** The game stands still while the player thinks, so fights are easier to read and harder to flow in. Explosions that "hang in the air" and a cast that waits for a rune by a hair come at least partly from that. One player is one player.

## The other way round: the old stones first

A second fresh player began 30 u north of the stones and met the necromancer before Hanna: 134 moves, 3 min 51 s of game time, on the build with PR 1150. (A first try stopped after nine moves, when the machine ran out of memory.) The question was whether the story still holds when you meet its end first.

![Eight stills, a to h, in the order they came](../reference/playtests/2026-12-29-the-taken-stones-first.jpg)

**It holds.** They went for the necromancer because of the threads: "I guessed one person was holding them all" (a), and found him (b). They lost twice, came back with the F1 panel read, a ward and Haste, and won on the third go. Every line of his told them what came next (c, e, f). Afterwards Jory's "He asked my name and wrote it down" (h) landed without anything before it: "Oh, that's chilling: the living were next in the book." Of Hanna, whom they had never met: "I'd guess she's in the village and I should bring him news." So the end sends you back to the beginning.

**The whispers weren't heard.** They saw the prisoners from the gap in the stones, but fought on the other side of the ring and never came within 6 u before it was over. Nothing was lost by it, and Solvei's hint about the dead who shield him would have helped: his bar "still looked nearly full" after three hits, "which was disheartening".

### What went wrong, worst first

1. **Pressing Shield twice cancels it**, and they learned that by falling. [#1154](https://github.com/magnevan/wizard-sim/issues/1154)
2. **Going down is unexplained.** Both players, each in their own words. [#1143](https://github.com/magnevan/wizard-sim/issues/1143)
3. **You get up among those who felled you**, with 30 health. [#1155](https://github.com/magnevan/wizard-sim/issues/1155)
4. **Blink fails without a word** when it can't land. [#1153](https://github.com/magnevan/wizard-sim/issues/1153)
5. **His speech box covers his health bar** at the best moment. The pause between rounds, which is being built, puts his words below the picture.

Also said: three coins for him felt thin; being dropped into the fight in the first seconds was hard, which is only where this test began.

**What made it fun**, in their words: "Dodging the knights became a rhythm", from Haste and the red strips on the ground; the green threads; the book that burns with him, "a perfect ending picture" (g).
