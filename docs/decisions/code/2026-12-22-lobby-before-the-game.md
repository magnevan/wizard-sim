---
status: accepted
date: 2026-12-22
topic: Client and UI
---
# The lobby runs before the game loads, and hands its connections to it in the same page

**Context.** Finding each other took a full game load on every page. A page loading a room can't answer for seconds, and a seat silent for 2.5 s is dropped. The game is a static page with no server of ours.

**Decision.**
- `?join=` opens `lobby-page.ts`, which imports nothing of the sim. `net/lobby.ts` (`Room`) keeps the member list. On Start the page imports `main3d.ts` in place, so the WebRTC connections stay up, and `NetPlay.enterFrom(room)` plays with the room's people.
- One member is the host and says who is in, once a second. Everyone holds the same ordered list, so when the host goes the next in it takes over with no vote.
- The code's PeerJS id belongs to a second peer, the *door* (`net/webrtc.ts` `holdDoor`), which only tells a newcomer whom to connect to. Whoever is host holds it, so the link outlives the page that opened the room.
- `NetPlay.holdStarts` holds each match at tick 0 until every seat has said `ready`. It covers scenario changes too. After 90 s, or when the host says so, the match goes on without the missing seat, which can be taken back like any empty one.
- A held start is repeated only until the match begins: a page the match began without must come in by a snapshot, never from tick 0.
- Messages over 12,000 characters go in parts (PeerJS refuses JSON over 16,300 bytes), and Infinity is carried explicitly: JSON turned it into null, so a rejoin was refused whenever a second seat was gone for good.

**Rejected.**
- A lobby server of our own: an account and a cost for something PeerJS's free server does. What it leaves us with is that server's uptime, and players behind very strict routers depend on PeerJS's free relays.
- A reload from the lobby into the game: it drops the connections, and everyone would have to find each other again.
- The host's own peer id as the code (as before): the room died with the host's page.

**Consequences.** `npm run check:lobby` covers it in CI over BroadcastChannel; `check:webrtc` over the real thing. If the public signalling server proves unreliable, `online()` in `net/webrtc.ts` is the one place to point elsewhere.
