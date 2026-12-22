---
status: accepted
date: 2026-12-22
topic: Sim and determinism
supersedes: [code/2026-12-22-line-bout, code/2026-12-22-line-in-the-opening]
---
# The four steps run on the drum's phases, with her last step after it has split

**Context.** The yard's lesson became [four plain steps](../design/2026-12-22-four-plain-steps.md). The third has to read as an accident: the user took the old one for part of the drill.

**Decision.** `sim/src/yard-lesson.ts` (`YARD_LESSON`) replaces `line-bout.ts`. What each wizard has done is their own (`DID` in `drum.ts`): blade, strike, fold. The drum gets a phase of its own for going wrong, `breaking`, and `done` now comes after the sergeant's last step, not after the split. `bout.ts` keeps her rooted body, the hop window and what a blow does.

**What makes the third step look wrong.** A first version, violet and fast but level and tidy, still looked like the next exercise in stills. So:
- Calm, the drum is gold with warm windows and its arms hang still. Violet appears nowhere in the yard until it breaks, and then it's the court's violet, flickering out over the ground instead of an even disc.
- Nothing is marked on the ground while it breaks: a ring there says "game". The orange danger comes with "Hit the middle, hard!", and the blue circle for the safe floor is gone.
- The machine rocks on its foot, the arms jerk and dip, the chains fly out, and it throws sparks and smoke (`view3d/drum.ts`). How far the drawing strays from where the straw really is, is small once it can hurt (`DIP`, `OUT`).
- The arms turn fastest while it breaks (`DRUM.breakTurn`), and nothing can hurt for `DRUM.breaking` s. No prompt shows: there is nothing to do but look.
- The goblin that tears off is what knocks the old soldier down, so one event has a cause and a victim. He stands close to the way in, near whoever is at the straw.
- Everybody is alarmed: the sergeant jumps back, then points her maul at the middle; the soldiers leap away; the orderly ducks. Her green circle shows only while somebody is hurt.
- Stopped, it is a wreck for good: leaning, sooty, split, one arm bent, smoking.

**Choices the brief left open.**
- The last wizard's Sweep sets it off, or any Sweep `DRUM.sweptFor` s after the first pair fell. A friend within `DRUM.waitR` u is waited for.
- Quick Sweeps that take the pair one at a time count too: with straw back up after 1.5 s, a player swinging fast never had both down at once.
- She spins over a wizard's head if they stand there for `YARD_LESSON.clearFor` s after being shown; the spin touches nobody.
- The maul goes up only for a wizard within `YARD_LESSON.near` u who has yet to hop twice, after her line is done. Someone new who walks up meanwhile gets a whole warning of their own.
- The last step ends when everyone who counts has hopped twice, or `YARD_LESSON.limit` s after the split. Somebody standing up to her at that moment may finish, up to `longest`.
- "That'll do." is said only if somebody hopped.
- The old soldier no longer shows the moves. He watches, is knocked down, and is who the orderly runs to while the last step is on; her lamp goes out only when it's over.
- The keys panel stays away until the sergeant's first word (`unasked`). A wizard who finds a rune, or walks past the yard to the road's thorns, gets it at once.

- The old soldier is still one person: only `w.bout.at` says where he is in the yard. He is on the stretcher at the infirmary's well from the party's first step near it, or, while the drill still runs, from when neither place is on anybody's screen (`carriedDown`). The well coming free brings him whoever is looking.
- The horn is still not mentioned until the yard is over, and what has been said stays said, as with the exercise before it.

**Rejected.** Turning the arms while calm: then racing arms are only more of the same. Keeping `line-bout.ts` for the practice room: nothing would use it in the opening.

**Times** (bots that never miss, seconds from the practice room's start to the end of the lesson):

| Who | Seconds |
|---|---|
| One who already knows the moves | 28 |
| One who reads each line (1.2 s to react) | 39 |
| One who reads slowly (3 s) | 44 |
| Four together | 46 |
| One who won't walk up to her | 65 |
| One who walks up and never hops | 81 |

A person misses and looks around, so expect 60 to 90 s. Not yet played by hand.

**Consequences.** The court's lanterns light by where you stand (`LESSON.light`), so a lantern per seat has to stay in reach of its own ground. `EV.drumFling` is new.

**Record.** [The drum's state](2026-12-21-drum-state.md), [the drill in the one world](2026-12-22-drill-in-the-one-world.md), [the orderly's run](2026-12-22-orderly-goes-to-him.md).
