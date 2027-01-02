---
status: accepted
date: 2027-01-02
topic: 3D view
---
# Spells' marks are laid as a goal, and the picture eases towards it

**Context.** [Fire browns the grass before it blackens it](../design/2027-01-02-fire-browns-before-it-blackens.md), in the [picture that the ground and the plants read](2026-12-30-spells-mark-the-ground.md).

**Decision.**
- **Two pictures on the processor, one on the card.** A spell writes where a mark is going; the picture that is drawn moves towards it ten times a second by the sim's clock, each channel at its own pace, and only squares still on their way are worked on and sent (past 96 of them at once the whole picture, 2.4 MB, up to ten times a second while they ease). Nothing is added to the shaders' work per frame.
- **The stages are the shader's:** one number, burnt, runs from straw through brown to black, and the plants read the same number.
- **A held spray adds a little at each look,** so it matters how long it stays. That breaks the old rule that laying a mark twice is laying it once, so a spray remembers the last step it added at, and steps that the netcode replays add nothing.
- **Plants that are models take the marks by a wrapper** (`world/marked-model.ts`) that works in the land's own space, since the same piece may be drawn alone, as instances or merged.

**Why.** No dearer that can be measured: `game/scripts/marks-cost.mjs` in the software renderer at 640x360 on a green land, old and new in turn, gave 280 to 435 ms a frame with the whole view marked before and 321 to 372 after; 155 to 175 and 159 to 195 with nothing marked. Runs move by more than they differ. On the laptop's card it isn't timed.

**Rejected.** A time of burning in the picture, with the shader working out the stage: all four channels are taken, and a second picture is one more texture for the grass's vertex stage, which has little room.
