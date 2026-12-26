---
status: proposed
date: 2026-12-26
topic: Maps and content
---
# A road through the wilds is dealt from its own trouble, so no two are the same

What waits on each road isn't told here, because Magne wants to be surprised. It is in the files named below.

**Decision.** `#trip` was one road with five fixed places. Now a road is made from a seed and a *story*, one thing that went wrong in that land, and the story says who is there and what they want. There are 23 kinds of place and six stories; five more rooms, `#trip2` to `#trip6`, each have a land and a story of their own.
- **Everybody has a reason to be where they are** and something they are doing until they notice you.
- **A fight changes while it goes on.** Besides the runner who fetches others ([goblins with jobs](2026-12-25-goblins-with-jobs.md)), some come once it has begun, some come again and again while somebody lives who calls them, and some set out only when they hear it. Which of these a place has is part of what makes it that place.
- **Some fights are on a slope**, with those above you shooting down.
- **There is a way round.** Each road has a track across its big bend, with a place of its own on it.
- **You may have friends there.** At some places soldiers fight beside you, or people come out when it is over.
- **The road is a country road**, after the art direction's painting: brown earth worn into the meadow with a soft edge, two wheel ruts and grass holding on between them, in an open meadow that lies in straw-coloured and olive patches, without the academy lawn's flowers and leaf shade; low steps in the land are grassy banks (`grCountry` in `kit-ground.ts`; only scenes with a rut marked `lawn` have it).

The menu and the checkpoints don't name what waits on the new roads.

Places and who is at them: `STOPS` in `game/packages/sim/src/trip-stops.ts`. Stories and which places belong to them: `tools/wilds/roads.mjs`. How each place is laid out: `tools/wilds/places.mjs`.

**Why.** Magne, 2026-12-25: "there's very clearly a small fixed number of set pieces that can appear so there isn't much wonder to discover"; after playing the first road, "everyone is kind of doing the same thing" and "no sense of waves or re-enforcements"; and that each land should start from one thing that went wrong. Breadth comes before depth, so each place is simple and there are many.

**Second round (2026-12-26).** Five more places and two more stories, on `#trip5` and `#trip6`: a road that goblins are leaving, and one where they do business with others. The new places add to the shapes of fights: some whose enemies have an enemy of their own, who comes after them; one you fight from inside a ring that is attacked from outside; and one where people are shut in behind a door. One place has a brute for a wizard alone. Test wizards who go alone don't beat it (Survive asks the same of one player), and it lies beside the road, so it can be passed by.

**Third round (2026-12-26).** Leaving the road should be worth it (Magne: not following the road "should be valid"), and until now the wood closed in 11 u beside it. Each road has two to four clearings, 28 u up the screen from it with a trodden path in, and one quiet thing to find in each: nobody to fight, no reward and no message. Rewards wait for how wizards grow. `FINDS` in `tools/wilds/places.mjs` holds them.

**Fourth round (2026-12-26).** The villages, the shadow town, the goblins' camps, the dig and the graves are built from the art director's own models (37 of them, made from paintings over the game's pictures), and none of the academy's houses, lamps and roofed wells stand on these roads any more. Village houses stand with their fronts to the road round a trodden square; south of the road they stand further off, because a roof hides as much ground behind it as it is high. The camps are walled with stolen doors on the side they are afraid of. Not in: the art director's stilt hut, bell house, skull and stone giant.

**Open.**
- The look. No region is settled. The tents, graves, houses, camp walls, lamps and the rest of the roads' own pieces (`tools/kit/fit_wilds.py`) are the art direction's first models for these roads (2026-12-26); the user hasn't judged them. Trees and field walls are still what the game already has.
- How strong the enemies should be for the wizard who comes: that waits for how wizards grow.
- Only test wizards have walked the new roads. They say that a road can be finished, not that it is fun.
