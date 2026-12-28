---
status: accepted
date: 2026-12-28
topic: Netcode
---
# Match packets skip a connection that is backed up; the browser goes on re-sending lost ones

**Context.** PeerJS opens data channels with `ordered: false` and no `maxRetransmits`, so the browser re-sends lost packets that our next packet repeats anyway ([#1067](https://github.com/magnevan/wizard-sim/issues/1067)). The plan was to turn the re-sending off, if it mattered on a bad line.

**Measured.** `node game/scripts/net-loss.mjs` sends packets the way the game does between two ends in Chrome, through a relay that delays and drops UDP. Three runs of 25 s each, the range over the runs; "stands still" is the share of time with a friend's inputs over 1 s behind.

| Line (round trip) | | 95 % of inputs are there within | Stands still |
|---|---|---|---|
| 200 ms, 20 % lost | re-sends (before) | 2.8 to 11.6 s | 31 to 77 % |
| | no re-sends | 8.0 to 16.1 s | 54 to 88 % |
| | **re-sends, skips when backed up** | 0.19 to 0.23 s | 0 % |
| | no re-sends, skips | 0.43 to 0.52 s | 0 to 0.9 % |
| 200 ms, 10 % lost | re-sends (before) | 0.16 to 0.17 s | 0 % |
| | no re-sends | 0.24 to 3.7 s | 0 to 33 % |
| | **re-sends, skips** | 0.17 s | 0 % |
| 100 ms, silent 1 s in 8 | re-sends (before) | 1.1 s | 6.3 to 6.5 % |
| | no re-sends | 0.88 to 0.89 s | 3.2 to 3.4 % |
| | **re-sends, skips** | 1.06 to 1.09 s | 6.5 to 7.4 % |

At 5 % lost or less, all four are alike.

**Decision.** `webrtc.ts` skips a match packet or a ping on a connection whose `bufferedAmount` isn't 0. Everything else (drops, rejoins, the lobby) is sent as before.

**Why.** The channel slows down when packets are lost, whether or not it sends them again. We kept handing it 30 packets a second, so they queued, and every new input waited behind old ones that it repeats. Without the queue, the browser's own re-sending helps: it fills a gap sooner than our next packet does.

**Rejected.**
- Only turning re-sending off: worse on a bad line.
- Both: slower at 10 and 20 % lost. It gains about 0.15 s after a second of silence, and needs a second channel beside PeerJS's, since drops and snapshots count on being re-sent.

**Consequences.** On a line that is backed up fewer packets go out, each with more inputs. The relay's losses are random or in short bursts; a real bad line hasn't been tried.
