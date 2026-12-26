---
status: accepted
date: 2026-12-26
topic: Tools, checks and tests
---
# Moves are measured before anyone looks at them

**Context.** The user kept having to point out faults in moves (a snap, a flat sword, a slow blow, a pitchfork that waves) that agents had passed on rows of stills, and asked for a system that sees animation faults better.

**Decision.** `tools/motion-check` plays each clip of a model in headless Chrome with the game's three.js, follows hands, feet, head and held tools at 60 frames a second, and flags what is nearly always wrong against limits taken from moves the user turned down and passed. It also draws a sheet and the paths, for what numbers can't say. CI measures every model in the game when one changes, against a list of known findings with reasons, and plants faults to prove that the measurements still find them.

**Why.** Snaps, timing, blade angle and foot slide are exact in the clip and hidden in stills. On faults planted in the game's own moves the numbers found nearly all of most kinds; fresh readers with pictures alone found 6 or 7 of 10.

**Rejected.** Only better pictures: they helped readers a little. Video for the reader: agents see stills. A limit for every fault, such as how near a horn is to the lips: the old, wrong horn measured 0.12 body heights from the face and the right one 0.11, so meaning is left to a written line and a reader.

**Known limits.** It sees the clip, not the game's blends, turning or poses made in code. `tools/motion-check/README.md` lists the rest.
