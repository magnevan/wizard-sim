# Prototypes

Each prototype lives in `NN-short-name/` (e.g. `01-element-queue/`) and is self-contained.

Every prototype README covers:
1. **Question:** the one thing this prototype tests ("Does queuing elements onto a teammate feel good?").
2. **Run:** the exact command(s) to start it.
3. **Findings:** filled in after playing. What was learned, and what changed in `docs/` as a result.

Prototypes are disposable. Once one has answered its question, it's done. Any shared code is extracted only after two prototypes need it.

## The prototypes

| Prototype | Question | Status |
|---|---|---|
| [01-skeleton](01-skeleton/) | A first playable of proposal A (TypeScript + Vite + Canvas2D): casting, waves, gamepads. Published at https://claude.ai/artifact/HmEKJfEUvzY7amrNTCXHSv. | **Superseded by `game/`** (2026-11-04). Its input buffer, gamepad mapping, flow fields and wave director were ported there. Kept as a record. |
| [02-realtime-3d](02-realtime-3d/) | Does a goblin drawn live from its 3D model through a pixel shader look as good as its baked sprite (moving, turning, slowed), and how many fit in a frame? | **Answered** (2026-11-17): yes; the user chose live 3D for all characters, now in the game (`art/live3d.ts`). |
| [03-goblin-movement](03-goblin-movement/) | Which way of walking makes a group of goblins look alive, and what does it do to the fight? | **Answered** (2026-12-23): spreading round the wizard, with room for six and a few that skulk, all in the game. It now shows the game before and after. |
| [04-stormy-sea](04-stormy-sea/) | How wild should the harbor's sea be, can you see the wave that hits a second ahead, and what does it cost to draw? | **Answered** (2026-12-23): all the way wild, with baked FFT waves and bubbles in the foam. In the game as [the harbor's stormy sea](../docs/decisions/code/2026-12-23-storm-sea-baked.md); the wave that hits is next. |
| [05-fluid-flame](05-fluid-flame/) | Do Fire's spray, nova and burst, and the other elements', look better moved by a live fluid simulation, and can the game afford it? | **Adopted** (2026-12-26): the user made the fluid look the game's own ([record](../docs/decisions/design/2026-12-26-fluid-spells-are-the-look.md)), with more iteration to come. The page runs from commit a920f75, the last with both looks. |
| [06-added-elements](06-added-elements/) | Do weapons, held shields and glyphs read well when their added elements break out of them? | **Second, bolder build, waiting for the user's look** (2026-12-26): the page draws the game's own code ([record](../docs/decisions/design/2026-12-26-added-elements-glow-from-inside.md)). |

New mechanics are now usually tried straight in `game/` (the user's "build optimistically"); a prototype here is still the right tool when a question needs a throwaway test outside the game.
