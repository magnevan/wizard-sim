---
status: accepted
date: 2026-12-24
topic: The opening and the battery
---
# The hanging ring is the cause, and the court keeps saying so

**Context.** In [the cold playtest](../../explorations/2026-12-24-cold-playtest-court.md) a player beat every goblin in the armillary's court in 89 s, then spent 264 s looking for what was left and gave up. The one hint, the sergeant's shove at the ring, had come in the first seconds. Two players had also beaten the wide portal's casters early, and then the last fight never came.

**Decision.** While the ring hangs, the court shows again and again that the ring is behind all of it. No marker, and no words but the sergeant's.

- **A portal without a caster doesn't stay empty.** After 12 s of peace a new shaman climbs out of one and hauls it open again, with two goblins. Only one portal at a time gets one, and the other's turn comes when he is beaten. Winning gives you air to look about in, and never settles it.
- **The sergeant works at the ring.** About every 6 s she sets her shoulder to it: it grinds up a hand's breadth, she holds it, and it slips back. A goblin that goes for her is shoved on to its back; it has had enough of her then, and goes for the wizards. She doesn't kill while the ring hangs.
- **She calls for help once:** "I can't shift it! Hit it with something heavy!" The second time it slips back on her, and only to a wizard who has her in the picture. Never once the ring is on its way home. The user approved the line on 2026-12-24.
- **The ring gives a clear no.** Whatever hits it that isn't Earth, a wall of glass too, makes it shiver without lifting; dark dust drops off it and its violet light goes out for a moment. Earth counts generously: any blast or stone within 4 u of its low end. A wall of rock counts as it comes up, and not again as it crumbles or breaks: goblins breaking your wall mustn't mend the ring.
- **The last fight always comes.** If the wide portal has nobody at it when Arcane has landed, two casters step out and haul it.
- **A portal without a caster is a door left ajar.** The camp still shows in it, clearer than before, the cloth hangs half closed, and now and then a goblin's clawed hand feels round the edge and tugs. It used to go dark and read as a crystal.

**Why.** "What is left to do?" has to be answered by the place itself, at the moment somebody asks it. New casters alone would be a fight without end; the sergeant alone would be a woman pushing at a ring in a quiet court. Together they say that the trouble comes back until the ring goes home.

**Measured.** Scripted wizards who never think of Earth, two minutes in the court from the end of the first sight. She works at the ring every 6 to 7 s however many goblins there are (before: once in all). At most 6 of theirs are out at once for one wizard, 8 for two and 11 for four, casters and all, as before. Four who beat the casters first have the court to themselves for a sixth of the time, up to 12 s on end; they lose 139 health a minute each, against 61 when the court went still for good. For the lone one, and for those who only swing the staff, the damage is about what it was. If whoever comes is beaten within 9 s, the court is empty for 46% of the time for one wizard, 38% for two and 30% for four. Whichever casters fall, before the ring goes home or after, the last fight comes (28 orders, in `court-waits.test.ts`).

**Trade-offs.** A party that is slow to think of Earth fights for longer. Beating a caster while the ring hangs is worth less than it looks, which is the point, and could feel like cheating if the twelve seconds were shorter. The line says "something heavy", which nearly names Earth, where the first version gave no words at all.

**Rejected.** An arrow or a glow on the ring: it says where, not why. Her shoving at the ring only when the court is quiet: in a busy court nobody would ever see it. A portal that closes when its caster dies: then Arcane has nothing to do.

**State.** Played from `?at=court`; numbers in `sim/src/court-ring.ts` (`LOOSE.works`, `LOOSE.hears`) and `sim/src/court-fight.ts` (`LAST.back`, `LAST.slips`). Still without sound: her grinding at the ring, its dull no, the hand at the edge ([#767](https://github.com/magnevan/wizard-sim/issues/767)).

**Record.** [The ring](2026-12-24-the-ring-off-its-track.md), [the last fight](2026-12-24-the-last-fight.md), [the opening thread](../../threads/opening.md).
