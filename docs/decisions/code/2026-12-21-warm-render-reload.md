---
status: accepted
date: 2026-12-21
topic: Tools, checks and tests
---
# The warm render server drops the old page before a reload and survives a crashed page

A job with another key (`--cam`, mood, size) reloaded the page in place. The old room stayed in memory while the new one loaded, and on a small container that ran it out of memory: Chrome killed the page, `__ready` never came, and `settled()` waited its 15 minutes (#268, load average 0). See also [the warm render server](2026-12-17-warm-render-server.md).

- Before loading a new key the page goes to `about:blank`, so the old scene and its GPU memory are freed first.
- The page's `error` (crash) and the browser's `disconnected` events end the wait at once; the next job opens a fresh page instead of reusing the dead one.
- Rejected: a shorter `settled()` timeout. A cold load of the opening legitimately takes minutes on SwiftShader, so a short timeout would fail good loads.
