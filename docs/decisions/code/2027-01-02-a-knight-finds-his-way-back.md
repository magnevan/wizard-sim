---
status: accepted
date: 2027-01-02
topic: Sim and determinism
---
# A beaten knight who can't see his road asks the wide search for a few fixed spots on it

**Context.** A knight of the oath's land who is beaten well off his road walks back to it with `wayBy`, which only looks close by. Where that found nothing he walked straight at the road and stopped at whatever stood between (#1267). A wide search every time his goal moved made ticks of over 100 ms, which is why it had been taken out.

**Decision.** `tickUp` in `oath-land.ts` falls back on `wayNear`, and always to a spot at a whole 30 u along his way (`BACK`). The search keeps its field for each spot, so a walk back asks for one or two fields and not for a new one at each step.

**Measured.** Both knights with a way home, lured 26 and 40 u off in six directions on the four live oath lands, 93 tries: 7 stood still for good before, 2 after (landb174bef9, the stone camp, 5 u from where he fell). The slowest tick was 93 ms before and 132 ms after, on a machine busy with other work both times; it comes once for each spot.

**Rejected.** *Lift him to the road:* he is on screen. *Search at every change of goal:* the slow ticks again.

**Record.** #1267, #1262.
