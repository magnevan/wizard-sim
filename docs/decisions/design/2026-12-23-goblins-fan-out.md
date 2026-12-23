---
status: accepted
date: 2026-12-23
topic: Enemies
---
# Goblins fan out round you, a few hang back; brutes shove through

**Context.** The user: "the straight line path finding can look a bit too artificial". After playing a trial of six ways to walk ([exploration](../../explorations/2026-12-23-enemy-movement.md)) they picked "Spread, then a few skulkers", and asked how it copes with goblins arriving and dying, with more goblins than fit round one wizard, and said of a brute: "you'd expect them to just shove goblins aside and not skulk around".

**Decision, built.**

- **Each goblin takes a place in a fan round its target,** 40° from its neighbours: three come from one side, nine from all round. It only bends the path; close up they come straight in. Each walks at its own pace (up to 12% either way) with a slight weave.
- **Nobody has a fixed place.** Places follow from who is there now. When one falls or one more comes, the others move over, on the way in and by a side step between two blows.
- **A brute walks straight at you and shoves goblins aside.** They give way, it doesn't. Two brutes still push each other.

- **Six go in at one wizard; the rest keep off.** The user: when too many are on one wizard to fit, "they don't just stand in line, but rather keep some distance or go to another target". They prowl 3 to 5 u off, walking a little and standing to watch, and step in when a place comes free. If a friend within reach has room, they go there instead. Only goblins wait, brutes never do ([how](../code/2026-12-23-room-for-six.md)).

- **Some skulk.** With three or more on you, up to a third of them at a time hang back: they circle you a few steps off for a few seconds, stand still a moment, then rush in. Everyone gets a turn, also between two blows, so one may bite, back off and come again. A lone goblin or a pair just comes, and nobody hangs back for longer than about 4 s, so you never have to hunt the last one down. Brutes never skulk ([how](../code/2026-12-23-skulking-by-the-clock.md)).

**Trade-offs.**

- One blast catches fewer: 59% of ten goblins stand within 2 u of the most crowded one, from 95%.
- Running in circles no longer shakes them off: 87% of ten reach a wizard on a wide ring within 20 s, where 75% never did.
- Stand still among ten and you take more: 48 blows in 20 s, from 40. Keep walking and you take fewer: 33, from 41.
- With room for six, standing still costs a little more again (53 blows) and walking less (24). A friend beside you gets the goblins you have no room for.
- Skulkers give some of that back: standing still among ten costs 45 blows, walking 22. More room opens round you as they come and go (123° while goblins fall and arrive, from 92°), and running in circles shakes off more of them again: 34% of ten never reach you within 20 s, from 13%.
- Brutes arrive sooner: behind ten goblins the first swing comes after 6 s, from 11 s.
- Survive is harder alone: a scripted wizard cleared 1.7 waves, from 2.4, over 40 runs with the fan and crowding; with skulkers it is back at 2.35 ([the code record](../code/2026-12-23-fan-round-the-target.md)).

**Rejected.** The other styles of the trial, for goblins: cutting you off (does less than the fan; it waits for a fast enemy), and uneven pace alone (barely shows).
