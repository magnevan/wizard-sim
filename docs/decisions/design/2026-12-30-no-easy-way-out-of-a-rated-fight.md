---
status: accepted
date: 2026-12-30
topic: Balance and tuning
---
# In some rated fights a Blink doesn't get out, or there is little time to prepare

**Decision.** The fights to rate get two new ways to begin, each in fights of their own:
- Lanes between hedges of thorns. A Blink stops at them, as at the [ring of thorns](2026-12-27-a-ring-that-closes.md) on the roads, and Fire burns a way through. What is burnt stays open for that fight.
- Enemies who are on their way from the edge of the screen when the fight begins: time for a ward and a spell, not for a rune to arm.

The older lanes between rocks stay as they are, because they have ratings.

**Why.** The user asked of a lane between rocks: "am I allowed to just teleport out? That feels too easy" (chat, 2026-12-29). In the lane open at both ends they did, in the moment it began, and rated it 2 where the guess was 5. Of eight enemies who stood waiting they wrote: "I get to plan an opener, and I get to have them sit there while an arcane rune arms. Here I trivialized it because I set of a big arcane rune at the start, but in a normal fight I probably can't do that" (rating, 2026-12-30). In the nine fights they rated they prepared 13 to 181 s, which the scripts behind the guesses never do.

**Why thorns.** They already mean this in the game. A rock that stops a Blink would look like one that doesn't.

**What it costs.** A player who has never met the thorns learns by trying that a Blink stops there.

**Rejected.**
- Changing the fights that have ratings: the ratings would no longer belong to them.
- A countdown while the enemies stand still: tried before, and it "sounds a little artificial compared to the game".
- Making every fight begin in a hurry: on the roads you do walk up to most of them, and the user wants an allowance for that.

**Open.** Whether camps on the roads should also give less time for an opening. The coordinator chose to build these while the user was away from the question; the user has not picked them.

**Record.** `game/packages/sim/src/challenges/thorns-1.ts`; `thorns` in `challenge.ts`.
