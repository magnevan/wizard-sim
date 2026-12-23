---
status: accepted
date: 2026-12-23
topic: Sim and determinism
---
# The goblin with the lantern runs by the clock, along a line, round whoever stands in it

**Context.** [The scene](../design/2026-12-23-goblins-in-the-garden.md) has a goblin nobody can catch cross the road ahead of up to four wizards, who may run, Blink or stand anywhere.

**Decision.**
- `sim/src/garden.ts` keeps it in `w.garden`: wait, run, over. Its body is an ally of archetype `actor` (`apart`, [the fight at the gate](2026-12-22-gate-fight.md)), there only while it runs.
- Its place is a function of the ticks since it set off (`GARDEN.line`), plus an eased step to the side for a wizard in its way. The step shrinks to nothing at the bushes, so it is always gone on time.
- It sets off when a wizard on the guard's route is past the tower and has the hook, the stumble and the bushes in the picture. A friend close behind is waited for, but only for the first few steps of whoever is ahead: waiting longer would lose it for them.
- The client draws it with one clip, `lug`, as long as the run and never looped, so the stumble, the brass coming off and the dive fall on the sim's own ticks. The brass, its bounce and the leaves are worked out from `w.garden` each frame.
- The goblin is the hook thrower's body (`hooker`): bare green head, goggles pushed up. The lantern rides on its far shoulder, and one light of the spell effects' pool (`gardenGlow`) shines from it on the goblin and the road. The dark-haired raider hugging the lantern to its chest was lost against the road in the tower's shade.
- The guard's look is a turn added to chest, neck and head after his clip (`LivePose.glance`), so he goes on running or standing. It goes round by the shoulder nearest the camera: the shorter way showed only his hair.
- The lantern was part of the battery tower's one mesh. `tools/kit/tower_lantern.py` cuts it out once, puts a hook and a torn chain in its place, and writes both files. The same lantern is the goblin's prop and the brass on the road. The court's own room (`#court`) uses the same tower, so its hook is bare too, with no goblin there.
- On the map: a railing's `bent` spans (`fences.py`, `kit-fence.ts`) and a `trample` object (`compile.py`, `kit-trample.ts`). The bent panels keep their low wall, and so the railing's collision.

**Rejected.** A real raider that flees: it could be cornered, hit or left standing. A run played by each client: friends would see it at different times. New panels and a lantern from Meshy: they would not match the ones beside them.

**Consequences.** The run and the clip share their times: changing `GARDEN.trip`, `dive` or `for` means `tools/sprites-3d/garden_moves.py` and an export too. The script's first argument is the tower as Meshy made it, in git at `1390d54`; the tower itself is built in code since ([record](2026-12-23-battery-tower-in-code.md)), with the same hook.
