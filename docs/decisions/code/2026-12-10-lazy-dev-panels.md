---
status: accepted
date: 2026-12-10
topic: Build and deploy
---
# The dev panels, the report box, Inspect, the bench and the shot scenes load on first use, behind stand-ins

**Context.** Issue #65: the shipped page's main chunk carried the `?shot=` fixtures and every dev panel (F2 Tune, F3 Tools, F4 Stats, F7 Profile, the F8 report box, Inspect, the bench recorder), which a player never opens. The loop calls several of them every step and frame (`tools.paused`, `tools.afterStep`, `stats.afterStep`, `stats.frame`, `inspect.frame`, `report.open`, `tune.flags`), so they couldn't simply become `import()` calls at the use sites.

**Decision.** `game/packages/client/src/lazy-panels.ts` holds a stand-in per panel (`TuneSlot`, `ToolsSlot`, `StatsSlot`, `ProfileSlot`, `InspectSlot`, `ReportSlot`). Each owns what must work from boot and answers the loop with the defaults until its panel has loaded, then passes everything through:
- the buttons and F-keys are `panel-bar.ts`'s `PanelButton`, made at boot; the first press loads the panel module, whose `DebugPanel` constructor takes the button over;
- the Stats meters (`meters.ts`) still count every step from boot, in `StatsSlot`, so they read the same when the panel first opens;
- the report box's capture-phase key listeners stay in `ReportSlot`, registered before the Esc menu's as before; `ReportBox.key()` handles the keys once loaded, and while it loads the box already counts as open (the sim pauses, keys are swallowed);
- Inspect's Alt and pointer listeners stay in `InspectSlot`; the card's module loads on the first Alt;
- `shots.ts` holds the shot scenes and their staging (`stageShot`), imported only on a `?shot=` page; the bench (`bench.ts`) is imported when a recording starts, a recording is saved, or `__bench.run` is called.

**Why.** It keeps every panel's behaviour as it was (a first open waits for one small chunk, measured on the built game in headless Chrome) while the loop keeps calling plain methods.

Measured on the production build (gzip level 9; "eager" = the entry chunk plus every JS file `index.html` preloads):

| | entry chunk | eager JS |
|---|---|---|
| main at 81f4f379 | 2,445.67 kB (gzip 581.36) | 3,367.39 kB (gzip 839.39) |
| this change | 1,310.72 kB (gzip 440.92) | 3,320.00 kB (gzip 824.69) |

The entry chunk's own drop is mostly a move, not a saving: with modules now shared between the entry and lazy chunks, the bundler (rolldown, Vite 8) put `@wizard-sim/sim` into a chunk of its own (1,059.62 kB, gzip 114.14) that the page preloads. What a first visit no longer downloads is the eager line: 47 kB raw, 15 kB gzip.

**Rejected.**
- `import()` at each call site with no stand-ins: the loop's per-step and per-frame calls would each need a null check and the meters would count only from the first open.
- Keeping the sim in the entry chunk with manual chunk rules: one file fewer to fetch, but no smaller download, and the sim's own chunk caches across client-only changes.

**Consequences.** The panels, the shots and the bench were a small share of the page. Most of the eager weight is the sim's generated rooms (`rooms.gen.ts`, about 1 MB raw though it compresses well) and the spell effects (`view3d/fx/`), which are worth looking at next if first-load size matters ([#107](https://github.com/magnevan/wizard-sim/issues/107)). A new dev panel should get a stand-in in `lazy-panels.ts` rather than a static import in `main3d.ts`.

**Record.** [Issue #65](https://github.com/magnevan/wizard-sim/issues/65).
