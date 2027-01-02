---
status: accepted
date: 2027-01-01
topic: Rooms, Survive, death
---
# A lobby you stand in, with doors to the fights and a book for the rest

**Decision.** The fights to rate get a place to come from (`#lobby`, "The hall of doors"): an indoor hall where friends walk about, try spells on straw dummies and go to a fight by walking through its door.

- **The book** in the middle lists every fight. Whoever reads it turns the **great door** behind it to the fight they pick, for everybody.
- **Six small doors** hold fights picked for you: alone the next play session; with friends six that were made for two.
- **A door opens when everybody stands on its step** for 1.5 s. Somebody who has sent nothing for 10 s, as a friend who dropped out, is not waited for. Lamps on the step and the prompt say how many are there, so nobody is pulled into a fight while trying something on a dummy.
- **Its sign says how the fight begins**: they wait until you walk up, they are coming, or how long you have to get ready.
- The way back is the button "To the hall of doors" in a fight and after a rating. Since 2027-01-02 the hall is [the only way to the fights](2027-01-02-the-hall-replaces-the-list-of-fights.md).

**Why.** The user (chat, 2027-01-01): "For co-op especially it would be fun to have some sort of physical lobby you stood in. Where you could test spells on some dummies." ... "I imagine you walk through doors or portals to get to your challenges". On three layouts: "the cross between the door yards and the long cellar. We may need some sort of menu somewhere, because we might have a lot more challenges than we can practically have doors." On the painted layout: "The book seems fine. And this design is about right. Just make it a little larger overall, so there's more space to run around and some more space for target dummies. I kinda liked the more indoor feel" ... "we should just make a version and then iterate on it".

**Trade-off.** Walking to a door is slower than a list, and the camera only sees walls that look south, so all doors stand on one wall and the number of doors is small.

**What shapes the room.** The camera shows about 19 u up the screen and 10 down. So the start is beside the book, from where the great door and its neighbours are in view, and the near wall is low. The view stops at the walls, so that no more than a strip of what lies outside is ever seen.

**What it's built of.** The first version was drawn in plain boxes and flat pictures, and the user wrote after playing it (chat, 2027-01-01): "Lots of visual issues. Can you identify and resolve them?" Since then the hall is laid in the same stone, timber and slate as the game's buildings (`world/building`), with an arch over each bay, cut roof beams along the side walls so that it reads as indoors, the eight runes' banners on the piers, and a lamp wherever light lies on the floor. Each small door wears a frame built as they build where it leads. The floor is the opening's: the graduates' star as a roundel cut into the kit's paving, whose stones run in rings round it, and an inlaid walk past the book to the great door, because the user (chat, 2027-01-01) "was kind of hoping the floor would be more like the start of the opening where the floor glyph seamlessly mixes into the rest of the floor"; a star painted over plain flags was the version before. Its walls are their own (`lobby-hall.ts`), not the barrow's, which are laid cell by cell for rooms cut out of rock.

**Not in it yet.** Swapping items (the racks and chests are only dressing), and a door that the live game master turns. Seven places are painted for behind the doors; a door shows only one that suits its fight, so two fights alike can show the same place, the second mirrored.

**Rejected.** A stack of fights behind each door, turned at the door: the fights are too unevenly spread over places and enemies (49 of 76 stand at one place), so some doors would hold a handful and one most of them.
