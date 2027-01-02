---
status: proposed
date: 2027-01-02
topic: Enemies
fights: [shade]
fights-line: A hurt shade slips away as smoke once and comes back on another side
---
# Hurt shades slip away, and followers slither

**Decision.** After the first recordings and stills of [the three shades](2027-01-02-shades-turn-running-against-you.md) the user asked for five things, which are in now.

- **Slipping away.** At 45 % of its health any shade comes apart, once: it flees for a second as smoke, is gone for three, and stands again 7.5 u from you, where you are walking to. It has the health it left with. Numbers: `SHADE.slips` in `game/packages/sim/src/shades.ts`.
- **What stops it:** a blow big enough to end it, ice or a stun, and lamplight.
- **Followers slither.** No figure that walks: a long low body of smoke lies along the way it came and winds as it goes, its head up in front, and it rears back and darts to strike. The other two glide, with hanging arms, until they strike.
- **Smaller eyes, set closer.** From the side, and from a little behind, only the near one shows, with no slant; two slanted ones over each other looked cross-eyed.
- **It is night** wherever they are fought: on the road the night has fallen before the dark town, and a fight to rate can say it is by night (`Challenge.night`), which the recordings show too.

**Why.** The user: "I think maybe some mechanics where shades dematerialize and run away as they lose health, then come back later could make sense"; the followers "look a bit too goofy with their walk animation. It should be more of a subtle creepy slithering thing"; "Eyes are probably too large on the shades, they look a little cross eyed in some angles too"; "I'd expect we only fight these in the night" (2027-01-02).

**What it came to** (the scripted wizard at the user's level, 2027-01-02): alone the three kinds are won 8, 7 and 8 of 8, as before; the three together 3 of 8 where it was 6. The dark town: 14 of 16.

**Trade-offs.** A fight lasts longer by every shade that gets away, so it happens once each and nothing heals. Who comes back stands where you were running to, which asks you to look ahead.

**Rejected.** *Healing while it is gone*: every half-finished shade would be wasted work. *Gone for good at low health, as a fleeing goblin*: nobody would feel they had beaten it. *Untouchable as it flees*: a good shot after it should count.
