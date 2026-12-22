---
status: accepted
date: 2026-12-22
topic: Client and UI
---
# Reports go to a folder in the user's Google Drive, through an Apps Script that only takes them in

**Context.** The game is a static public page, so it can hold no secret, and whoever plays it can read the address it posts to. The report box opened a pre-filled GitHub issue: friends need an account there, and the match log can't go in a link. The user picked the Drive folder on 2026-12-22 from three options.

**Decision.** The box (`game/packages/client/src/report.ts`, F9 on the public build, F8 everywhere) posts to a Google Apps Script web app (`tools/reports-inbox/`) that writes three files to a Drive folder. The post is `text/plain`, so the browser sends no preflight, which Apps Script can't answer. The script has the `drive.file` permission only (files it made itself), checks each report's shape, and stops at 8 MB each and 200 a day. The box shows the full text that will be sent, the picture can be left out, and nothing is sent without pressing Send. With no address set, or for whoever keeps the backlog, the GitHub issue is still there, and **Save a copy** keeps the file.

**Why.** It needs no new account, no cost and nothing from friends, and agents already read Drive through a connector, so no read key exists to lose.

**Rejected.**
- A Cloudflare Worker with KV: sturdier against spam (limits by address), but a new account, and a key for agents to read with.
- GitHub issues only: public, an account per friend, and the log attached by hand.
- A webhook address or token in the page (Discord, GitHub): anyone could read it out and use it.
- Sending by itself on an error or a desync: players should see what leaves their machine.

**Consequences.** F9 is the pins panel on the dev server only, where pins work. Someone could fill a day's 200 reports with junk; then real ones that day are refused (the box says so, and Save a copy still works). If that happens, move to the Worker.
