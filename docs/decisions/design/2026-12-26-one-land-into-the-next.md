---
status: accepted
date: 2026-12-26
topic: World, map and story
---
# You walk out of one land into the next

**Decision.** Roads lead out of every wide land. When the whole party stands at the end of one, with no enemy near and no night on, the screen goes dark for 2.5 s and they come into another land nobody has walked. Health, runes, the pack, the hour and what their camps gave them go along. The camp itself, the coins they left lying and everybody they met stay behind: there is no way back.

**Why.** The user: "I want to be able to transition between maps ideally too. I'm not sure one of these maps is big enough to need to rest" (2026-12-26). A day should be several lands long, so tiredness and camps get to matter.

**Why everybody has to be there.** A friend pulled out of a fight by somebody else's walk would be worse than a wait. The screen says what they wait for in one line, only when somebody stands there. Walking back within the 2.5 s calls it off.

**How.** `sim/src/onward.ts`: the generator marks the ways out (`onward-<n>`), the mode's `leaveTo` asks for any wide land, and what goes along is `PartyState.road`, lists of whole numbers that the host sends in the start message, checked and capped on arrival. The next land is fetched as the party comes within 90 u of a way out. Rejected: one bigger room, which costs load time and frame rate on the user's laptop with every land added; and lands stitched together as you walk, which the sim's fixed room can't do yet.
