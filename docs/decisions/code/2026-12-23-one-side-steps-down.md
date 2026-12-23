---
status: accepted
date: 2026-12-23
topic: Netcode
---
# When a match splits in two, one side steps down and rejoins the other

**Context.** In a playtest over the home network, some lag was followed by "waiting for players" and the game starting over for everyone. A link quiet both ways for 2.5 s made each page drop the other. WebRTC sends lost messages again, so when the link came back both drops arrived, both pages left the match, and the lobby's host, seeing nobody playing, started a new one from the beginning. Reproduced with two real pages: every silence tried (3 s and 6 s) restarted the match.

**Decision.** In `game/packages/client/src/net/netplay.ts`, a `drop` and the rejoin call for an empty seat carry the sender's `side`: the seats it still plays with, and its tick. A page that finds itself outside another side judges in `split()`:
- the larger side goes on;
- of two as large, a side that never noticed the split gives way (its page slept, or only one direction was cut);
- then a side more than 10 s behind gives way;
- then the side without the lowest seat.

The page that steps down takes its seat back from a snapshot, as any dropped page does. The rejoin call repeats while a seat is empty, so a split also heals when the drops themselves were lost.

If the match it meant to rejoin is gone too, the host starts from the checkpoint its own world had reached, not from the beginning.

Two kinds of old message would undo the return, so both are refused: a late copy of the match's start (it would put the page back at tick 0), and packets the page sent from the world it gave up. Each packet carries the tick its seat plays from (`e`), and one from before the seat was given back is thrown away. Without that, a run on a busy machine reported a desync after the return.

A page that asks for its seat twice gets the same welcome again, not a second seat time (#526).

**Why.** Every page can judge alone from what it hears, and the rules are ordered so that both sides don't step down over the same split.

**Rejected.**
- A longer silence before a drop: the others stand still while they wait, and a longer gap would still restart the match.
- Merging the two worlds: they ran on different inputs.
- Always keeping the host's world: a host cut off for a minute would take that minute from everyone else.

**Consequences.** The side that steps down loses what it did during the gap. A connection that closes for good (WebRTC gives up after a longer silence) isn't healed: each page plays on alone until someone reloads the invite link. `npm run check:lobby` cuts the link for 4 s; `packages/client/test/netplay.test.ts` covers longer gaps, three players and a sleeping page.
