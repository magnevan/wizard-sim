---
status: accepted
date: 2026-12-14
topic: Content pipeline
---
# Cloud sessions call Meshy's v2 API through a small script

**Context.** The user wanted to spend Meshy credits from a cloud session before the monthly ones reset (536 credits, 2026-12-16). The hosted `meshy` MCP server ([2026-12-07](2026-12-07-meshy-hosted-mcp.md)) signs in through the user's own Claude setup, so cloud sessions don't have it. The user offered an API key instead.

**Decision.** `tools/meshy/meshy.py` calls `https://api.meshy.ai/openapi/v2/` with the standard library only: `image` (Meshy 7.1 with Meshy 7 textures, or `--smart` for Smart Topology `meshy-t2.5` with `meshy-n1` textures), `rig` (`--quadruped`, or a biped with `skeleton_template: meshyrig`), `animate`, `actions`, `get`, `fetch` and `balance`. It never handles the key: the `wizard-sim` environment holds it as a network secret, and the proxy adds it to requests to `api.meshy.ai`. Elsewhere, `MESHY_API_KEY` is used. Each create waits for the task, downloads its files into the output folder and appends a line to that folder's `ledger.jsonl` (task id, input, credits charged, files), so expired links can be fetched again with `fetch`. The environment also allows `assets.meshy.ai` (downloads) and `docs.meshy.ai` (the API reference).

**Why.** On 2026-12-07 a client of our own was rejected because the MCP server already did the job. In a cloud session it can't. The script is about 130 lines with no dependencies, and the ledger it writes is the per-call record that [making a place](../../campaign/making-a-place.md) asks for.

**Rejected.** Running the hosted MCP server in the cloud: it needs an interactive OAuth sign-in in the user's Claude config. Meshy's npm CLI: one more dependency to set up in every session, for a handful of calls.

**Consequences.** Sessions on the user's machine keep the MCP server. Each cloud call costs credits without the user's per-call sign-in, so [the approval rule](../../campaign/making-a-place.md#building-it-on-the-kit) (pictures and their cost approved first) still applies. v2 rejects unknown parameters with a 400, so a request with a wrong setting fails before any credits are spent.

**Record.** [The 2026-12-14 Meshy batch](../../explorations/2026-12-14-meshy-batch.md).
