---
status: accepted
date: 2026-11-30
topic: Tools, checks and tests
---
# The browser golden check runs on the 3D page, without the view

**Context.** CI's `check:browser` (`.github/workflows/browser-check.yml`, `game/scripts/browser-check.mjs`) checks that the sim built for the browser gives the same hash as node: it loads the page with `?selftest=1`, which ran the golden replay (`sim/test/golden.json`, 1800 ticks in the Sanctum) and published the hash on `<html data-hash>`. Only the pixel page's `main.ts` had it, and that page was being deleted.

**Decision.** `main3d.ts` has `selftest()`: with `?selftest=1` it runs `runReplay(scriptedReplay(ticks))` and publishes the hash and trail, and it never boots the 3D view, loads assets or starts the loop. `browser-check.mjs` loads the 3D page (`ROOT`).

**Why.** The check is about determinism in the shipped bundle, not about drawing; skipping the view keeps it fast and working on CI's software GL, where the 3D page can't hold frame rate.

**Rejected.** A node-only golden test (already exists in `npm run check`; it doesn't prove the browser bundle agrees); booting the full 3D page first (slow, and fragile on SwiftShader).

**Consequences.** The check doesn't catch a 3D view that breaks the sim (it shouldn't be able to: the view only reads). A netcode check without a GPU is still missing ([#40](https://github.com/magnevan/wizard-sim/issues/40)).
