---
status: accepted
date: 2026-12-31
topic: Enemies
fights: [brute]
fights-line: The gang's chief throws hams oftener, is joined from two sides, and charges once he is on foot
---
# The gang's chief has to be fought: the gang comes back for him, and on foot he runs at you

**Decision.** [The chief in his chair](2026-12-29-the-chief-in-his-chair.md) keeps his rules, and four things change:

1. **Those who pick him up come from two sides**, two and two, so that one beam doesn't have them all.
2. **With no leader left to be carried off to, what is left of the gang comes to him** as he is lifted, again from two sides: three goblins and two archers after his first fall; two goblins, two archers, a grabber and a shield after his second. "There you are! Where have you all BEEN? Get them!"
3. **On foot he is dangerous and short.** The wreck of the chair takes it out of him: he fights on with a third of his health at most. And he no longer only walks after you: from a few steps off he stops, runs at you, throws up both fists and brings them down. The strip he will run shows on the ground first, as for others who charge.
4. **The hams** come a little oftener and are aimed a little further ahead of you.

After [the barn](2026-12-29-the-barn-with-no-silver.md) the camp is still half empty, but whoever has come there because the party has it easy is there.

**Why.** The user played it and said: "It was kind of funny, but the match felt very easy. I just took down all the goblins with a beam and then he was slow and easy to just wear down" (chat, 2026-12-31). The scripted wizard at the user's level (`tools/wizard/stories.mjs`) showed how: with the three leaders and the barn behind it, it lost 0.22 health bars in the whole last fight, and 0.08 of them to him. When nobody was left to lift him he got to his feet at his first fall, with half to nine tenths of his health, and had no way to reach anybody who walked backwards.

| Last fight, `player`, health bars lost / seconds | before | now |
| --- | --- | --- |
| leaders and barn beaten | 0.22 / 54 | 0.52 / 70 (20 tries) |
| the same, grown after easy fights | not measured | 0.52 / 75 (20 tries) |
| straight to him, all three leaders still standing (14 tries) | 1.04 / 150, fell 3 times | 1.04 / 166, fell 4 times |
| of that, on foot | 0.15 / 34 | 0.14 / 15 |

So whoever goes straight for him has as hard a chase as before, with the long last walk cut in half.

In the user's rated fights fun went up with the health lost, up to about a bar, and not with length. So he hits back sooner instead of lasting longer.

**Rejected.** More health for him: it would stretch the part that was dull. No health lost to the wreck: a party that beats everybody first would again have him whole, on foot, for a minute.

**What it costs.** More archers, which the user finds the hardest enemy there is. A party that chose to weaken the camp first still has a real last fight. The barn keeps its worth: the camp is half as full.

**Found on the way.** He is the first who both slams and charges, and the shockwave of his last slam rolled again at the end of a charge, with no warning. It no longer does (`enemies.ts`). He also sinks a little before he runs, but it hardly shows at the game camera; the strip on the ground is the warning.

**Record.** `CHAIR` in `game/packages/sim/src/chair.ts` (`comes`, `winded`, `every`, `ahead`), `charge` of `chief` in `archetypes.ts`, `THINNED` in `trip.ts`. Tests: `chair.test.ts`, `barn.test.ts`.
