---
status: accepted
date: 2026-12-23
topic: The opening and the battery
---
# The lighthouse's rock, the broken causeway and the way over

**Context.** The harbor has two wells running wild from the start: the icehouse's Cold and, on a rock in the sea, the lighthouse's Lightning. The user agreed to the story and the pictures ("Yes, build toward these", 2026-12-23). Of the pictures before those they had said that the path you freeze should read as a broken path, that the ground out of the lightning's reach should differ subtly instead of by a line, and that the lighthouse belongs on stone. This is the ground, the way over and what is seen from the quay. What the lightning and the waves do to you there is in [its own record](2026-12-23-wet-it-throws-you.md). The choices below are the builder's within that picture; the user can turn any of them round after playing.

**Decision.**
- **A causeway the storm has broken.** Ragged ends, rubble tipped into the water, torn railings, and three pier stumps in the 20 u between them. The stumps are awash and nobody can stand on them. Your own ice passes them on either side.
- **Dark wet rock, then pale dry rock.** The causeway comes ashore on a low saddle the waves run over. A few steps lead up to a dry rise with the keeper's hut, the lighthouse and about 9 u of ground before its arch. The bolts come down on the dark rock and in the sea, never on the pale rock and never on the icehouse's ice. Your own ice laid against the dark rock counts as part of it.
- **At least 25 u of open water between the ice and the rock**, so that nobody gets there before they have Cold. No cast is blocked for it.
- **Both troubles in one picture, once.** As the first wizard is most of the way down the stair, the view pulls out to 90 u, holds for about 2 s and comes back. Nobody loses control and nothing wakes meanwhile. Only screens whose wizard is near follow it, easing in or out when somebody walks into its reach or out of it, and it never comes twice.
- **At the causeway's end the view leans 11 u west**, so that the far end is in the picture, but only once the icehouse is calm and you have Cold. Before that it would bring the rock within a teleport's reach.
- **Teleporting over is a fair way across** once you have Cold.
- **The water puts you back where you went in**, in the grey room `#ice` too, or at the nearest edge if your own ice went from under you; the rock counts as an edge once the icehouse is calm. A teleport that falls short gains nothing. Until the icehouse is calm it never puts anybody on the rock, so whoever got there by some odd way walks into the water and comes out at the quay.
- **Your own ice lasts 10 s with nobody by it**, up from 4 s here, so that a friend who lags isn't cut off. Cold refills by 0.5 runes/s more anywhere at the harbor, as in the grey room, so also in the fight in the water.
- **An ordinary road instead of a rockslide.** The cliff road starts beside the icehouse with its foot shut: by thick ice at first, since 2026-12-25 by [snowy rocks](2026-12-25-rocks-on-the-haul-road.md) that nothing cast at them moves. `freeRoad` in `harbor.ts` clears it, for the last fight at the harbor to call.

**Measured** with test wizards. Over the 20 u gap, seconds until everybody is on the rock:

| Cold cast as | Alone | Two, close | Four, close | Four, the last 13 u behind |
|---|---|---|---|---|
| Place | 13.6 | 15.7 | 17.7 | 16.9 |
| Ring | 5.8 | 8.0 | 11.2 | 8.4 |
| Spray | 7.4 | 7.8 | 8.5 | 9.8 |

Nobody fell in. Before Cold, a teleport as far as a 16:9 screen lets you aim falls short from the quay, the causeway's end and every part of the ice's edge tried, also with a friend's shield standing in the gap. There is one Shield rune to spend by then, so nobody jumps twice. From the causeway's end it falls about 1 to 4 u short, so a much wider screen reaches.

The [fight on the quay](2026-12-23-the-frozen-bay.md) costs the same on the way up as before the ice's edge moved (one to four wizards, health each run of the same script on both maps: 5, 12, 14 and 34 freezing, 50, 65, 95 and 100 running). The fight in the water is as hard for one, two and four (within about a tenth) and came out harder for three in the one run made (232 against 130).

**Trade-offs.** The rocks on the road, the source (a crystal, since 2026-12-25 [a ball of storm between two coils](2026-12-25-five-sources-in-motion.md)) and the bolts are drawn by the game, not the map, so that they can go and flash. The view of both troubles takes 4.2 s of a wide picture in which wizards are small.

**Still open.** Sounds for any of it. The opening ends on the dry rise for now.
