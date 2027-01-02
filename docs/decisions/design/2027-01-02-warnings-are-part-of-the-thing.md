---
status: accepted
date: 2027-01-02
topic: Enemies
---
# What warns of a blow is part of the blow, not a sign on the ground

**Decision.** No rings, discs that fill up, dials or red. Each warning is something that would be there anyway:

- **A goblin with a keg** has a cord trailing from it that burns at its end, with sparks and smoke. Once he is near, the cord burns down into the keg and its light falls on the ground, out to about where the blast reaches.
- **A brute's fists** (and every slam) gather a soft shade where they will land, and grit hops there, higher the nearer they are.
- **A fire pot** throws its light ahead of it, weak until it is nearly down.
- **A charge** raises dust off the ground it will run over, with grit shaking loose further and further down the way, and the dust ahead of him stays while he runs. The grabber's dash does the same, narrower.
- **A volley of arrows** has its own shade, thicker as it falls, and the arrows are seen half a second before they land; so has the chief's ham.
- **The horn and the war drum** keep their waves over the ground and lose the dials.
- **The great crossbow** keeps a line, thin and pale, as nothing else says where it points.
- **The plain blow of a big one** (the dead knight, the sworn brothers, the great boar's tusks) has no wedge any more: his swing shows it. A long fork's thrust stirs the ground ahead of it, since it reaches farther than his body lets one guess.

At night a shade would be lost, so there it is raised dust, a little paler than the ground. Drawn in `game/packages/client/src/view3d/fx/warnings.ts` and `view3d/twists.ts`. No rule changed: where and when everything hits is as it was.

**Why.** Magne, 2027-01-02: "We should make the visual hints for the keg, fire goblins, the brutes and similar more subtle, it looks placeholder now. Maybe the keg ones should have a burning fuse? That's what magicka did". It carries on from [quiet warnings](2026-12-26-quiet-warnings.md), which made the same signs weaker; they still looked like signs. Shown before and after in the game, he picked "Yes, all of it".

**The trade-off.** The exact edge of a blow is no longer drawn, so a new player learns it by being hit.

**Rejected.** The same rings, fainter: still a sign, and only harder to read.
