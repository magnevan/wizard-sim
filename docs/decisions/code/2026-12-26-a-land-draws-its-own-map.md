---
status: accepted
date: 2026-12-26
topic: Client and UI
---
# The map of a generated land is drawn in the game, from the land

**Context.** The user asked for a map (M) on the random roads, without fog of war while testing. M already showed a prepared picture for each built room (`tools/kit/map_image.py`). A dealt land has none: it is made at the publish and named by its seed.

**Decision.** `client/src/land-map.ts` draws the picture on a canvas when the map is first opened in a land, from what the game already holds: the sim's room (levels, rock, the `way-<n>` and `track-<n>` markers, or each `road-<r>-<n>` and `lane-<r>-<n>` where a wide land has several) and the compiled scene's trees, houses, fields, fences, water and bridges (floors of mat `deck` or `cobble`). What changes in play (the fights and how they stand, the merchant, the camp, the wizards) lies over it as page elements, read from the world each frame and never written to, so opening it can't part two players' worlds. A fight's name is the stop's own (`STOPS` in `trip-stops.ts`): a new stop is on the map with nothing added here.

**Why not a picture made with the land.** It would be one more file per land, make each publish longer, and leave the lands already dealt without one. Drawing takes about a tenth of a second (a little more on a land of 850 by 740 u), and the picture is kept until the map is opened in another room.

**Wide lands.** The whole land is shown at once, shrunk to the screen, with lines, trees and houses drawn up to 1.6 times larger the more it is shrunk (on a tall narrow land too) so that they still read. Names keep off the bridges and the forks, which is what you look for on it. No zoom: the names of 19 fights fit on the largest land so far.

**A click.** In the other rooms a click on the map restarts the room at that point. On a road that would throw away a walk of a quarter of an hour, so there it takes Shift.

**Later.** Fog of war covers the picture and leaves out the marks nobody has come near (`placesOn` is where they are listed).
