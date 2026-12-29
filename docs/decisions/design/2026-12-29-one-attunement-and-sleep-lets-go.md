---
status: accepted
date: 2026-12-29
topic: Maps and content
---
# One attunement at a time, and in a party of three sleep lets go of your magic

**Decision.**
- What you attune to at a camp lasts until the next night. That night's own attunement takes its place, or nothing does if you spend the evening on something else. A night that is lost gives the old one back until you sleep again.
- In a party of three or more, (those who are playing; somebody away from their keys isn't counted), whoever falls asleep lets go of their wards, buffs, conjured things, turrets, glyphs and walls. Whoever keeps watch keeps theirs through the night, both what they wear and what they have put down. One or two sleep with all of it up.
- A lost night doesn't bring back what sleep let go of: before you try again you have all your runes to cast it anew.
- At dawn the night's magic is gone for everybody, as before.

The size of party is a setting, `camp.keeps` (Tune › Making camp): 2, and 4 to never let go.

**Why.** The user, 2026-12-28: "When you attune at a camp fire you shouldn't get to keep it after you rest again. 1 at a time", as you could otherwise rest again and again and grow without end. And of the magic: "I noticed that I could keep up buffs, turrets and glyphs even while resting during camp, which wasn't the original intention. But I'm wondering if we should keep that for 1-2 player games, and only drop it for 3+. Because its pretty harsh to have to keep watch in those games."

**The guard** *(Claude's, to be tried)*. With three, one of you can afford to stay up, so staying up has to be worth it: besides seeing them come, the guard is the one with a ward on and glyphs in the ground. A buff or ward that a friend put on the guard before sleeping stays on; what that friend had on the ground goes.

**Trade-offs.** A party of three without a guard, bells or snares now wakes with nothing at all, and glyphs round the beds no longer count as something set. Two friends and a third who joins play by another rule; the menu by the fire says so on the watch's line.

**Rejected.** Letting go in every party: alone, you would have to keep watch every night. An attunement that a guard keeps for having stayed up: one rule for everybody is easier to remember.

**Record.** It changes two lines of [a camp is placed by hand](2026-12-26-camp-by-hand.md) (an attunement added a rune with no most) and [a bell gives you time](2026-12-27-a-bell-gives-you-time.md) (what you wore as you fell asleep stayed on). `deepNight` and `nightLost` in `game/packages/sim/src/night-camp.ts`.
