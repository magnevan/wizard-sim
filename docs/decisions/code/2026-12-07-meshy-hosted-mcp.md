---
status: accepted
date: 2026-12-07
topic: Content pipeline
---
# Meshy goes through the hosted MCP server

**Context.** The user asked to move the project to [Meshy API v2](https://docs.meshy.ai/en/api/migrate-to-v2); v1 stops on 2027-03-15. The repo has no code that calls Meshy: everything goes through the `meshy` MCP server in the user's Claude config. The local npm package (`@meshy-ai/meshy-mcp-server`, 0.6.13, the latest) still calls v1, and Meshy's pending 0.7.0 says it stops on that date and points to the hosted server.

**Decision.** The user chose to replace the local server now with `https://mcp.meshy.ai/mcp`, signing in with OAuth. Settings written in tool READMEs use the hosted tool names and v2 parameters.

**Cost.** The hosted server saves no files (it returns download links), and has no convert, resize, UV unwrap or 3D-printing tools. The project used none of those. Which settings its tools accept can only be seen after signing in, so check before spending credits.

**Rejected.** Adding the hosted server beside the local one until checked, or waiting until the credits expiring 2026-12-16 were spent. Calling v2 from our own script: we'd maintain a client for what the server already does.
