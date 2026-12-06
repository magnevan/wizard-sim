---
status: accepted
date: 2026-12-06
topic: Tools, checks and tests
---
# Agent guidance lives in the folder it governs

**Context.** An audit of what a map editor session loads found most of it irrelevant: `game/CLAUDE.md` loads as soon as any file under `game/` is read, and the editor lives there (`packages/client/map-editor/`, `src/lab/editor/`), so every editor session carried the sim's golden hash, rune pools, netcode and the effects tooling. The root `CLAUDE.md`, loaded for everyone, repeated the skills list and the room keys and still named the merged `court-kit` branch and PixiJS. The user asked to scope guidance so editor work loads only what's relevant to the editor and game work only what's relevant to the game, and to keep the root file stringent.

**Decision.** A rule lives in the CLAUDE.md of the deepest folder it governs, since Claude Code loads a folder's CLAUDE.md only when a file in it (or below it) is read: `game/packages/sim/CLAUDE.md` (sim, rules, rooms), `client/src/net/`, `client/src/art/`, `client/src/audio/` (the Sound Gallery copy), `client/src/view3d/fx/` (effects, `fx-sheet`; `lab/vfx-lab/` points to it), `prototypes/`. `game/CLAUDE.md` keeps only what holds everywhere in `game/`, including the editor's own check (`editor:check`). `tools/CLAUDE.md` is one line per tool, with retired tools in their own section. The root keeps what every session needs; anything with an owning doc is a link.

**Rejected.** Keeping one `game/CLAUDE.md` with sections per area: it is loaded whole, so sections don't save anything.
