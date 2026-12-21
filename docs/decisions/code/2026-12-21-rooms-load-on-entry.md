---
status: accepted
date: 2026-12-21
topic: Sim and determinism
---
# A room's layout is its own module, fetched when the room is entered

**Context.** `rooms.gen.ts` held every room (7.3 MB of source; the opening alone is 3 MB and the district 2.9 MB), so the first load parsed all of it though one room plays at a time (#107). Measured on the built game: the files the page loads on the way to play (`index`, `landing`, `main3d` and what they import) were 9,979 kB raw, 1,210 kB gzip.

**Decision.** `content:build` writes `rooms/<id>.gen.ts` per room, `rooms.gen.ts` (each room's size and `roomHash`, and the Sanctum and Survive, which the sim reads at load) and `rooms/loaders.gen.ts` (one dynamic `import()` per room). `loadRoom(id)` (`rooms/load.ts`) fetches a layout once; `ROOMS[id]` throws until then. `ROOM_HASH`, `CONTENT_HASH` and `ROOM_DIMS` come from the metadata, so the lobby check and room sizes need no layout. The client awaits `loadRoom` before every `createWorld` (`main3d.ts` start, scenario switch and bench load; `netplay.ts` `begin` and rejoin). Tests preload every room (`vitest.setup.ts`). A content test checks each metadata hash equals `roomHash` of the loaded layout.

**Why.** Rooms are plain data and the sim stays synchronous: only the client, before a world exists, waits. Layouts and their hashes are byte-identical to before, so no golden or mode hash moved. Eager path after: 3,020 kB raw, 995 kB gzip.

**Rejected.** Making `createWorld` async (every test, tool and netcode path would change). Hashing at load (needs every layout, which is what we are avoiding). Putting `import()` in `rooms.gen.ts` itself (the purity test bans it in the sim's own files; loading isn't simulating, so it sits in `rooms/`).

**Consequences.** Entering a room for the first time waits for its chunk (the opening: 3.0 MB raw, 99 kB gzip), fetched beside the scene. A new code path that makes a world in a room must `await loadRoom` first, and the error names the room if it forgets. Spell effects are not split yet: they are built in `Spells3D`'s constructor, with shaders warmed before the first frame.
