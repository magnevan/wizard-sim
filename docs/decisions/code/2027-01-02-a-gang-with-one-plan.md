---
status: accepted
date: 2027-01-02
topic: Sim and determinism
---
# A gang with one plan

**Context.** The [highwaymen](../design/2027-01-02-highwaymen-who-fight-by-a-plan.md) decide together, in a way the player can see and break. Other factions should be able to get plans of their own.

**Decision.**
- `game/packages/sim/src/plans.ts` knows how a plan is picked, called, heard, passed on and ended, and nothing of highwaymen. A plan is a few functions: how good it is now (`worth`), who calls it (`caller`), and how it goes (`goes`: on, done, failed, or over into another).
- `gang.ts` has the five plans and what each of the gang does in one. `enemies.ts` asks it at three places: each tick for all, for each body instead of its usual work, and where a shooter stands.
- All of it is in `w.gang`, made only for a fight that has one of them. So no other fight pays for it, and the golden hash is as it was.
- The door is a wall with an owner (`walls.ts`, `isCoachDoor`), so shots, beams and Fire treat it as they do any wall.
- The words they shout come from the state (`gangLine`), not from events, so a watcher, a recording and a player who joins late read the same.
- Their moves are keyed by hand in `tools/sprites-3d/gang_moves.py`, on Meshy's bodies and rigs. None of its library moves points, pulls a rope or carries a door. The crossbowman is the lake highwayman's script on a new body.

**Rejected.**
- *A planner that searches* (goal trees, utility for each body): hard to follow when it goes wrong, and the player would see less of it, not more.
- *Hearing as an event to each body:* a count of ticks for each does the same, and rolls back with the rest.

**Consequences.** A band of another kind is a list of plans and a `Band`. Anything in here that outlives a tick has to be in `w.gang`: the ropers' places were once kept beside it, and showed only when a recording's hashes parted, as the scripted wizard plays copies of the world in between. `game/packages/sim/test/gang.test.ts` plays a copy against its original with another gang's world run in between.
