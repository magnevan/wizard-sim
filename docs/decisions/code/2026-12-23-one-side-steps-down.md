---
status: accepted
date: 2026-12-23
topic: Netcode
---
# When a match splits in two, one side steps down and rejoins the other

**Context.** In a playtest over the home network, some lag was followed by "waiting for players" and the game starting over for everyone. A link quiet both ways for 2.5 s made each page drop the other. WebRTC sends lost messages again, so when the link came back both drops arrived, both pages left the match, and the lobby's host, seeing nobody playing, started a new one from the beginning. Reproduced with two real pages: every silence tried (3 s and 6 s) restarted the match.

**Decision.** In `game/packages/client/src/net/netplay.ts`, a page's `side` is the seats it still plays with. A `drop` carries the sender's, and every page says its own when it changes and every 1.5 s while a seat is empty. A page that hears of a side without it waits 0.4 s (an outage's messages land all at once, old ones first), takes the newest word of each page, and judges in `split()`:
- the larger side goes on;
- of two as large, a side that never noticed the split gives way (its page slept, or only one direction was cut);
- then the side without the lowest seat.

The page that steps down takes its seat back from a snapshot, as any dropped page does. If the match it meant to rejoin is gone too, the host starts from the checkpoint its own world had reached, not from the beginning.

What an outage delays must not undo this:
- `lost`, `drop`, `resume` and `side` say which seat speaks and from which tick it plays. Word from a seat we dropped, or from before it came back, is ignored. Input packets carry the tick too (`e`).
- A page asks one named page for its seat, and numbers its tries: a repeat gets the same welcome, a new try a fresh one (#526). It only ever gets its own seat or an empty one nobody it plays with owns.
- A late copy of the match's start doesn't put a returning page back at tick 0.
- A drop or resume from before what a page can still replay makes that page step down and come in anew.
- A match that stands still for 7 s makes everyone but its coordinator come in anew. The lowest seat is always its own coordinator, so somebody always stays.

Three older faults showed up on the way and are fixed: a returning page counted itself away from the handover's tick though it had played on a little, a desync with a third player lagging (`startMidway`); the inputs shared about a lost seat could be one tick too few for a page further behind (`TAIL`), and dropping a seat before its return tick forgot the gap it had been away for (`rollback.ts` `dropSeat`). The last two froze the match for good.

**Why.** Every page can judge alone from what it hears, and the rules are ordered so that both sides don't step down over the same split.

**Rejected.**
- A longer silence before a drop: the others stand still while they wait, and a longer gap would still restart the match.
- Merging the two worlds: they ran on different inputs.
- Preferring the world further ahead: ticks in delayed messages are old, and with three lone pages the order can go round in a circle, so all three stepped down.
- Always keeping the host's world: a host cut off for a minute would take that minute from everyone else.

**Consequences.** The side that steps down loses what it did during the gap, but for where it had walked to in [a quiet stretch](2026-12-28-quiet-stretches-play-on.md). A connection that closes for good (WebRTC gives up after a longer silence) isn't healed: each page plays on alone until someone reloads the invite link. With some links between three or four players dead and others alive, repeatedly, a brief desync flag is still possible (1 of 90 simulated runs of the hardest kind). `npm run check:lobby` cuts the link for 4 s between real pages; `packages/client/test/netplay-outage.test.ts` simulates outages among two to four.
