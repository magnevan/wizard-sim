---
status: accepted
date: 2027-01-02
topic: 3D view
---
# A blow with a shield on the other arm keeps the chest behind the shield

**Context.** Magne, on striking with a shield: "I think they looked a bit off". Filmed close up, every blow played the clip made for a wizard with a free left arm. From behind the raised Bulwark the arm let go and swung out behind, the body turned its back on the enemy, and the blade went through the stone. With the shield only carried, the shield followed the shoulders and went through the hat and the robe.

**Decision.** The clips stay. The pose is corrected after them, in `model-pose.ts` by `LivePose.guardSquare` (1 from behind a raised guard, `GUARD_STEADY` with one carried):
- `squareUp` limits how far the chest turns and bows, and keeps the eyes ahead.
- `placeGuard` sets the guard by the way the body faces instead of by the shoulders, and a little closer and further out while he strikes.
- `gripGuard` bends the left arm so that its palm lies on the guard's back, wherever the clip has it, and pulls the guard in a little when he leans out of its reach. It does so for every guard held up, also without a blow.
- Standing behind a raised guard, the legs are the braced crouch's.
- The sword's two cuts get keys of their own for the blade (`RIM_ARC`), since with a steadier chest the clip's blade no longer points at whoever is hit.

A clip played backward (the sword's second cut) no longer counts as a jump in `blendPose`. It started a new ease on every frame, which flung the blade round behind him for a moment.

**Rejected.** New clips for a wizard with a shield: three blows each for three weapons to buy, clean and time, and each would still need the hand put on the guard. Less harm or reach behind a shield: the rules are as they were, only the picture changed.

**Consequences.** Sweeps and the two-handed weapons (the maul, the bow) are left alone: a Sweep's body has to turn with its blade, and the maul and the bow carry the guard on the back. To film the blows: `shot=front-carry-<sword|spear|whip>-<guard|stride|chain>`, `shotTicks` the degrees they face (`shots-front.ts`).
