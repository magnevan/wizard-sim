---
status: accepted
date: 2026-12-30
topic: Client and UI
---
# Rooms on one network meet at a peer id made from the public address

**Context.** A web page can't search a home network, and the game has no server of its own. PeerJS's public server connects two pages only when one knows the other's id.

**Decision.** `net/nearby.ts`:
- Each page asks the STUN server that PeerJS already uses for its public IPv4 address. Pages behind one router get the same one.
- A hash of it is the id of the *board*. The first host to claim that id holds the board and lists the rooms; other hosts connect and tell it theirs; start pages connect and read it. When the holder goes, another host claims the id.
- Start pages never hold the board: they leave as soon as somebody picks a room, and the board would go with them. They look for one every 4 s while the tab is in view.
- Only the room's host posts it, so a room keeps being shown when the host changes. Whether it may be shown travels in the lobby's `state` message, so a hidden room stays hidden under the next host.
- The address is asked again after a board is lost or was offline: a laptop moves between networks.
- What a board says comes from strangers: the first to list a code keeps it, `parseNear` checks each room, and connections and rooms are capped.

**Rejected.**
- A list on a server of our own: an account and a cost, as for [the lobby](2026-12-22-lobby-before-the-game.md).
- A "what is my IP" web service: one more outside party that can be down, for what STUN already answers.
- Asking the player's dev server to announce itself on the network: works only for people running it, not on the public page.
- Matching IPv6 addresses too: each device has its own, and the shared prefix varies by provider.

**Consequences.** The start page loads PeerJS (about 60 kB gzipped) once it is up, and opens a connection to its server. Nothing is listed when devices leave by different addresses (a VPN, mobile data), without IPv4, or when STUN is blocked; the code still works. The hash hides nothing from somebody determined, since there are few addresses: who knows yours can see your open rooms. `npm run check:webrtc` covers it with real pages; CI has the unit tests (`test/nearby.test.ts`) only, because the lobby check there runs without WebRTC.
