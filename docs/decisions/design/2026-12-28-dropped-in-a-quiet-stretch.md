---
status: accepted
date: 2026-12-28
topic: Online and netcode
---
# In a quiet stretch a lost connection freezes nobody, and a returning player stands where they had walked

**Context.** When a friend's connection went silent, everyone stood still after one second, up to the drop at 2.5 s. The friend, who had walked on alone meanwhile, came back where their wizard had been left. In a fight that is the price of one shared world. On an empty road it buys nothing.

**Decision.** The user (2026-12-28), on players deciding their own position when they reconnect or in quiet stretches: "That seems like a reasonable compromise. Because the game is co-op we want to maximize for the experience, even if it opens up for cheating." On the rules below, shown as a document with three choices: "Build it as written".

| The line is silent for | In a quiet stretch | In a fight |
|---|---|---|
| under 1 s | play goes on, the missing buttons are filled in when they come | the same |
| 1 to 2.5 s | the same, still nobody stands still | everybody waits, as before |
| over 2.5 s | the silent player is dropped without a freeze, and comes back where they had walked | dropped, and back where their wizard was left |

**Quiet** means: no living enemy within 30 u of any wizard (about three quarters of the screen's width), nobody hurt in the last 3 s, nobody down, and no wave, ambush or scripted fight under way. The numbers are `QUIET` in `config.ts`.

**Coming back.** Only the place carries over. Coins, purchases, spells, health and story steps from the time alone are lost, as before. The place holds when it is quiet in both worlds and at both spots, an open way on foot joins the two, it is the same land, and the wizard isn't held, thrown down, at a turret or by a camp's fire. If any of it fails, they stand where they were left. Friends see the figure fade at the old spot, and a rim of light fade off the wizard at the new one; the player's own view waits at the new spot.

**Rejected.** Only removing the freeze. Letting each page own its wizard's position all the time: a fight needs one answer to who was hit.

**Consequences.** A player could cheat themselves a stretch of open road by pulling the plug. In a co-op game that is fine. A new scripted fight belongs in `fightOn` (`quiet.ts`), or its lulls count as quiet.
