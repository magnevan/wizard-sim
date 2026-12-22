# Netcode and determinism

Part of [Current state](../current-state.md). The game code and data own exact values.

- **Rollback** (`RollbackSession`) with a **2-tick input delay** and a 1 s window, over WebRTC rooms with four-letter codes on the hosted page. D: [Netcode is rollback](../decisions/log.md#2026-11-05-netcode-is-rollback-recorded-after-the-fact), [Going public as Wizard Sim](../decisions/log.md#2026-11-04-going-public-as-wizard-sim).
- **Remote aim is predicted in world space;** a late remote spell is drawn from its first frame and catches up. D: [Smoother remote players online](../decisions/log.md#2026-11-05-smoother-remote-players-online-the-two-fixes-approved-on-2026-11-04).
- **Drop-out after 2.5 s of silence; anyone can rejoin an empty seat;** only the host tunes online. D: [Network test, drop-out and rejoin](../decisions/log.md#2026-11-04-network-test-drop-out-and-rejoin), [The host tunes online matches](../decisions/log.md#2026-11-05-the-host-tunes-online-matches).
- **The host moves the match to another scenario and everyone follows** (a new match with the same players; the Esc menu's Scenarios, host only; the number keys do nothing online). D: [The Esc menu and the scenario registry](../decisions/log.md#2026-11-06-the-esc-menu-and-the-scenario-registry).
- **Local co-op:** gamepads join seats 1–3 with a fresh press of any button but Start (Start opens the menu, and a press made in the menu doesn't join); the camera frames the local seats' middle. Online, each screen follows its own wizard.
- **Performance** of the 3D page is measured with `npm run perf:3d` (`--gpu` for the real GPU), and a room's frame cost at fixed spots with `npm run frame-cost` (its counts are held to budgets by `npm run check:frame-cost`; the rule that a frame's cost follows the view and not the map's size, and what is left: [decision](../decisions/code/2026-12-16-frame-cost-by-map-size.md)). [Headless benchmark history](../explorations/2026-11-06-performance.md), [GPU benchmark history](../explorations/2026-11-09-performance-isometric.md) and the [2026-11-14 pass on spell effects](../explorations/2026-11-14-performance-spell-effects.md) record the pixel game's passes.

- **Replay expectations** are stored in `game/packages/sim/test/golden.json` and `game/packages/sim/test/mode-hashes.json`.
- **Every match is logged as it is confirmed** (`packages/client/src/match-log.ts`), so a report from any player replays the whole match, and two players' reports of one match can be compared: [match log](../decisions/code/2026-12-22-match-log.md).
