---
status: accepted
date: 2026-12-28
topic: Netcode
---
# Match packets skip a connection that is backed up; the browser goes on re-sending lost ones

**Context.** PeerJS opens data channels with `ordered: false` and no `maxRetransmits`, so the browser re-sends lost packets that our next packet repeats anyway ([#1067](https://github.com/magnevan/wizard-sim/issues/1067)). The plan was to turn the re-sending off, if it mattered on a bad line.

**Measured.** `node game/scripts/net-loss.mjs` sends packets the way the game does between two ends in Chrome, through a relay that delays and drops UDP. An end stops, like the game, once the other's inputs are a second behind. "Stands still" is the share of time it does. The first two lines are twelve runs of 40 s each (the "no re-sends" rows and the third line: three of 25 s), as range and middle run. All the runs go at once in one browser, so read them against each other and not as what one match would get.

| Line (round trip) | | 95 % of inputs are there within | Stands still |
|---|---|---|---|
| 200 ms, 20 % lost | re-sends (before) | 0.20 to 22 s | 0 to 84 %, middle 40 % |
| | no re-sends | 9.5 to 13.9 s | 73 to 78 % |
| | **re-sends, skips when backed up** | 0.18 to 0.26 s | 0 to 4.8 %, middle 0 % |
| | no re-sends, skips | 0.47 to 3.9 s | 0 to 67 %, middle 3 % |
| 200 ms, 10 % lost | re-sends (before) | 0.16 to 0.18 s, one run 14 s | 0 %, one run 77 % |
| | no re-sends | 0.19 to 9.4 s | 0 to 70 % |
| | **re-sends, skips** | 0.16 to 0.17 s | 0 % |
| | no re-sends, skips | 0.19 to 0.24 s | 0 % |
| 100 ms, silent 1 s in 8 | re-sends (before) | 1.09 to 1.10 s | 3.3 to 3.6 % |
| | no re-sends | 0.88 to 0.91 s | 2.9 to 3.0 % |
| | **re-sends, skips** | 1.08 s | 3.4 % |
| | no re-sends, skips | 0.91 to 0.93 s | 3.2 to 3.4 % |

At 5 % lost or less, all four are alike.

**Decision.** `webrtc.ts` skips a match packet or a ping on a connection that still holds bytes from an earlier turn (`bufferedAmount`), but never for more than 500 ms on end. Everything else (drops, rejoins, the lobby) is sent as before.

**Why.** The channel slows down when packets are lost, whether or not it sends them again. We kept handing it 30 packets a second, so they queued, and every new input waited behind old ones that it repeats. Without the queue, the browser's own re-sending helps: it fills a gap sooner than our next packet does.

**Rejected.**
- Only turning re-sending off: worse on a bad line.
- Both: slower at 10 and 20 % lost, and less steady at 20 %. It gains about 0.15 s after a second of silence, and needs a second channel beside PeerJS's, since drops and snapshots count on being re-sent.

**Consequences.** On a line that is backed up fewer packets go out, each with more inputs. The relay's losses are random or in short bursts; a real bad line hasn't been tried. Pings are skipped too, so on such a line the round trip in the panel and the match log leaves out the worst moments.
