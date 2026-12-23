---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# The shield fight runs from one file, in its grey room and in the opening

**Context.** [The fight](../design/2026-12-23-shield-fight-in-the-opening.md) was written for a room of its own: places in room coordinates, walls in fixed slots, and a restart that cleared the whole world.

**Decision.** Every place in `FLAME` is counted from the site's origin (`flameSite`), which the opening's map gives by three markers: `glass-halt`, `dark-pylon` and `glass-end`. `withFlame(mode)` lays the fight over the opening's own rules, as the other stops do. It lies dormant until the battery's glass is back and a wizard comes near.

- **Its own things only.** A restart, the end and the falls touch the bodies it tagged and the ground near its line, never the sergeant, the hurt or the battery's glass. Its two stretches of glass take free wall slots and remember them.
- **One owner of falls.** While it is fought (`flameFought`), the battery's rule for the downed stands aside. With everybody back over the bridge the battery has them again.
- **The archers loose from the moment Shield is out**, not from when the wall stops: a wizard who ran ahead of the glass reached the cart before the first volley.
- **The soldier minds only goblins within 3 u of the line.** Chasing further, they were shut outside the wall. At 1.8 u four scripted wizards took nearly twice as long at the fire.
- **The quiet moment** is the glass's clock standing still (`resting`), so nothing else has to know.
- **The view's lead** (`flame-lead.ts`) is drawn only. Party and cart stand 42 u apart and the picture is about 35 u wide there, so leaning alone could not show both: it pulls out to 1.32 times.
- **The cart** is one Meshy model (`content/assets/ward/log-cart.glb`, 15,000 triangles), after the picture the user approved. Its fire is the burning body's gas (`fx/body-burn.ts`), as many bodies long, so the two share a program and nothing compiles mid-fight.
- **Goblins stamp on top of the logs, and the soldier fights beside them**: drawn only (`flameBodyFx`). In the sim both stand on the ground in the cart's middle.
- **The log road is two worn paths** (`ground.wear`), not a floor of its own: a dirt floor drew a broad band with ruled edges.

**Rejected.** A copy of the fight for the opening: every number would have to be tuned twice.
