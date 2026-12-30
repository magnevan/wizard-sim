---
status: accepted
date: 2026-12-30
topic: Runes and economy
fights: [runes]
fights-line: Concentration comes back slower only for 5 s after you and an enemy last hit each other, no longer whenever one is near
supersedes: [design/2026-12-29-concentration-comes-back-fast-in-the-quiet]
---
# One test for being in a fight, for runes and for Concentration

**Decision.** Concentration goes by the same test as [queued runes](2026-12-30-queued-runes-come-back-in-a-fight.md): you are in a fight for 5 seconds (`RUNES.fightFor`) after you and an enemy last hit each other. In one, Concentration comes back at 5 a second; otherwise at 15 (`casting.concQuiet`), as before.

**Why.** The user: "For simplicity, maybe the quiet check for concentration should be replaced with this as well? I'd prefer to not have too many states".

**What changes in play.**
- An enemy who is only near no longer slows Concentration down, so more can be put up before a fight you see coming.
- It is each wizard's own. A wizard who isn't hit and hits nobody for 5 seconds gets Concentration back fast while friends fight on, also by running about. The old test was the whole party's to prevent that.
- Behind your own barrier, or with your ward on a friend, you are in a fight as long as enemies hit it, so neither lasts longer under attack than before.
- Burning or lying down doesn't count by itself any more; the hit that did it does.

**Rejected.** The old test for both: it lets a burst be filled up beside a camp that hasn't seen you. Keeping both: two meanings of "in a fight".

**Record.** `quiet.ts` stays for what a lost connection costs ([record](2026-12-28-dropped-in-a-quiet-stretch.md)), which no player sees as a state.
