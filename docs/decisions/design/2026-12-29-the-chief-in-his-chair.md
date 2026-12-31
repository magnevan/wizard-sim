---
status: accepted
date: 2026-12-29
topic: Enemies
---
# The gang's chief never walks: he is carried in an armchair, and falls out of it

**Decision.** On [the gang's land](2026-12-29-the-gang.md) the camp's chief sits in the best armchair from the inn, carried by four small goblins.

1. **Up there nothing reaches him.** What would have hurt him hurts whoever carries him nearest to you, and he throws hams that land where you are going. The way in is his carriers. Two hold the chair up; others run in to take an empty corner.
2. **With fewer than two it tips over.** He lies kicking beside it for some seven seconds, and that is when he can be hurt, but only by about a third each time. Then goblins haul him back up.
3. **He has himself carried off** to the nearest of the three leaders (The Big One, Bees, Pots) who still stands, and fights again there. The map marks where he went. What he has lost stays lost. A leader who is already beaten can't take him in, so a party that beat all three first has him in the camp for good.
4. **After the third fall the chair is in pieces** and he fights on foot, like a slow brute. He does the same if nobody is left to pick him up. At the last of his health he sits down in the road and sulks. Nobody can strike him then, the goblins round him and those still at the camp run, and the land's story is over. Whoever stands beside him afterwards is told a thing or two.

**Since 2026-12-31** he is joined from two sides and charges on foot: [the chief is worth fighting](2026-12-31-the-chief-is-worth-fighting.md).

**In the hands.** One wizard keeps the camp off while another picks off carriers, or a burst takes several at once; then everybody drops what they do and runs at the chief. The warning for a ham is a faint shade on the ground, as the user asked for enemy marks to be ("a very subtle effect", chat, 2026-12-26).

**Two moments where everybody [stands still for him](2026-12-29-the-fight-stands-still.md).** The first time his carriers are gone the chair stays where it was, in the air, while they drop to the ground under it. He sits in it, looks to one side, to the other, a pole drops, and "Lads?" Then he falls with it, seen close up, and the time to hurt him begins as he lies there. And at the end, with the whole village come (to wherever he sits down, also when no leader is left and he was beaten on foot), he gets to his feet, looks round at them, and one after another they bring their pitchforks down, then all at once. Both are jokes at his cost, as he is never in real danger. His other falls aren't stopped: the joke is told once.

**Why.** The user approved the story it is part of ("That sounds ok", chat, 2026-12-28) and its five paintings the day after. The numbers and the words are ours. It is the funny one of the stories, so its boss is lazy, vain and never in real danger.

**What it costs.** A chase is a longer end to a land than one fight: three falls take a scripted wizard about two minutes, plus the walks between. His stop's own fight can still be going while he is carried off, and it stays.

**Rejected.**
- Damage that reaches him in the chair, at a lower rate: then the best play is to ignore the carriers and shoot him, and the chair is only decoration.
- Letting him lie until he is dead: one good burst would end the chase before it began.
- He falls to whichever side he was hit from: half the time the chair hid him from the camera, just when players must see him. The chair swings round as it falls, so he always lands on the near side.

**Record.** `game/packages/sim/src/chair.ts` (`CHAIR` has the numbers), its drawing in `game/packages/client/src/view3d/chair.ts`. Test: `chair.test.ts`.
