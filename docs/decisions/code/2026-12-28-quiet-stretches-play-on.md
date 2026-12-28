---
status: accepted
date: 2026-12-28
topic: Netcode
---
# Quiet stretches run up to 5.3 s past a silent friend, and a returning wizard's place travels in their input

**Context.** The rules are [the design record's](../design/2026-12-28-dropped-in-a-quiet-stretch.md). Every page must end in the same world, whatever each one thinks is quiet.

**Playing on.** `RollbackSession` stops 60 ticks past the last tick everyone's inputs are in for. While its `quiet` hook says so it may run on to `far` (320), past the drop at 2.5 s, and past twice that. When the page that must decide a drop falls silent itself, just before, the others first drop it, 2.5 s later, and only then the first. With 180 they stood still for up to 1.9 s then, and for 0.45 s when the second to go was any other page, whose word the deciding page awaits for a second. The hook reads the page's own guessed world, so pages can differ: that only decides when a page waits, never what a tick does. If a fight starts meanwhile, the limit is 60 again and the page waits as before.

- Snapshots older than the window are kept every 10th tick, and a deep rewind starts from the one before. That keeps about 90 instead of 320 (200 to 350 KB each, 1.8 MB in the wilds).
- A deep rewind replays it all in one frame: 180 ticks took 62 to 157 ms with four wizards on the cloud machine, and 300 ticks, which two drops in a row reach, or a friend lost just after coming back, 1.3 to 2 times as long as 180. Once per outage. The next one that deep waits a second, and we play on meanwhile, so a line that is always over a second late costs a hitch about once a second, not one with every packet. That second is counted in frames, not ticks: ticks stop when a page must wait, and it would never end.
- Packets, and what pages tell each other about a lost seat, reach back 240 inputs instead of about 120, or the gap couldn't be filled.

**Coming back.** The page keeps its wizard's place when it steps down (`keepsGround`) and sends it in its first input, as the cheat `back` ([cheats travel in the input](2026-12-22-cheats-in-the-input.md)). `comeBack` (`quiet.ts`) judges it inside the step, in the shared world, so every page agrees, and rollback, another rejoin and the match log carry it.

**Pages that disagree about an empty seat.** Playing on made an old fault reachable. With links failing one by one, a coordinator can give a seat back and be dropped itself, with only some pages having heard. The others then played that wizard as standing still, a desync for good. A `resume` now says since when the seat was empty, and the `drop` of a coordinator says which seats the new one has empty. A page that has it otherwise replays its past to match (`leftAt`), or comes in anew when it can't. One that missed a seat's return holds none of its inputs from then on, so it always comes in anew.

**A page's own gap.** A page that came back holds its own inputs from before and after it was gone, with none between. Sending them all again to a third page that came back later read the missing ones and threw, on main too. Only the run after the gap is sent now: the earlier ones came to everyone with the drop.

**Rejected.**
- Keeping every snapshot for 5 s: over 500 MB in the wilds.
- Deciding a drop sooner when the deciding page, or one it waits for, has been silent for a second: two pages can then decide apart, for a page that is only slow, and one of them must step down.
- Agreeing on quiet before running on: that takes a round trip to a friend who isn't answering.
- Sending the place in the rejoin messages: each page would have to apply it at the same tick by itself, and the log wouldn't have it.

**Consequences.** A new way to hold a wizard in place belongs in `free` (`quiet.ts`), and a new gate that pushes people back without being a wall in `shutWays`. `CHEATS` has two free numbers left of its 32.
