# Servers

A terminal view of the game's local servers across every worktree, so orphans are easy to find and end. Windows only, no dependencies.

Run it from `game/` in any worktree with `npm run servers`, or use `node tools/servers/servers.mjs`. `--json` prints the list once, and `--json --all` includes every local runtime.

## Play with a friend

Press `f`. It takes about half a minute when the build is recent, a minute or two when it isn't:

1. It fetches the public game's random lands into the checkout, so both copies have the same ones. When the public game is another version than the checkout, the lands already here stay (with none here, it takes the public ones and says so). Lands you put there yourself (`npm run deal:lands` or `npm run fetch:lands`) are kept too. Lands made before the last change to what makes them are replaced as soon as the public game has that change, since they still have the faults that were mended; if you dealt them yourself, a copy goes to `replaced-lands` in `~/.wizard-sim-servers`. [Why](../../docs/decisions/code/2026-12-29-old-lands-are-replaced.md).
2. It builds the friend's copy, unless the one there is `current` and was made without uncommitted edits.
3. It starts both servers and opens your lobby in the browser. Yours is a dev server on this computer, with the game master. Your friend's is the built copy, open to the home network, which is a much smaller download.

Then press **Copy invite link** in the lobby and send it: the link already points at your friend's copy. While the two run, the top of the screen says whether your friend's copy is still the same version as yours; when it may not be, `f` updates both and starts them again (it asks first, since a game being played on them ends).

`f` plays from the worktree whose pair already runs, else from the main checkout. For another worktree, press `n`, pick it, and choose "play with a friend". Your friend has to be on the same network, and the link stops working when the servers do. why: code/2026-12-26-play-with-a-friend

| Key | Action |
|---|---|
| f | Play with a friend: your dev server and a built copy for them |
| up/down, j/k | Select |
| n | Start a server: worktree, then kind (dev, dev + LAN, preview rebuilt on save, preview, VFX Studio), then port |
| b | Build the selected server's worktree once; a preview server on it serves the new build on the next refresh |
| x | Kill the selected server and its npm launcher, after asking |
| X | Kill every idle orphan, after listing them |
| o | Open in the browser (a studio server opens the VFX Studio page) |
| a | Also show other local node and python listeners |
| r | Refresh now |
| q | Quit. Servers keep running |

## Kinds of server

- **dev** and **dev + LAN**: Vite's dev server. Every save hot-reloads the open page; LAN also listens on the network.
- **preview, rebuilt on save** (`fresh` in the table): `fresh.mjs` runs `vite build --watch` and `vite preview` as one process. A save rebuilds `dist/` in about 2 s, and the page shows it when you refresh it; nothing reloads by itself. This is the production build, so it runs at real speed and shows build-only bugs. While a rebuild runs, a refresh can catch a half-written `dist/`; refresh again. The commit shown in bug reports is the one from when the server started.
- **preview**: `vite preview` on whatever is in `dist/` already. Press `b` to rebuild it.
- **VFX Studio** (`studio` in the table): `studio.mjs` runs the lab server that `npm run studio` (`game/scripts/fx-sheet.mjs --serve`) starts, a Vite dev server with HMR off, so reload the page after a code change. Unlike `npm run studio` it can serve any worktree on any port. It starts at 5199, the port `fx-sheet.mjs` batch runs use when something answers there; on another port, point a batch at it with `--url`. Studio servers started with `npm run studio` show up too, with worktree `?`, because their command line has no path in it.

- **host** and **friend**: the two servers of "Play with a friend" above. `host` is a dev server whose lobby gives out the friend's address; `friend` is a preview server open to the network.

## Reading the table

- **Build** says how far a preview server's build is behind its worktree: `current`, `3 commits` (commits under `game/` between the build's and the checkout's), `2 edits` (files under `game/` changed since it was built), both as `3c+2e`, or `new lands` when the checkout has other random lands than the build. Paving layouts don't count, because a dev server rewrites them by itself ([issue 913](https://github.com/magnevan/wizard-sim/issues/913)). The build records its commit in `dist/build-info.json`; a build older than that counts commits by date, and `?` means the commit is unknown here. Dev servers show `live`.
- **Clients** counts open connections to the port. On a dev server each open tab holds a hot-reload connection, so this is close to the number of tabs. A preview server holds no open connection, so an open tab shows nothing there; "seen 2m ago" is the last time this tool saw traffic. Co-op play goes peer to peer and never touches these servers.
- **Owner** is the nearest live program that launched the server: vscode, claude, terminal, desktop, or `servers` for ones started here. `orphan` means nothing up the parent chain is alive. A server left behind under a Claude or VS Code process that is still running shows that owner, so check Age and Clients as well.
- **Worktree** comes from the path in the command line. `(deleted)` means the server outlived its worktree.

Servers started here run in the background with their output in `~/.wizard-sim-servers/logs/`, which also holds the list of what was started. Those logs are never cleaned up automatically. New preview servers start at 4188 because the browser check scripts need 4187 free.

Tests: `node --test tools/servers/core.test.mjs`.

## From tools/CLAUDE.md

a terminal manager for local game servers across all worktrees (`npm run servers` in `game/`): port, worktree, clients, owner, kill and start. `--json` prints the list for scripts.
