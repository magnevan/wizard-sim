---
status: proposed
date: 2026-12-30
topic: Runes and economy
fights: [runes]
fights-line: In a fight, runes come back behind a queued spell too
---
# Queued runes come back while you fight

**Decision.** In a fight, the runes in your queue come back before you cast them, so a prepared spell you hold no longer stops your regen. Outside a fight they stay away until the cast, as before. It waits for the user to have played it.

*You are fighting* for 5 seconds (`RUNES.fightFor`; Tune, "Runes") after you and an enemy last hit each other, also when armour, a guard, your own wall or your ward on a friend meets the blow. A turret's hits are its owner's. Healing a friend who is fighting counts, for as long as that friend is. Hitting yourself, a friend or a practice dummy doesn't.

**Why.** The user: "The thing I want to avoid is making optimal gameplay such that you run around with as many runes as possible queued for a double burst. But in combat I think I also don't want you to be punished for sticking to a few runes (at least in terms of regen, there are other downsides)." And: "Maybe the simple version would just be that in-combat, runes can regen behind a queued cast?"

**Claude's calls at the edges** (the user can change them after playing):
- *Not the game's "quiet".* That one (`quiet.ts`) ends when any enemy is within 30 u, wider than the screen, so you could stand by a camp that hasn't seen you, queue a burst, wait and open with two. With a hit as the test, a burst queued before the fight is the hit that starts it.
- *What came back doesn't follow you.* When the 5 seconds are over, runes above a full pool, queue included, are gone. So a burst can't be saved for the next camp, and a long pause in a fight costs what came back too.
- *No deeper spells.* You still can't queue more of an element than its pool holds, so a pool of one rune never makes a spell with two.
- *Each wizard for themselves.* A wizard who only stands by with a full queue while a friend fights gets nothing.

**What it does.** In eight of the user's rated fights (318 s of combat) a held spell stopped all regen for 43 s. The rule covers 32 s of that, at most 18 runes in all, where they got back about 135. The 16 % of combat in which every pool was full and nothing was queued stays as it is.

**Trade-offs.** In a long fight you can hold a burst until the pools are full behind it, and then let go two: up to five runes more than before. It takes eight seconds of regen for five runes, with an enemy hitting you or being hit at least every five. The rule can't be seen on the screen except by the pips that fill.

**Rejected.** Keeping what came back until the game calls it quiet: with the next camp near it never does, and you'd open there with two bursts. Half speed for queued runes everywhere: queuing before a fight would be the best use of it. A held spell that grows: the same. Runes that come back behind the queue whenever an enemy is near: see above.
