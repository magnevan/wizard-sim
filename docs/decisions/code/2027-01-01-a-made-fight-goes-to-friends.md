---
status: accepted
date: 2027-01-01
topic: Netcode
---
# A made fight goes to friends whole, and the door never waits for it

**Decision.** In a match, the page that gets a [made fight](2027-01-01-a-made-fight-is-its-checkpoint.md) sends its whole text to the others in a message of its own (`made`, `net/netplay.ts`), and every page keeps it as `World.made`. Turning the great door is an ordinary input that says only "the made fight" (`MADE`), not which one. When the door opens, the host's `start` carries the fight as its checkpoint, and a `welcome` carries it to whoever comes back in the middle.

**Why.** Messages between pages can be lost or come late. If the sim looked at the fight while the door turns, two pages that heard of it a moment apart would go out of step. So nothing in the hall's sim depends on `World.made`; only the sign by the door does, and it fills in when the text comes.

**What has to hold.**
- Every message with a fight in it is read with `madeFight` before it counts (`net/peer-msg.ts`), the same strict reader as for the game master. A checkpoint that begins with `made:` and doesn't read is refused, and the message with it.
- Two fights said at once: the higher number counts, then the higher seat. Every page comes to the same one in any order.
- It is said four times in two seconds, and then every 4 s while they stand in the hall, by whoever brought it.
- A `welcome` names the checkpoint the room began from, for every room: a made fight's world has parts that a plain one hasn't (rooms, things, a brute's throw), and a snapshot wouldn't fit into it.
- The game master sits beside one page. A friend's rating of a made fight goes there as `rated`, with known fields only and no free text but the player's own words, which are quoted; of a listed fight it stays on their page, as before.
- A rating can come while the next match still waits for everybody to load (the card is left as the host goes on). It is kept and told once the match is on.
- If it sits beside a guest, the card after a rating offers its next fight to nobody: only the host picks there. It waits behind the great door.
- Over WebRTC a message is cut by its bytes on the wire, not by its length: a long fight is full of quotes, each of which is written out twice, and a part over PeerJS's limit ends the connection.
- Its news of an end in a match waits a second, until no late input can undo it.

**Rejected.** The fight in the input stream, in pieces: 12,000 characters at a few bytes a tick take minutes. The host alone keeping the fight until the door opens: the friends' signs and books would be empty. A game master beside every page: each would make its own next fight.
