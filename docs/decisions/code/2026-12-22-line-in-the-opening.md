---
status: superseded
superseded-by: [code/2026-12-22-four-steps-in-the-yard]
date: 2026-12-22
topic: Sim and determinism
supersedes: [code/2026-12-22-sergeant-bout]
---
# The opening's yard runs the exercise at the line, and the old bout is gone

**Context.** The user, playing the opening: "why is the guy suddenly attacking us?" The [chalk line](2026-12-22-line-bout.md) answers that, and they asked for it in the opening without trying the practice room first: "we can evaluate it in the context of the game".

**Decision.** `withDrill` lays and ticks `line-bout.ts`, as the practice room does. The old bout, its lines, prompts, thrusts and tests are removed. `bout.ts` keeps what both the exercise and the drum stand on: her rooted body, placed by code each tick, who counts, the hop window and what a blow does.

- **The show runs before anyone is on the floor.** It starts when the yard wakes, so whoever walks up sees it from the road. Its clocks toward setting off still count only wizards at the keys.
- **The line reaches from wall to wall**, 11 u, in both rooms. At 5 u it could be walked round in full view, and it said nothing about the gap it closes. She may come 13 u from the drum (`BOUT.keepR`), since its ends are 12.75 u out.
- **The old soldier is one person.** Only `w.bout.at` says where he is in the yard; the scenery's copy of him is gone. After the drum he sits up where it threw him and stays. He is on the stretcher at the infirmary's well from the party's first step near it, or, while the yard's drill still runs, from when neither place is on anybody's screen (`carriedDown`). The well coming free brings him whoever is looking, since he is the first to heal; a friend at the well may then see him appear.
- **Her brief waits its turn.** The time she has to say why (`LINE.brief`) stands still while somebody else at the yard is still speaking (`TALK.hold` s at most), so a line by whoever brought the party there neither drops hers nor overlaps it.
- **The hop's keys can be read before they are needed.** The maul falls in 0.6 s, too short to read Shift and the right button and press them. They stand dimmed under "When it falls" from the moment it goes up, and light as it falls. Hopping too soon says "Wait for it to fall".
- **The horn is not mentioned on the way in.** The way to the yard is by the main gate, where she says "Two on the horn, and I come". Until the yard is over she says it only to whoever goes on down the road past it.
- **What has been said stays said.** The practice room forgets its lines each time the exercise restarts; here it runs once, and other places share the list.

**Rejected.** Keeping both exercises behind a switch: nothing would use the old one. Sending him off to the infirmary on foot after the drum: he would have to be seen leaving, and he is knocked about badly enough to be carried.

**Times** (bots with a 0.25 s reaction, seconds from stepping onto the yard's floor to the drum breaking loose): one 19 s, a party of four 29 s, one who stands in front of the line 57 s and 24 hp lost, one who only cuts straw 64 s, one who only hits her from behind 64 s, one who hops and never hits 68 s.

**Consequences.** Not played by hand yet. If the yard's gap or steps move, `LINE.y` and `LINE.half` have to follow; `yard-gate.test.ts` checks them against the walls.

![Her maul up at the line, the hop's keys waiting](../../reference/first-stage/guards-yard-line.jpg)

**Record.** [The plan](../../explorations/2026-12-22-opening-made-clear.md), [the drill in the one world](2026-12-22-drill-in-the-one-world.md).
