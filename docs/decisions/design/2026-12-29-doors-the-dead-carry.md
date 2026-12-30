---
status: proposed
date: 2026-12-29
topic: World, map and story
---
# The dead carry doors, and the king walks inside a ring of them

How doors work in "The oath", and the first of the three rounds against King Sverre, in a test room (`#oath`). Exact numbers: `DOORS` (`doors.ts`), `OATH` (`oath-king.ts`), `SWORD` and `HANDS` (`oath-sword.ts`), all in `game/packages/sim/src`.

**What the user asked for**, on seeing the first version, a tight square of doors with the king standing still in its middle:
- "It looks a bit goofy. I'm guessing some graphics are placeholders? How is he fighting back? Would it make more sense if the skeletons with the doors formed a slightly wider circle?"
- "We also need to think about what happens if you teleport inside. I suggest that should be pretty dangerous because you'd be right next to him and the skeletons"
- "Maybe he shoots at you, or casts some magic?"

**Decision, to try: the doors.**
- **A door is wood, and every element has an answer to it.** Fire from any side lights it; it burns to ash, lights the next one, and burns whoever it is pushed against. Earth knocks it flat for a while, on top of whoever holds it, who stands bare meanwhile. Water puts it out and soaks it, and a soaked door doesn't catch, but lets Lightning through into whoever holds it and on to the soaked doors beside it, and freezes from Cold: then it has to be dragged, and a rock or Ice breaks it for good. All other magic stops at the wood.
- **A cast wall stops the formation** for 2.5 s; then it is heaved over.
- **Each door has a fork beside it**, for whoever comes close before it. It stands upright until then, and is drawn back for 0.8 s before it thrusts.
- **The row on the bridge** is five doors wide. It can be burnt, knocked flat, or waded round: with a wizard at its back it breaks up and they fight with what they have.

**The ring.**
- **Doors by party:** 6, 7, 8 and 9 for one to four wizards, on a circle of 4.4 to 5.3 u, with gaps a wizard fits through. Four doors on so wide a circle looked like nothing.
- **It walks straight for the way out and turns slowly**, so that the gaps come round. What finds a gap hurts him a little.
- **With half its doors gone it breaks** for 8 s, and he can be hurt in full: he reels for the first second and a half and comes for them after that; then new doors come running from the barrow and close round him wherever he has got to, and round whoever is still beside him. A door lying flat still counts as there. The round takes a third of his health and no more.
- **Yrsa and one to five knights shove it back** at the way out. Each shove costs one of them their breath, Yrsa last. With nobody left to shove he walks out, and the round starts over: new doors, and his wounds stay. Breaking the ring gives them their breath back.
- **Everybody away, or everybody down, starts the round over** too. Whoever is out is back on their feet when the king comes and when the round starts over.
- **The horn ends the round**: everything stands still while he says his line and she answers. In a match that has seen it, they say it in the midst of play.

**How he fights**, one thing at a time, by where the wizards are:
| Where | What he does | What saves you |
|---|---|---|
| Close outside | Brings his sword down over the doors | He no longer turns with you in the last 0.3 s |
| Inside the ring | Drops everything and swings wide round him, the first blow about a second after you land; all forks point inwards | One quick spell and out |
| Everybody far off | A short blast on his horn; the chalk cracks under each of you, and a second later hands come up and hold on | Moving on, a blink, or Sigil and Earth on yourself |
| His ring is broken | Comes for the nearest with two cuts and a heavier third, out to the hollow's very rim, and is back when the new doors close | Distance: he is slower than you |

- **From inside, spells hurt him without a door broken**: more than through a gap, less than when the ring is broken. Meanwhile the forks threaten nobody outside, so a friend has free hits on the doors.
- **Whoever falls inside is left behind** as the ring walks on, and can be reached there.
- **The ground tells of every blow** in the chalk's own colours, scuffed and cracked, with no coloured circles.

**Why.** The story's risk was that a formation walking about would catch on things. It doesn't: in 50 random runs of 45 s, with walls thrown in its way and wizards put inside it, it never stood for more than 2.5 s, which is a wall being heaved over, and nobody was ever stuck in him, in a door or in the ring.

**Measured with scripted wizards** (`game/tools/oath-ways.probe.ts`, eight seeds). The middle time to win the round alone: 42 s with Fire, 35 s with Earth, 66 s with Water and Lightning, 63 s with Water, Cold and a rock, and 49 s with a mix. So no answer takes much more than one and a half times as long as Fire. Alone, to blink in, cast once and leave doesn't pay (56 s against 49 s), as every blink is time not spent on the doors. For two it did, 39 s against 47 s, for more health (measured before he reeled when his ring broke). Who lives inside loses the round over and over (eight times in two minutes; as his wounds stay, it does wear him down in the end), and who stands still far off loses it without hurting him.

**What it costs.** Four things to read about one enemy. They never overlap, and where you stand decides which it is. The hands barely hurt a party that keeps moving; they are there so that nobody stands still.

**Rejected.**
- The tight square that turned its forks a quarter at a time: he was a passenger in it, and nobody could be inside.
- A door knocked flat counts as gone: Earth alone broke the formation at once and the round was over in 24 s.
- He reaches the way out and the round is simply lost: Yrsa's shove is the story's own answer, and it shows what the knights a party has won are worth.

**Their bodies.** The king and Yrsa have models of their own, and each blow's clip lands on the second the fight has it land ([how they are made](../code/2026-12-29-the-oaths-bodies-are-posed-by-script.md)). Which clip plays when is in `game/packages/client/src/view3d/oath-people.ts`.

**What comes after:** [round 2, his army](2026-12-29-the-army-marches.md), and [round 3, his door](2026-12-29-nobody-comes-out.md). **Not built:** the rest of the story.
