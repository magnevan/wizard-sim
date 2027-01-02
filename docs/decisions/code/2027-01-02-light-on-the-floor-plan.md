---
status: accepted
date: 2027-01-02
topic: 3D view
source: "project thread, 2027-01-02: the user asked whether radiance cascades would suit the game, and then for a room to try two ways of lighting in"
---
# Light indoors on the floor plan, two ways side by side (on trial)

**Decision.** The barrow can be lit in two ways on trial, chosen by `?indoorlight=` or by the buttons of its room to try the light in (`?at=light`). Both draw the light of the lamps on the floor plan, seen from above, with radiance cascades (`view3d/floor-light.ts`): walls and shut doors stop it, and lit walls throw a little back. Every lit material reads the result once, through the lamp map that night already has. `lamps` works it out only when a lamp or a door changes, or a room comes out of the dark, and spells light with their point lights, through walls too. `cascades` works it out each frame, with the spells, the wizards' own light and anything that moves in it, and there bodies throw shadows too, the first 24 of them. The barrow's fights keep the light they had until the user has chosen; the other way goes then.

**Why on the floor plan.** The game is seen from above and its places indoors have one floor, so light in two dimensions is enough, and the number of lights costs nothing. Cascades in three dimensions, or on the screen alone, cost far more or lose what stands out of view.

**What it costs.** On the laptop (Radeon 780M, 1920x1200) `cascades` took about 2.5 ms more a frame, 1.1 to 3.8 over four loads, on a frame of 6 to 7 ms; `lamps` nothing that could be measured. A place of four times the floor took 22 to 32 ms, which is why only what is in view is worked out now (below). In stills the two look nearly the same. They differ where something moves behind a wall or a pillar.

**Only what is in view.** Each pass works out the spots under the screen alone, and lamps, walls and bodies count for 12.8 u round it, where a lamp fades out over the last 4 u, so that none goes out at once as the view moves. The spots stay where they are on the floor (the box moves by whole spots of the last pass), or the light would crawl. `scripts/floor-light-cost.mjs` times it, and compares it spot by spot with all of the floor worked out: nowhere more than 0.12% apart on the laptop's card (the software renderer alone had a few spots at the rim of a flame by up to 30%). Two runs there on 2027-01-02, ms for the light alone: all of the barrow 2.3 and 2.2, what is in view 1.55 and 1.5, every other time 0.7; with 32 lamps and 24 enemies 1.7; on a screen of 21:9 1.6; a place of four times the floor 14.5 and 15.2, and 1.6 and 1.8 of it in view. While the game runs at the screen's own pace the card's clock says 3.3 ms for the same work, twice as long, most likely since it slows down when it has time to spare. It can also do half of the passes in one frame and half in the next (a button in the room).

**The whole picture in a fight.** `scripts/indoor-light-cost.mjs` times all of a picture in the guard post, two runs on the laptop at 1920x1200 on 2027-01-02, in ms. Before the fight `lamps` took 5.7 and 6.0, `cascades` 7.3 and 7.7. Spraying fire among a dozen enemies it was 8.3 and 8.3 against 10.2 and 9.8, and with eight lamps more 8.6 and 7.8 against 11.0 and 10.3. So `cascades` costs 1.5 to 2.4 ms there and stays well under the 16.7 of 60 pictures a second; at half the work it costs 0.5 to 1.1.

**The other lights.** The mood has a faint blue light from above, which stands for no lamp and throws shadows through walls, so that pale enemies stand out from the floor, and an even light everywhere. Both hide what the lamps do, and the user asked where those shadows came from: the room has a slider for each light.

**In the room to try it.** Both ways use one mood (`lamplit`) with the same lights in the scene, so that going from one to the other compiles no material and can be judged at once. The cost of a light each wizard carries is therefore in both, though `cascades` doesn't need it. The time the room shows is the card's for the light alone. What is chosen with its buttons holds only there.

**Left out.** A third button for the barrow's light as it was: turning the lamp map on and off compiles every material again, seconds on a slow card. `#barrow?at=hall` shows it.
